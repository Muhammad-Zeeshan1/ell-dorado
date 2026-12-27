import {
  ref,
  set,
  push,
  update,
  remove,
  onValue,
  onChildAdded,
  type Unsubscribe,
} from "firebase/database";
import { rtdb, formatDbError } from "./firebase";
import { normalizePhoneDigits, uid } from "./crypto";
import type { IncomingCallSignal, OrbitUser } from "../types/orbit";

export const ICE_SERVERS: RTCConfiguration = {
  iceServers: [
    { urls: "stun:stun.l.google.com:19302" },
    { urls: "stun:stun1.l.google.com:19302" },
    { urls: "stun:stun2.l.google.com:19302" },
    { urls: "stun:stun.cloudflare.com:3478" },
  ],
};

/** Gentle synthesized ringtone using Web Audio API (no external mp3 required). */
export class CallRingtone {
  private ctx: AudioContext | null = null;
  private timer: number | null = null;

  start(mode: "incoming" | "outgoing") {
    this.stop();
    try {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return;
      this.ctx = new AudioCtx();
      const beep = () => {
        if (!this.ctx) return;
        const now = this.ctx.currentTime;
        const osc = this.ctx.createOscillator();
        const gain = this.ctx.createGain();
        osc.type = "sine";
        if (mode === "incoming") {
          osc.frequency.setValueAtTime(520, now);
          osc.frequency.setValueAtTime(660, now + 0.18);
          gain.gain.setValueAtTime(0.08, now);
          gain.gain.exponentialRampToValueAtTime(0.001, now + 0.55);
        } else {
          osc.frequency.setValueAtTime(425, now);
          gain.gain.setValueAtTime(0.05, now);
          gain.gain.exponentialRampToValueAtTime(0.001, now + 0.8);
        }
        osc.connect(gain);
        gain.connect(this.ctx.destination);
        osc.start(now);
        osc.stop(now + (mode === "incoming" ? 0.58 : 0.85));
      };
      beep();
      this.timer = window.setInterval(beep, mode === "incoming" ? 1800 : 2800);
    } catch {}
  }

  stop() {
    if (this.timer !== null) {
      clearInterval(this.timer);
      this.timer = null;
    }
    if (this.ctx) {
      this.ctx.close().catch(() => {});
      this.ctx = null;
    }
  }
}

export function subscribeIncomingCalls(
  myPhone: string,
  onRing: (signal: IncomingCallSignal) => void,
  onSignalUpdate?: (callId: string, signal: IncomingCallSignal | null) => void
): Unsubscribe {
  const digits = normalizePhoneDigits(myPhone);
  if (digits.length !== 11) return () => {};
  const callRef = ref(rtdb, `orbit/calls/${digits}`);
  const seen = new Set<string>();
  return onValue(
    callRef,
    (snap) => {
      if (!snap.exists()) return;
      const val = snap.val() as Record<string, IncomingCallSignal>;
      Object.entries(val).forEach(([callId, sig]) => {
        if (!sig) return;
        const fresh = Date.now() - (sig.createdAt || 0) < 60_000;
        if (sig.status === "ringing" && fresh && !seen.has(callId)) {
          seen.add(callId);
          onRing({ ...sig, callId });
        }
        if (onSignalUpdate) onSignalUpdate(callId, { ...sig, callId });
      });
    },
    () => {}
  );
}

export interface CallSessionCallbacks {
  onStatus: (status: string) => void;
  onRemoteStream: (stream: MediaStream) => void;
  onConnected: () => void;
  onEnded: (reason: string) => void;
  onError: (message: string) => void;
}

/**
 * Real Peer-to-Peer WebRTC Call Session signaled through Firebase Realtime Database.
 * No demo/fake fallback — real audio, real video, real screen share.
 */
