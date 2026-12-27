import React, { useEffect, useRef, useState } from "react";
import { Mic, Pause, Play, Send, Trash2, AlertCircle } from "lucide-react";
import { formatDuration } from "../lib/crypto";

interface VoiceRecorderProps {
  onSend: (audioDataUrl: string, durationSec: number) => void;
  onCancel: () => void;
}

/**
 * Real MediaRecorder voice note capture.
 * Uses compact Opus/WebM bitrate (20kbps) so recordings are tiny, crisp, and
 * reliably delivered over Firebase Realtime Database. No fake demo tones.
 */
export const VoiceRecorderBar: React.FC<VoiceRecorderProps> = ({ onSend, onCancel }) => {
  const [seconds, setSeconds] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [recording, setRecording] = useState(false);
  const [sending, setSending] = useState(false);

  const recorderRef = useRef<MediaRecorder | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const timerRef = useRef<number | null>(null);
  const secondsRef = useRef(0);

  const stopTracks = () => {
    if (timerRef.current !== null) {
      clearInterval(timerRef.current);
      timerRef.current = null;
    }
    streamRef.current?.getTracks().forEach((t) => t.stop());
    streamRef.current = null;
  };

  useEffect(() => {
    let cancelled = false;
    (async () => {
      if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === "undefined") {
        setError("Voice recording is not supported in this browser. Use Chrome, Edge, or Safari over HTTPS.");
        return;
      }
      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true },
        });
        if (cancelled) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        streamRef.current = stream;

        const mimeCandidates = [
          "audio/webm;codecs=opus",
          "audio/webm",
          "audio/mp4",
          "audio/ogg;codecs=opus",
        ];
        const mimeType = mimeCandidates.find((m) => MediaRecorder.isTypeSupported(m));
        const recorder = new MediaRecorder(stream, {
          ...(mimeType ? { mimeType } : {}),
          audioBitsPerSecond: 20000,
        });
        recorderRef.current = recorder;
        chunksRef.current = [];
        recorder.ondataavailable = (ev) => {
          if (ev.data && ev.data.size > 0) chunksRef.current.push(ev.data);
        };
        recorder.start(250);
        setRecording(true);
        timerRef.current = window.setInterval(() => {
          secondsRef.current += 1;
          setSeconds(secondsRef.current);
          if (secondsRef.current >= 90) {
            // Auto cap at 90s to stay cleanly under RTDB payload size
            finishAndSend();
          }
        }, 1000);
      } catch (err) {
        const name = (err as { name?: string })?.name || "";
        if (name === "NotAllowedError" || name === "PermissionDeniedError") {
          setError("Microphone blocked. Allow microphone permission in your browser bar and try again.");
        } else if (name === "NotFoundError") {
          setError("No microphone detected on this device.");
        } else {
          setError("Could not start microphone recording.");
        }
      }
    })();

    return () => {
      cancelled = true;
      if (recorderRef.current && recorderRef.current.state !== "inactive") {
        try {
          recorderRef.current.stop();
        } catch {}
      }
      stopTracks();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleCancel = () => {
    if (recorderRef.current && recorderRef.current.state !== "inactive") {
      recorderRef.current.onstop = null;
      try {
        recorderRef.current.stop();
      } catch {}
    }
    stopTracks();
    onCancel();
  };

  const finishAndSend = () => {
    const rec = recorderRef.current;
    if (!rec || sending) return;
    setSending(true);
    const dur = Math.max(1, secondsRef.current);

    rec.onstop = () => {
      const mime = rec.mimeType || "audio/webm";
      const blob = new Blob(chunksRef.current, { type: mime });
      stopTracks();
      if (blob.size < 200) {
        setError("Recording was too short. Hold or speak for at least 1 second.");
        setSending(false);
        return;
      }
      const reader = new FileReader();
      reader.onerror = () => {
        setError("Could not encode audio recording.");
        setSending(false);
      };
      reader.onload = () => {
        onSend(String(reader.result), dur);
      };
      reader.readAsDataURL(blob);
    };

    if (rec.state !== "inactive") {
      rec.stop();
    }
  };

  if (error) {
    return (
      <div className="flex items-center gap-3 px-3.5 py-2.5 rounded-2xl bg-rose-50 dark:bg-rose-500/15 border border-rose-200 dark:border-rose-500/30 text-rose-700 dark:text-rose-300 w-full">
        <AlertCircle className="w-4 h-4 shrink-0" />
        <p className="text-xs sm:text-sm flex-1 leading-snug">{error}</p>
        <button
          type="button"
          onClick={handleCancel}
          className="px-3 py-1.5 rounded-lg text-xs font-semibold bg-white dark:bg-slate-900 border border-rose-200 dark:border-rose-700 cursor-pointer shrink-0"
        >
          Close
        </button>
      </div>
    );
  }

  return (
    <div className="flex items-center gap-3 px-3 py-2 rounded-2xl bg-orange-50 dark:bg-orange-500/10 border border-orange-200 dark:border-orange-500/30 w-full min-h-[48px]">
      <button
        type="button"
        onClick={handleCancel}
        aria-label="Discard recording"
        className="w-9 h-9 rounded-xl flex items-center justify-center text-rose-600 hover:bg-rose-100 dark:hover:bg-rose-500/20 cursor-pointer shrink-0"
      >
        <Trash2 className="w-4 h-4" />
      </button>

      <div className="flex items-center gap-2.5 flex-1 min-w-0">
        <span className={`w-2.5 h-2.5 rounded-full bg-rose-500 shrink-0 ${recording ? "animate-pulse" : ""}`} />
        <span className="font-mono text-sm font-semibold text-slate-900 dark:text-white tabular-nums">
          {formatDuration(seconds)}
        </span>
        <div className="hidden sm:flex items-center gap-1 flex-1 overflow-hidden h-5">
          {Array.from({ length: 18 }).map((_, i) => (
            <span
              key={i}
              className="w-1 rounded-full bg-orange-400/70 dark:bg-orange-400/60 transition-all"
              style={{
                height: recording ? `${28 + ((i * 19 + seconds * 23) % 70)}%` : "30%",
              }}
            />
          ))}
        </div>
        <span className="text-xs text-slate-500 dark:text-slate-400 sm:hidden">
          {recording ? "Recording..." : "Preparing mic..."}
        </span>
      </div>

      <button
        type="button"
        disabled={!recording || sending}
        onClick={finishAndSend}
        className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-orange-600 hover:bg-orange-700 disabled:opacity-50 text-white text-sm font-semibold cursor-pointer shrink-0 whitespace-nowrap"
      >
        <Send className="w-3.5 h-3.5" />
        {sending ? "Sending" : "Send"}
      </button>
    </div>
  );
};

