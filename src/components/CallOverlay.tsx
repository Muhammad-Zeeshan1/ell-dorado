import React, { useEffect, useRef } from "react";
import {
  Mic,
  MicOff,
  Video,
  VideoOff,
  Monitor,
  PhoneOff,
  Phone,
  RefreshCw,
  AlertTriangle,
} from "lucide-react";
import { Avatar } from "./Avatar";
import { formatDuration } from "../lib/crypto";
import type { IncomingCallSignal } from "../types/orbit";

interface ActiveCallViewProps {
  peerName: string;
  peerAvatar?: string;
  mode: "voice" | "video";
  statusText: string;
  elapsedSec: number;
  muted: boolean;
  camOn: boolean;
  screenSharing: boolean;
  localStream: MediaStream | null;
  remoteStream: MediaStream | null;
  screenStream: MediaStream | null;
  errorText?: string | null;
  myName: string;
  myAvatar?: string;
  onToggleMute: () => void;
  onToggleCam: () => void;
  onToggleScreen: () => void;
  onRetry: () => void;
  onEnd: () => void;
}

/**
 * Real WebRTC Call Stage — zero demo fallbacks.
 * Shows live remote video/audio stream, local camera preview, screen share,
 * real connection status, and clear permission/retry guidance if mic/cam is blocked.
 */
export const ActiveCallOverlay: React.FC<ActiveCallViewProps> = ({
  peerName,
  peerAvatar,
  mode,
  statusText,
  elapsedSec,
  muted,
  camOn,
  screenSharing,
  localStream,
  remoteStream,
  screenStream,
  errorText,
  myName,
  myAvatar,
  onToggleMute,
  onToggleCam,
  onToggleScreen,
  onRetry,
  onEnd,
}) => {
  const localVidRef = useRef<HTMLVideoElement>(null);
  const remoteVidRef = useRef<HTMLVideoElement>(null);
  const remoteAudRef = useRef<HTMLAudioElement>(null);
  const screenVidRef = useRef<HTMLVideoElement>(null);

  const hasRemoteVideo = Boolean(remoteStream?.getVideoTracks().some((t) => t.enabled && t.readyState === "live"));

  useEffect(() => {
    if (localVidRef.current) localVidRef.current.srcObject = localStream;
  }, [localStream, camOn]);

  useEffect(() => {
    if (remoteVidRef.current) remoteVidRef.current.srcObject = remoteStream;
    if (remoteAudRef.current && remoteStream) {
      remoteAudRef.current.srcObject = remoteStream;
      remoteAudRef.current.play().catch(() => {});
    }
  }, [remoteStream, hasRemoteVideo]);

  useEffect(() => {
    if (screenVidRef.current) screenVidRef.current.srcObject = screenStream;
  }, [screenStream, screenSharing]);

  return (
    <div className="fixed inset-0 z-[1500] bg-[#0b1017]/95 backdrop-blur-md flex flex-col text-white">
      {/* Hidden audio tag ensures remote voice always plays even in voice-only calls */}
      <audio ref={remoteAudRef} autoPlay playsInline />

      {/* Top Call Bar */}
      <div className="flex items-center justify-between gap-4 px-5 py-4 border-b border-white/10">
        <div className="min-w-0">
          <h2 className="font-display font-bold text-base sm:text-lg truncate">
            {peerName} · {mode === "video" ? "Video Call" : "Voice Call"}
          </h2>
          <p className="text-xs sm:text-sm text-slate-300 truncate">{statusText}</p>
        </div>
        <span className="font-mono text-sm sm:text-base font-semibold text-emerald-400 tabular-nums shrink-0">
          {formatDuration(elapsedSec)}
        </span>
      </div>

      {/* Main Stage */}
      <div className="flex-1 min-h-0 p-4 sm:p-6 flex flex-col gap-4 max-w-6xl w-full mx-auto">
        {errorText ? (
          <div className="flex-1 flex items-center justify-center">
            <div className="max-w-md w-full rounded-2xl bg-[#151c27] border border-rose-500/40 p-6 text-center space-y-4">
              <div className="w-12 h-12 rounded-2xl bg-rose-500/20 text-rose-400 flex items-center justify-center mx-auto">
                <AlertTriangle className="w-6 h-6" />
              </div>
              <h3 className="font-display font-bold text-lg text-white">Call could not start</h3>
              <p className="text-sm text-slate-300 leading-relaxed">{errorText}</p>
              <div className="flex items-center justify-center gap-3 pt-2">
                <button
                  type="button"
                  onClick={onRetry}
                  className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-teal-600 hover:bg-teal-700 text-sm font-semibold cursor-pointer"
                >
                  <RefreshCw className="w-4 h-4" />
                  Retry
                </button>
                <button
                  type="button"
                  onClick={onEnd}
                  className="px-5 py-2.5 rounded-xl bg-white/10 hover:bg-white/20 text-sm font-semibold cursor-pointer"
                >
                  Close
                </button>
              </div>
            </div>
          </div>
        ) : (
          <div
            className={`flex-1 min-h-0 grid gap-4 ${
              screenSharing
                ? "grid-cols-1 lg:grid-cols-3"
                : "grid-cols-1 sm:grid-cols-2"
            }`}
          >
            {screenSharing && (
              <div className="relative lg:col-span-2 rounded-2xl overflow-hidden bg-[#121923] border border-teal-500/40 min-h-[240px]">
                <video
                  ref={screenVidRef}
                  autoPlay
                  muted
                  playsInline
                  className="w-full h-full object-contain bg-black"
                />
                <span className="absolute bottom-3 left-3 px-2.5 py-1 rounded-lg bg-black/70 text-xs font-medium">
                  Your shared screen
                </span>
              </div>
            )}

            {/* Peer Tile */}
            <div className="relative rounded-2xl overflow-hidden bg-[#131b26] border border-white/10 flex flex-col items-center justify-center gap-3 min-h-[200px]">
              {hasRemoteVideo ? (
                <video
                  ref={remoteVidRef}
                  autoPlay
                  playsInline
                  className="w-full h-full object-cover"
                />
              ) : (
                <>
                  <div className="relative">
                    {statusText.toLowerCase().includes("calling") && (
                      <span className="absolute inset-0 rounded-full border-2 border-teal-400/60 animate-orbit-ring" />
                    )}
                    <Avatar name={peerName} src={peerAvatar} size="xl" />
                  </div>
                  <div className="text-center">
                    <p className="font-display font-semibold text-base text-white">{peerName}</p>
                    <p className="text-xs text-slate-400 mt-0.5">{statusText}</p>
                  </div>
                </>
              )}
              <span className="absolute bottom-3 left-3 px-2.5 py-1 rounded-lg bg-black/65 text-xs font-medium">
                {peerName}
              </span>
            </div>

            {/* Local Tile */}
            <div className="relative rounded-2xl overflow-hidden bg-[#131b26] border border-white/10 flex flex-col items-center justify-center gap-3 min-h-[180px]">
              {camOn && localStream ? (
                <video
                  ref={localVidRef}
                  autoPlay
                  muted
                  playsInline
                  className="w-full h-full object-cover scale-x-[-1]"
                />
              ) : (
                <>
                  <Avatar name={myName} src={myAvatar} size="xl" />
                  <p className="text-xs text-slate-400">{muted ? "Microphone muted" : "Microphone live"}</p>
                </>
              )}
              <span className="absolute bottom-3 left-3 px-2.5 py-1 rounded-lg bg-black/65 text-xs font-medium">
                {myName} (You)
              </span>
            </div>
          </div>
        )}
      </div>

      {/* Bottom Controls */}
      <div className="px-4 py-5 border-t border-white/10 flex flex-wrap items-center justify-center gap-3">
        <button
          type="button"
          onClick={onToggleMute}
          className={`inline-flex items-center gap-2 px-4 sm:px-5 py-3 rounded-xl text-sm font-semibold transition-colors cursor-pointer min-h-[48px] ${
            muted ? "bg-amber-600 text-white" : "bg-white/10 hover:bg-white/20 text-white"
          }`}
        >
          {muted ? <MicOff className="w-4 h-4" /> : <Mic className="w-4 h-4" />}
          <span>{muted ? "Unmute" : "Mute"}</span>
        </button>

        <button
          type="button"
          onClick={onToggleCam}
          className={`inline-flex items-center gap-2 px-4 sm:px-5 py-3 rounded-xl text-sm font-semibold transition-colors cursor-pointer min-h-[48px] ${
            camOn ? "bg-teal-600 text-white" : "bg-white/10 hover:bg-white/20 text-white"
          }`}
        >
          {camOn ? <Video className="w-4 h-4" /> : <VideoOff className="w-4 h-4" />}
          <span>{camOn ? "Camera On" : "Camera Off"}</span>
        </button>

        <button
          type="button"
          onClick={onToggleScreen}
          className={`inline-flex items-center gap-2 px-4 sm:px-5 py-3 rounded-xl text-sm font-semibold transition-colors cursor-pointer min-h-[48px] ${
            screenSharing ? "bg-orange-600 text-white" : "bg-white/10 hover:bg-white/20 text-white"
          }`}
        >
          <Monitor className="w-4 h-4" />
          <span>{screenSharing ? "Stop Share" : "Share Screen"}</span>
        </button>

        <button
          type="button"
          onClick={onEnd}
          className="inline-flex items-center gap-2 px-5 sm:px-6 py-3 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-sm font-semibold transition-colors cursor-pointer min-h-[48px]"
        >
          <PhoneOff className="w-4 h-4" />
          <span>End Call</span>
        </button>
      </div>
    </div>
  );
};

