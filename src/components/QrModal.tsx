import React, { useEffect, useRef, useState } from "react";
import { X, QrCode, Camera, Upload, Copy, Check, ExternalLink } from "lucide-react";

interface QrModalProps {
  defaultText: string;
  onClose: () => void;
}

export const QrModal: React.FC<QrModalProps> = ({ defaultText, onClose }) => {
  const [tab, setTab] = useState<"create" | "scan">("create");
  const [text, setText] = useState(defaultText);
  const [scanResult, setScanResult] = useState("");
  const [scanError, setScanError] = useState("");
  const [copied, setCopied] = useState(false);
  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  const qrUrl = `https://api.qrserver.com/v1/create-qr-code/?size=280x280&data=${encodeURIComponent(
    text || "Orbit"
  )}`;

  const stopCamera = () => {
    streamRef.current?.getTracks().forEach((t) => t.stop());
    streamRef.current = null;
  };

  useEffect(() => {
    if (tab !== "scan") {
      stopCamera();
      return;
    }
    let active = true;
    (async () => {
      setScanError("");
      if (!navigator.mediaDevices?.getUserMedia) {
        setScanError("Camera unavailable. Upload a QR image instead.");
        return;
      }
      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: "environment" },
        });
        if (!active) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        streamRef.current = stream;
        if (videoRef.current) videoRef.current.srcObject = stream;

        const BD = (window as unknown as { BarcodeDetector?: new (o: { formats: string[] }) => { detect: (el: ImageBitmapSource) => Promise<{ rawValue: string }[]> } }).BarcodeDetector;
        if (BD) {
          const detector = new BD({ formats: ["qr_code"] });
          const scanLoop = async () => {
            if (!active || !videoRef.current) return;
            try {
              const found = await detector.detect(videoRef.current);
              if (found.length && found[0].rawValue) {
                setScanResult(found[0].rawValue);
                stopCamera();
                return;
              }
            } catch {}
            setTimeout(scanLoop, 450);
          };
          scanLoop();
        } else {
          setScanError("Live QR detection is unavailable in this browser. Upload a screenshot below.");
        }
      } catch {
        setScanError("Camera permission denied. Upload a QR image below.");
      }
    })();

    return () => {
      active = false;
      stopCamera();
    };
  }, [tab]);

  const handleFileScan = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setScanError("");
    const BD = (window as unknown as { BarcodeDetector?: new (o: { formats: string[] }) => { detect: (el: ImageBitmapSource) => Promise<{ rawValue: string }[]> } }).BarcodeDetector;
    if (!BD) {
      setScanError("Your browser does not support built-in QR decoding yet.");
      return;
    }
    try {
      const bitmap = await createImageBitmap(file);
      const detector = new BD({ formats: ["qr_code"] });
      const res = await detector.detect(bitmap);
      if (res[0]?.rawValue) setScanResult(res[0].rawValue);
      else setScanError("No QR code found in this image.");
    } catch {
      setScanError("Could not scan that image.");
    }
    e.target.value = "";
  };

  const handleCopy = async (val: string) => {
    try {
      await navigator.clipboard.writeText(val);
      setCopied(true);
      setTimeout(() => setCopied(false), 1600);
    } catch {}
  };

  return (
    <div
      className="fixed inset-0 z-[1400] bg-black/60 backdrop-blur-sm flex items-center justify-center p-4"
      onClick={() => {
        stopCamera();
        onClose();
      }}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-md rounded-2xl bg-white dark:bg-[#131923] border border-slate-200 dark:border-slate-800 shadow-2xl overflow-hidden animate-orbit-pop"
      >
        <div className="flex items-center justify-between px-5 py-4 border-b border-slate-200 dark:border-slate-800">
          <div className="flex items-center gap-2">
            <QrCode className="w-5 h-5 text-orange-600" />
            <h3 className="font-display font-bold text-lg text-slate-900 dark:text-white">
              QR Tools
            </h3>
          </div>
          <button
            type="button"
            onClick={() => {
              stopCamera();
              onClose();
            }}
            className="w-9 h-9 rounded-lg flex items-center justify-center hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-4">
          <div className="grid grid-cols-2 gap-1 p-1 rounded-xl bg-slate-100 dark:bg-slate-800">
            <button
              type="button"
              onClick={() => setTab("create")}
              className={`py-2 rounded-lg text-xs font-semibold cursor-pointer ${
                tab === "create"
                  ? "bg-white dark:bg-[#131923] text-slate-900 dark:text-white shadow-sm"
                  : "text-slate-500"
              }`}
            >
              Create QR
            </button>
            <button
              type="button"
              onClick={() => setTab("scan")}
              className={`inline-flex items-center justify-center gap-1.5 py-2 rounded-lg text-xs font-semibold cursor-pointer ${
                tab === "scan"
                  ? "bg-white dark:bg-[#131923] text-slate-900 dark:text-white shadow-sm"
                  : "text-slate-500"
              }`}
            >
              <Camera className="w-3.5 h-3.5" />
              Scan QR
            </button>
          </div>

          {tab === "create" ? (
            <div className="space-y-4">
              <div className="flex justify-center p-5 rounded-2xl bg-white border border-slate-200">
                <img
                  src={qrUrl}
                  alt="Generated QR code"
                  referrerPolicy="no-referrer"
                  className="w-52 h-52 object-contain"
                />
              </div>
              <input
                type="text"
                value={text}
                onChange={(e) => setText(e.target.value)}
                placeholder="Enter text, phone, or link"
                className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#1a2230] px-3.5 py-2.5 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-orange-500/35"
              />
              <a
                href={qrUrl}
                download="orbit-qr.png"
                target="_blank"
                rel="noreferrer"
                className="w-full inline-flex items-center justify-center gap-2 py-2.5 rounded-xl bg-orange-600 hover:bg-orange-700 text-white text-sm font-semibold min-h-[44px]"
              >
                Open / Save PNG
              </a>
            </div>
          ) : (
            <div className="space-y-4">
              {!scanResult && (
                <div className="rounded-2xl overflow-hidden bg-slate-900 h-56 relative flex items-center justify-center">
                  <video ref={videoRef} autoPlay playsInline muted className="w-full h-full object-cover" />
                </div>
              )}
              {scanError && (
                <p className="text-xs text-amber-600 dark:text-amber-400">{scanError}</p>
              )}
              {scanResult && (
                <div className="rounded-xl bg-emerald-50 dark:bg-emerald-500/15 border border-emerald-200 dark:border-emerald-500/30 p-3.5 space-y-2">
                  <p className="text-xs font-semibold text-emerald-700 dark:text-emerald-300">
                    Scanned Result
                  </p>
                  <p className="text-sm font-mono break-all text-slate-900 dark:text-white">
                    {scanResult}
                  </p>
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={() => handleCopy(scanResult)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs font-semibold cursor-pointer"
                    >
                      {copied ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
                      {copied ? "Copied" : "Copy"}
                    </button>
                    {/^https?:\/\//i.test(scanResult) && (
                      <a
                        href={scanResult}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-orange-600 text-white text-xs font-semibold"
                      >
                        <ExternalLink className="w-3.5 h-3.5" />
                        Open Link
                      </a>
                    )}
                  </div>
                </div>
              )}
              <input ref={fileRef} type="file" accept="image/*" hidden onChange={handleFileScan} />
              <button
                type="button"
                onClick={() => fileRef.current?.click()}
                className="w-full inline-flex items-center justify-center gap-2 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 text-sm font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer min-h-[44px]"
              >
                <Upload className="w-4 h-4" />
                Upload QR Image
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