interface VoiceNotePlayerProps {
  src?: string;
  durationSec?: number;
  outgoing?: boolean;
}

const WAVE_HEIGHTS = [35, 55, 42, 78, 60, 92, 48, 70, 85, 40, 62, 76, 52, 90, 58, 44, 68, 50];

export const VoiceNotePlayer: React.FC<VoiceNotePlayerProps> = ({
  src,
  durationSec = 0,
  outgoing = false,
}) => {
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const [playing, setPlaying] = useState(false);
  const [progress, setProgress] = useState(0);
  const [current, setCurrent] = useState(0);
  const [total, setTotal] = useState(durationSec);
  const [errMsg, setErrMsg] = useState("");

  useEffect(() => {
    return () => {
      if (audioRef.current) {
        audioRef.current.pause();
        audioRef.current = null;
      }
    };
  }, []);

  const togglePlay = async () => {
    if (!src) {
      setErrMsg("Audio data missing");
      return;
    }
    setErrMsg("");
    if (!audioRef.current) {
      const a = new Audio(src);
      audioRef.current = a;
      a.onloadedmetadata = () => {
        if (Number.isFinite(a.duration) && a.duration > 0) setTotal(Math.round(a.duration));
      };
      a.ontimeupdate = () => {
        const dur = Number.isFinite(a.duration) && a.duration > 0 ? a.duration : total || 1;
        setCurrent(a.currentTime);
        setProgress(Math.min(1, a.currentTime / dur));
      };
      a.onended = () => {
        setPlaying(false);
        setProgress(0);
        setCurrent(0);
      };
      a.onerror = () => {
        setPlaying(false);
        setErrMsg("Cannot play audio");
      };
    }

    if (playing) {
      audioRef.current.pause();
      setPlaying(false);
    } else {
      try {
        await audioRef.current.play();
        setPlaying(true);
      } catch {
        setErrMsg("Playback blocked");
      }
    }
  };

  return (
    <div className="flex items-center gap-2.5 min-w-[190px] max-w-[260px]">
      <button
        type="button"
        onClick={togglePlay}
        aria-label={playing ? "Pause voice note" : "Play voice note"}
        className={`w-9 h-9 rounded-full flex items-center justify-center shrink-0 cursor-pointer transition-transform active:scale-95 ${
          outgoing
            ? "bg-white/20 text-white hover:bg-white/30"
            : "bg-orange-600 text-white hover:bg-orange-700"
        }`}
      >
        {playing ? <Pause className="w-4 h-4 fill-current" /> : <Play className="w-4 h-4 fill-current ml-0.5" />}
      </button>

      <div className="flex-1 min-w-0">
        <div className="flex items-center gap-[3px] h-6">
          {WAVE_HEIGHTS.map((h, i) => {
            const active = i / WAVE_HEIGHTS.length <= progress;
            return (
              <span
                key={i}
                className={`w-[3px] rounded-full transition-colors ${
                  outgoing
                    ? active
                      ? "bg-white"
                      : "bg-white/40"
                    : active
                    ? "bg-orange-600 dark:bg-orange-400"
                    : "bg-slate-300 dark:bg-slate-600"
                }`}
                style={{ height: `${h}%` }}
              />
            );
          })}
        </div>
        <div className={`flex items-center justify-between text-[11px] font-mono tabular-nums mt-0.5 ${outgoing ? "text-white/80" : "text-slate-500 dark:text-slate-400"}`}>
          <span>{errMsg || formatDuration(playing ? current : total || durationSec)}</span>
          <Mic className="w-3 h-3 opacity-75" />
        </div>
      </div>
    </div>
  );
};