interface IncomingCallModalProps {
  signal: IncomingCallSignal;
  onAccept: () => void;
  onDecline: () => void;
}

export const IncomingCallModal: React.FC<IncomingCallModalProps> = ({
  signal,
  onAccept,
  onDecline,
}) => {
  return (
    <div className="fixed inset-0 z-[1550] bg-black/70 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="w-full max-w-sm rounded-3xl bg-[#131923] border border-white/15 p-7 text-center text-white shadow-2xl animate-orbit-pop">
        <div className="relative inline-flex mb-5">
          <span className="absolute inset-0 rounded-full border-2 border-emerald-400/70 animate-orbit-ring" />
          <Avatar name={signal.fromName} src={signal.fromAvatar} size="xl" />
        </div>
        <h3 className="font-display font-bold text-xl">{signal.fromName}</h3>
        <p className="text-sm text-slate-300 mt-1">
          Incoming {signal.mode === "video" ? "video" : "voice"} call...
        </p>

        <div className="grid grid-cols-2 gap-3 mt-7">
          <button
            type="button"
            onClick={onDecline}
            className="flex items-center justify-center gap-2 py-3 rounded-xl bg-rose-600 hover:bg-rose-700 font-semibold text-sm cursor-pointer min-h-[48px]"
          >
            <PhoneOff className="w-4 h-4" />
            Decline
          </button>
          <button
            type="button"
            onClick={onAccept}
            className="flex items-center justify-center gap-2 py-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 font-semibold text-sm cursor-pointer min-h-[48px]"
          >
            {signal.mode === "video" ? <Video className="w-4 h-4" /> : <Phone className="w-4 h-4" />}
            Accept
          </button>
        </div>
      </div>
    </div>
  );
};