export class OrbitCallSession {
  callId: string;
  mode: "voice" | "video";
  role: "caller" | "callee";
  me: OrbitUser;
  peerPhone: string;
  pc: RTCPeerConnection | null = null;
  localStream: MediaStream | null = null;
  remoteStream: MediaStream = new MediaStream();
  screenStream: MediaStream | null = null;
  private unsubs: Unsubscribe[] = [];
  private closed = false;
  private pendingCandidates: RTCIceCandidateInit[] = [];
  private remoteDescSet = false;
  private callbacks: CallSessionCallbacks;

  constructor(opts: {
    callId?: string;
    mode: "voice" | "video";
    role: "caller" | "callee";
    me: OrbitUser;
    peerPhone: string;
    callbacks: CallSessionCallbacks;
  }) {
    this.callId = opts.callId || uid("call");
    this.mode = opts.mode;
    this.role = opts.role;
    this.me = opts.me;
    this.peerPhone = normalizePhoneDigits(opts.peerPhone);
    this.callbacks = opts.callbacks;
  }

  private signalPath(sub: string) {
    return ref(rtdb, `orbit/callSignals/${this.callId}/${sub}`);
  }

  async acquireMedia(withVideo: boolean): Promise<MediaStream> {
    if (!navigator.mediaDevices?.getUserMedia) {
      throw new Error(
        "Your browser does not allow camera/microphone access on this page. Open Orbit over HTTPS in Chrome, Edge, or Safari."
      );
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true,
        },
        video: withVideo
          ? { facingMode: "user", width: { ideal: 1280 }, height: { ideal: 720 } }
          : false,
      });
      this.localStream = stream;
      return stream;
    } catch (err) {
      const name = (err as { name?: string })?.name || "";
      if (name === "NotAllowedError" || name === "PermissionDeniedError") {
        throw new Error(
          withVideo
            ? "Camera or microphone permission was denied. Click the lock icon in your browser address bar to allow access, then tap Retry."
            : "Microphone permission was denied. Click the lock icon in your browser address bar to allow Microphone access, then tap Retry."
        );
      }
      if (name === "NotFoundError") {
        throw new Error(
          withVideo
            ? "No camera or microphone found on this device."
            : "No microphone found on this device."
        );
      }
      throw new Error(
        `Could not access media device: ${(err as { message?: string })?.message || "Unknown error"}`
      );
    }
  }

  private setupPeerConnection() {
    const pc = new RTCPeerConnection(ICE_SERVERS);
    this.pc = pc;

    if (this.localStream) {
      this.localStream.getTracks().forEach((track) => {
        pc.addTrack(track, this.localStream!);
      });
    }

    pc.ontrack = (ev) => {
      ev.streams[0]?.getTracks().forEach((t) => {
        if (!this.remoteStream.getTracks().some((x) => x.id === t.id)) {
          this.remoteStream.addTrack(t);
        }
      });
      if (!ev.streams.length && ev.track) {
        if (!this.remoteStream.getTracks().some((x) => x.id === ev.track.id)) {
          this.remoteStream.addTrack(ev.track);
        }
      }
      this.callbacks.onRemoteStream(this.remoteStream);
    };

    pc.onicecandidate = (ev) => {
      if (ev.candidate && !this.closed) {
        const sub = this.role === "caller" ? "callerCandidates" : "calleeCandidates";
        push(this.signalPath(sub), ev.candidate.toJSON()).catch(() => {});
      }
    };

    pc.onconnectionstatechange = () => {
      if (this.closed) return;
      const st = pc.connectionState;
      if (st === "connected") {
        this.callbacks.onStatus("Connected");
        this.callbacks.onConnected();
      } else if (st === "connecting") {
        this.callbacks.onStatus("Connecting audio/video...");
      } else if (st === "disconnected") {
        this.callbacks.onStatus("Reconnecting...");
      } else if (st === "failed") {
        this.callbacks.onError("Peer connection failed. Check your network and try again.");
      } else if (st === "closed") {
        this.callbacks.onEnded("Call ended");
      }
    };

    return pc;
  }

  private async flushCandidates() {
    if (!this.pc || !this.remoteDescSet) return;
    while (this.pendingCandidates.length) {
      const c = this.pendingCandidates.shift()!;
      try {
        await this.pc.addIceCandidate(new RTCIceCandidate(c));
      } catch {}
    }
  }

  async startOutgoing(): Promise<MediaStream> {
    this.callbacks.onStatus("Requesting microphone...");
    const stream = await this.acquireMedia(this.mode === "video");
    const pc = this.setupPeerConnection();

    try {
      this.callbacks.onStatus("Calling...");
      const offer = await pc.createOffer({
        offerToReceiveAudio: true,
        offerToReceiveVideo: true,
      });
      await pc.setLocalDescription(offer);

      await set(this.signalPath("offer"), {
        type: offer.type,
        sdp: offer.sdp,
      });
      await set(this.signalPath("status"), "ringing");

      const ringPayload: IncomingCallSignal = {
        callId: this.callId,
        fromPhone: normalizePhoneDigits(this.me.phone),
        fromName: this.me.name || this.me.phone,
        fromAvatar: (this.me.avatarUrl || "").slice(0, 120000),
        toPhone: this.peerPhone,
        mode: this.mode,
        status: "ringing",
        createdAt: Date.now(),
      };
      await set(ref(rtdb, `orbit/calls/${this.peerPhone}/${this.callId}`), ringPayload);

      // Listen for SDP answer
      this.unsubs.push(
        onValue(this.signalPath("answer"), async (snap) => {
          if (this.closed || !snap.exists() || !this.pc) return;
          if (this.pc.currentRemoteDescription) return;
          const ans = snap.val() as RTCSessionDescriptionInit;
          try {
            await this.pc.setRemoteDescription(new RTCSessionDescription(ans));
            this.remoteDescSet = true;
            await this.flushCandidates();
            this.callbacks.onStatus("Connecting...");
          } catch {}
        })
      );

      // Listen for callee ICE candidates
      this.unsubs.push(
        onChildAdded(this.signalPath("calleeCandidates"), async (snap) => {
          if (this.closed || !snap.exists()) return;
          const c = snap.val() as RTCIceCandidateInit;
          if (this.remoteDescSet && this.pc) {
            try {
              await this.pc.addIceCandidate(new RTCIceCandidate(c));
            } catch {}
          } else {
            this.pendingCandidates.push(c);
          }
        })
      );

      // Listen for reject/end status
      this.unsubs.push(
        onValue(this.signalPath("status"), (snap) => {
          if (this.closed) return;
          const st = snap.val();
          if (st === "rejected") this.callbacks.onEnded("Call declined");
          else if (st === "ended") this.callbacks.onEnded("Call ended");
          else if (st === "busy") this.callbacks.onEnded("Line busy");
        })
      );
    } catch (err) {
      throw new Error(formatDbError(err));
    }

    return stream;
  }

  async acceptIncoming(): Promise<MediaStream> {
    this.callbacks.onStatus("Joining call...");
    const stream = await this.acquireMedia(this.mode === "video");
    const pc = this.setupPeerConnection();

    const myDigits = normalizePhoneDigits(this.me.phone);
    await update(ref(rtdb, `orbit/calls/${myDigits}/${this.callId}`), {
      status: "accepted",
    }).catch(() => {});
    await set(this.signalPath("status"), "accepted").catch(() => {});

    // Wait for caller offer
    this.unsubs.push(
      onValue(this.signalPath("offer"), async (snap) => {
        if (this.closed || !snap.exists() || this.pc?.currentRemoteDescription) return;
        const offer = snap.val() as RTCSessionDescriptionInit;
        try {
          await pc.setRemoteDescription(new RTCSessionDescription(offer));
          this.remoteDescSet = true;
          await this.flushCandidates();
          const answer = await pc.createAnswer();
          await pc.setLocalDescription(answer);
          await set(this.signalPath("answer"), {
            type: answer.type,
            sdp: answer.sdp,
          });
          this.callbacks.onStatus("Connecting...");
        } catch (err) {
          this.callbacks.onError(formatDbError(err));
        }
      })
    );

    // Caller ICE candidates
    this.unsubs.push(
      onChildAdded(this.signalPath("callerCandidates"), async (snap) => {
        if (this.closed || !snap.exists()) return;
        const c = snap.val() as RTCIceCandidateInit;
        if (this.remoteDescSet && this.pc) {
          try {
            await this.pc.addIceCandidate(new RTCIceCandidate(c));
          } catch {}
        } else {
          this.pendingCandidates.push(c);
        }
      })
    );

    this.unsubs.push(
      onValue(this.signalPath("status"), (snap) => {
        if (this.closed) return;
        if (snap.val() === "ended") this.callbacks.onEnded("Call ended");
      })
    );

    return stream;
  }

  setMuted(muted: boolean) {
    this.localStream?.getAudioTracks().forEach((t) => {
      t.enabled = !muted;
    });
  }

  async toggleCamera(enable: boolean): Promise<boolean> {
    if (!this.pc || !this.localStream) return false;
    if (!enable) {
      this.localStream.getVideoTracks().forEach((t) => {
        t.stop();
        this.localStream!.removeTrack(t);
      });
      const vSender = this.pc.getSenders().find((s) => s.track?.kind === "video");
      if (vSender) await vSender.replaceTrack(null).catch(() => {});
      return false;
    }
    try {
      const vidStream = await navigator.mediaDevices.getUserMedia({ video: true });
      const track = vidStream.getVideoTracks()[0];
      if (!track) return false;
      this.localStream.addTrack(track);
      const vSender = this.pc.getSenders().find((s) => s.track?.kind === "video");
      if (vSender) {
        await vSender.replaceTrack(track);
      } else {
        this.pc.addTrack(track, this.localStream);
      }
      return true;
    } catch {
      return false;
    }
  }

  async toggleScreenShare(enable: boolean): Promise<MediaStream | null> {
    if (!enable) {
      this.screenStream?.getTracks().forEach((t) => t.stop());
      this.screenStream = null;
      const camTrack = this.localStream?.getVideoTracks()[0] || null;
      const vSender = this.pc?.getSenders().find((s) => s.track?.kind === "video");
      if (vSender) await vSender.replaceTrack(camTrack).catch(() => {});
      return null;
    }
    if (!navigator.mediaDevices?.getDisplayMedia) {
      throw new Error("Screen sharing is not supported in this browser.");
    }
    const screen = await navigator.mediaDevices.getDisplayMedia({ video: true });
    this.screenStream = screen;
    const screenTrack = screen.getVideoTracks()[0];
    if (this.pc && screenTrack) {
      const vSender = this.pc.getSenders().find((s) => s.track?.kind === "video");
      if (vSender) await vSender.replaceTrack(screenTrack);
      else this.pc.addTrack(screenTrack, screen);
    }
    return screen;
  }

  async end(signalStatus: "ended" | "rejected" = "ended") {
    if (this.closed) return;
    this.closed = true;
    this.unsubs.forEach((u) => u());
    this.unsubs = [];

    await set(this.signalPath("status"), signalStatus).catch(() => {});
    const myDigits = normalizePhoneDigits(this.me.phone);
    await remove(ref(rtdb, `orbit/calls/${this.peerPhone}/${this.callId}`)).catch(() => {});
    await remove(ref(rtdb, `orbit/calls/${myDigits}/${this.callId}`)).catch(() => {});

    this.localStream?.getTracks().forEach((t) => t.stop());
    this.screenStream?.getTracks().forEach((t) => t.stop());
    this.localStream = null;
    this.screenStream = null;
    if (this.pc) {
      this.pc.close();
      this.pc = null;
    }
  }
}

export async function rejectIncomingCall(myPhone: string, callId: string): Promise<void> {
  const digits = normalizePhoneDigits(myPhone);
  await set(ref(rtdb, `orbit/callSignals/${callId}/status`), "rejected").catch(() => {});
  await remove(ref(rtdb, `orbit/calls/${digits}/${callId}`)).catch(() => {});
}
