import React, { useEffect, useRef, useState } from "react";
import { Bug, MessageSquareHeart, X, Upload, Star, CheckCircle2 } from "lucide-react";
import { compressImageToDataUrl } from "../lib/crypto";
import { submitFeedback } from "../lib/orbitDb";
import type { OrbitUser } from "../types/orbit";

interface FeedbackModalProps {
  currentUser: OrbitUser;
  onClose: () => void;
  onToast: (msg: string) => void;
}

const RATING_LABELS = ["", "Poor", "Fair", "Good", "Very Good", "Excellent"];

export const FeedbackModal: React.FC<FeedbackModalProps> = ({
  currentUser,
  onClose,
  onToast,
}) => {
  const [mode, setMode] = useState<"hub" | "bug" | "feedback">("hub");
  const [discardPrompt, setDiscardPrompt] = useState(false);
  const [success, setSuccess] = useState<{ type: "bug" | "feedback"; rating: number; hadEmail: boolean; savedWhere: string } | null>(null);

  // Bug form
  const [bugTitle, setBugTitle] = useState("");
  const [bugDesc, setBugDesc] = useState("");
  const [bugEmail, setBugEmail] = useState("");
  const [screenshot, setScreenshot] = useState<string>("");
  const [screenshotName, setScreenshotName] = useState("");
  const [dragOver, setDragOver] = useState(false);
  const [bugError, setBugError] = useState("");
  const fileRef = useRef<HTMLInputElement>(null);

  // Feedback form
  const [rating, setRating] = useState(0);
  const [comment, setComment] = useState("");
  const [fbEmail, setFbEmail] = useState("");
  const [fbError, setFbError] = useState("");

  const [busy, setBusy] = useState(false);

  const isDirty = () => {
    if (mode === "bug") return Boolean(bugTitle.trim() || bugDesc.trim() || bugEmail.trim() || screenshot);
    if (mode === "feedback") return Boolean(rating > 0 || comment.trim() || fbEmail.trim());
    return false;
  };

  const resetForms = () => {
    setBugTitle("");
    setBugDesc("");
    setBugEmail("");
    setScreenshot("");
    setScreenshotName("");
    setBugError("");
    setRating(0);
    setComment("");
    setFbEmail("");
    setFbError("");
  };

  const requestCloseForm = () => {
    if (busy) return;
    if (isDirty()) setDiscardPrompt(true);
    else {
      resetForms();
      setMode("hub");
    }
  };

  const handleImageFile = async (file?: File | null) => {
    if (!file) return;
    if (!["image/png", "image/jpeg", "image/gif", "image/webp"].includes(file.type)) {
      setBugError("Choose a PNG, JPG, GIF, or WebP screenshot.");
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      setBugError("That image is over 5 MB.");
      return;
    }
    try {
      const compressed = await compressImageToDataUrl(file, 900, 0.78);
      setScreenshot(compressed);
      setScreenshotName(`${file.name} (${(file.size / 1048576).toFixed(1)} MB)`);
      setBugError("");
    } catch {
      setBugError("Could not process screenshot image.");
    }
  };

  // Support Ctrl+V image paste inside bug report form
  useEffect(() => {
    if (mode !== "bug") return;
    const onPaste = (e: ClipboardEvent) => {
      const f = e.clipboardData?.files?.[0];
      if (f) {
        e.preventDefault();
        handleImageFile(f);
      }
    };
    window.addEventListener("paste", onPaste);
    return () => window.removeEventListener("paste", onPaste);
  }, [mode]);

  const validEmail = (val: string) =>
    !val.trim() || /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(val.trim());

  const handleSubmitBug = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!bugTitle.trim()) return setBugError("Add a short bug title.");
    if (!bugDesc.trim()) return setBugError("Describe what happened.");
    if (!validEmail(bugEmail)) return setBugError("Enter a valid email or leave this empty.");

    setBugError("");
    setBusy(true);
    const res = await submitFeedback({
      type: "bug",
      title: bugTitle.trim(),
      description: bugDesc.trim(),
      email: bugEmail.trim() || undefined,
      screenshotUrl: screenshot || undefined,
      userPhone: currentUser.phone,
      userName: currentUser.name,
    });
    setBusy(false);

    if (!res.ok) onToast(res.error || "Saved locally; check Firebase rules.");
    setSuccess({
      type: "bug",
      rating: 0,
      hadEmail: Boolean(bugEmail.trim()),
      savedWhere: res.ok ? res.storedIn || "Firebase" : "Local",
    });
    resetForms();
    setMode("hub");
  };

  const handleSubmitFeedback = async (e: React.FormEvent) => {
    e.preventDefault();
    if (rating < 1) return setFbError("Choose a star rating first.");
    if (!validEmail(fbEmail)) return setFbError("Enter a valid email or leave this empty.");

    setFbError("");
    setBusy(true);
    const res = await submitFeedback({
      type: "feedback",
      rating,
      comment: comment.trim() || undefined,
      email: fbEmail.trim() || undefined,
      userPhone: currentUser.phone,
      userName: currentUser.name,
    });
    setBusy(false);

    if (!res.ok) onToast(res.error || "Saved locally; check Firebase rules.");
    setSuccess({
      type: "feedback",
      rating,
      hadEmail: Boolean(fbEmail.trim()),
      savedWhere: res.ok ? res.storedIn || "Firebase" : "Local",
    });
    resetForms();
    setMode("hub");
  };

  return (
    <div
      className="fixed inset-0 z-[1450] bg-[#15173d]/70 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto"
      onClick={() => (mode === "hub" ? onClose() : requestCloseForm())}
    >
      {/* Hub view matching the user's attached Feedback_Submission_Page design */}
      {mode === "hub" && !success && (
        <div
          onClick={(e) => e.stopPropagation()}
          className="w-full max-w-3xl rounded-2xl bg-[#f2f3fb] dark:bg-[#0f1320] border border-slate-200 dark:border-slate-800 shadow-2xl p-6 sm:p-9 animate-orbit-pop relative"
        >
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="absolute top-4 right-4 w-10 h-10 rounded-xl flex items-center justify-center text-slate-600 dark:text-slate-300 hover:bg-white/70 dark:hover:bg-slate-800 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>

          <div className="max-w-lg mb-7">
            <p className="inline-block text-xs font-semibold text-[#3744d8] dark:text-indigo-300 bg-white dark:bg-indigo-500/15 border border-[#d8daeb] dark:border-indigo-500/30 rounded-lg px-3 py-1 mb-3">
              We&rsquo;re listening
            </p>
            <h2 className="font-display font-bold text-3xl sm:text-4xl text-[#15173d] dark:text-white leading-tight">
              Help us make things better
            </h2>
            <p className="text-sm sm:text-base text-[#565a7c] dark:text-slate-400 mt-2">
              Report a bug or share feedback — it only takes a minute.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <section className="rounded-xl bg-[#15173d] text-white p-6 flex flex-col justify-between gap-5">
              <div className="space-y-2.5">
                <div className="w-10 h-10 rounded-xl bg-white/15 flex items-center justify-center">
                  <Bug className="w-5 h-5" />
                </div>
                <h3 className="font-display font-bold text-xl">
                  Something not working as expected?
                </h3>
                <p className="text-sm text-[#c4c7e8]">
                  Tell us what happened so we can fix it quickly.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setMode("bug")}
                className="self-start px-5 py-3 rounded-lg bg-white text-[#15173d] font-semibold text-sm hover:bg-slate-100 cursor-pointer min-h-[44px]"
              >
                Report a Bug
              </button>
            </section>

            <section className="rounded-xl bg-white dark:bg-[#161c2e] border border-[#d8daeb] dark:border-slate-700 p-6 flex flex-col justify-between gap-5">
              <div className="space-y-2.5">
                <div className="w-10 h-10 rounded-xl bg-[#eceefe] dark:bg-indigo-500/20 text-[#3744d8] dark:text-indigo-300 flex items-center justify-center">
                  <MessageSquareHeart className="w-5 h-5" />
                </div>
                <h3 className="font-display font-bold text-xl text-[#15173d] dark:text-white">
                  Your experience matters
                </h3>
                <p className="text-sm text-[#565a7c] dark:text-slate-400">
                  Tell us what you think. It helps us improve Orbit.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setMode("feedback")}
                className="self-start px-5 py-3 rounded-lg bg-[#3744d8] hover:bg-[#252fa8] text-white font-semibold text-sm cursor-pointer min-h-[44px]"
              >
                Share Feedback
              </button>
            </section>
          </div>
        </div>
      )}

      {/* Bug Report Dialog */}
      {mode === "bug" && (
        <form
          onSubmit={handleSubmitBug}
          onClick={(e) => e.stopPropagation()}
          onDragOver={(e) => {
            e.preventDefault();
            setDragOver(true);
          }}
          onDragLeave={() => setDragOver(false)}
          onDrop={(e) => {
            e.preventDefault();
            setDragOver(false);
            handleImageFile(e.dataTransfer.files?.[0]);
          }}
          className="w-full max-w-lg rounded-2xl bg-white dark:bg-[#131923] shadow-2xl overflow-hidden animate-orbit-pop"
        >
          <div
            className="flex items-center justify-between px-6 py-4 text-white"
            style={{ background: "linear-gradient(135deg, #15173d, #2c3178)" }}
          >
            <h3 className="font-display font-bold text-lg">Report a bug</h3>
            <button
              type="button"
              onClick={requestCloseForm}
              aria-label="Close"
              className="w-9 h-9 rounded-lg bg-white/15 hover:bg-white/25 flex items-center justify-center cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="p-6 space-y-4 max-h-[70vh] overflow-y-auto orbit-scroll">
            <div>
              <label className="block text-sm font-semibold text-slate-800 dark:text-slate-200 mb-1">
                Bug title
              </label>
              <input
                type="text"
                value={bugTitle}
                onChange={(e) => setBugTitle(e.target.value)}
                placeholder="e.g. Message menu cut off"
                autoFocus
                className="w-full rounded-lg border border-[#b9bdd9] dark:border-slate-700 bg-white dark:bg-[#1a2230] px-3.5 py-2.5 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#3744d8]/35"
              />
            </div>

            <div>
              <label className="block text-sm font-semibold text-slate-800 dark:text-slate-200 mb-1">
                Problem description
              </label>
              <textarea
                rows={4}
                value={bugDesc}
                onChange={(e) => setBugDesc(e.target.value)}
                placeholder="What happened? Steps to reproduce..."
                className="w-full rounded-lg border border-[#b9bdd9] dark:border-slate-700 bg-white dark:bg-[#1a2230] px-3.5 py-2.5 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#3744d8]/35 resize-none"
              />
            </div>

            <div>
              <label className="block text-sm font-semibold text-slate-800 dark:text-slate-200 mb-1">
                Screenshot (optional · drag, drop or paste)
              </label>
              <input
                ref={fileRef}
                type="file"
                accept="image/*"
                hidden
                onChange={(e) => {
                  handleImageFile(e.target.files?.[0]);
                  e.target.value = "";
                }}
              />
              {!screenshot ? (
                <button
                  type="button"
                  onClick={() => fileRef.current?.click()}
                  className={`w-full rounded-xl border-2 border-dashed p-5 text-center transition-colors cursor-pointer ${
                    dragOver
                      ? "border-[#3744d8] bg-[#eceefe] dark:bg-indigo-500/20"
                      : "border-[#a9aed4] dark:border-slate-700 bg-[#f7f8ff] dark:bg-[#1a2230]"
                  }`}
                >
                  <Upload className="w-5 h-5 mx-auto text-[#3744d8] dark:text-indigo-400 mb-1" />
                  <span className="text-sm font-semibold text-[#3744d8] dark:text-indigo-300">
                    Add a screenshot
                  </span>
                </button>
              ) : (
                <div className="rounded-xl border border-slate-200 dark:border-slate-700 overflow-hidden">
                  <img
                    src={screenshot}
                    alt="Bug screenshot preview"
                    className="w-full h-40 object-contain bg-slate-100 dark:bg-slate-900"
                  />
                  <div className="flex items-center justify-between gap-2 px-3 py-2 text-xs">
                    <span className="truncate text-slate-600 dark:text-slate-300">
                      {screenshotName}
                    </span>
                    <div className="flex gap-3 shrink-0">
                      <button
                        type="button"
                        onClick={() => fileRef.current?.click()}
                        className="font-semibold text-[#3744d8] underline cursor-pointer"
                      >
                        Replace
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setScreenshot("");
                          setScreenshotName("");
                        }}
                        className="font-semibold text-rose-600 underline cursor-pointer"
                      >
                        Remove
                      </button>
                    </div>
                  </div>
                </div>
              )}
            </div>

            <div>
              <label className="block text-sm font-semibold text-slate-800 dark:text-slate-200 mb-1">
                Email (optional)
              </label>
              <input
                type="email"
                value={bugEmail}
                onChange={(e) => setBugEmail(e.target.value)}
                placeholder="you@example.com"
                className="w-full rounded-lg border border-[#b9bdd9] dark:border-slate-700 bg-white dark:bg-[#1a2230] px-3.5 py-2.5 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#3744d8]/35"
              />
            </div>

            {bugError && (
              <p className="text-xs font-semibold text-rose-600 dark:text-rose-400">{bugError}</p>
            )}
          </div>

          <div className="flex justify-end gap-3 px-6 py-4 border-t border-slate-200 dark:border-slate-800">
            <button
              type="button"
              onClick={requestCloseForm}
              className="px-4 py-2.5 rounded-lg border border-slate-300 dark:border-slate-700 text-sm font-semibold text-slate-700 dark:text-slate-200 cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={busy}
              className="px-5 py-2.5 rounded-lg bg-[#3744d8] hover:bg-[#252fa8] disabled:opacity-60 text-white text-sm font-semibold cursor-pointer"
            >
              {busy ? "Sending..." : "Send report"}
            </button>
          </div>
        </form>
      )}

      {/* Share Feedback Dialog */}
      {mode === "feedback" && (
        <form
          onSubmit={handleSubmitFeedback}
          onClick={(e) => e.stopPropagation()}
          className="w-full max-w-lg rounded-2xl bg-white dark:bg-[#131923] shadow-2xl overflow-hidden animate-orbit-pop"
        >
          <div
            className="flex items-center justify-between px-6 py-4 text-white"
            style={{ background: "linear-gradient(135deg, #252fa8, #4f5cf0)" }}
          >
            <h3 className="font-display font-bold text-lg">Share feedback</h3>
            <button
              type="button"
              onClick={requestCloseForm}
              aria-label="Close"
              className="w-9 h-9 rounded-lg bg-white/15 hover:bg-white/25 flex items-center justify-center cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="p-6 space-y-4">
            <div className="text-center space-y-2">
              <p className="text-sm font-semibold text-slate-800 dark:text-slate-200">
                How was your experience?
              </p>
              <div className="flex items-center justify-center gap-1.5">
                {[1, 2, 3, 4, 5].map((n) => (
                  <button
                    key={n}
                    type="button"
                    onClick={() => {
                      setRating(n);
                      setFbError("");
                    }}
                    aria-label={`${n} of 5 stars`}
                    className="w-12 h-12 rounded-xl flex items-center justify-center hover:bg-indigo-50 dark:hover:bg-indigo-500/15 cursor-pointer transition-transform active:scale-95"
                  >
                    <Star
                      className={`w-8 h-8 transition-colors ${
                        n <= rating
                          ? "fill-[#3744d8] stroke-[#3744d8] dark:fill-amber-400 dark:stroke-amber-400"
                          : "fill-transparent stroke-slate-400"
                      }`}
                    />
                  </button>
                ))}
              </div>
              <p className="text-base font-bold text-[#3744d8] dark:text-indigo-300 min-h-[1.5rem]">
                {RATING_LABELS[rating]}
              </p>
            </div>

            <div>
              <label className="block text-sm font-semibold text-slate-800 dark:text-slate-200 mb-1">
                Comment (optional)
              </label>
              <textarea
                rows={4}
                value={comment}
                onChange={(e) => setComment(e.target.value)}
                placeholder="Tell us what you liked or what we can improve..."
                className="w-full rounded-lg border border-[#b9bdd9] dark:border-slate-700 bg-white dark:bg-[#1a2230] px-3.5 py-2.5 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#3744d8]/35 resize-none"
              />
            </div>

            <div>
              <label className="block text-sm font-semibold text-slate-800 dark:text-slate-200 mb-1">
                Email (optional)
              </label>
              <input
                type="email"
                value={fbEmail}
                onChange={(e) => setFbEmail(e.target.value)}
                placeholder="you@example.com"
                className="w-full rounded-lg border border-[#b9bdd9] dark:border-slate-700 bg-white dark:bg-[#1a2230] px-3.5 py-2.5 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#3744d8]/35"
              />
            </div>

            {fbError && (
              <p className="text-xs font-semibold text-rose-600 dark:text-rose-400">{fbError}</p>
            )}
          </div>

          <div className="flex justify-end gap-3 px-6 py-4 border-t border-slate-200 dark:border-slate-800">
            <button
              type="button"
              onClick={requestCloseForm}
              className="px-4 py-2.5 rounded-lg border border-slate-300 dark:border-slate-700 text-sm font-semibold text-slate-700 dark:text-slate-200 cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={busy}
              className="px-5 py-2.5 rounded-lg bg-[#3744d8] hover:bg-[#252fa8] disabled:opacity-60 text-white text-sm font-semibold cursor-pointer"
            >
              {busy ? "Sending..." : "Send feedback"}
            </button>
          </div>
        </form>
      )}

      {/* Discard Confirmation */}
      {discardPrompt && (
        <div className="fixed inset-0 z-[1500] bg-black/50 flex items-center justify-center p-4">
          <div className="w-full max-w-sm rounded-2xl bg-white dark:bg-[#131923] p-6 space-y-3 shadow-2xl">
            <h4 className="font-display font-bold text-lg text-slate-900 dark:text-white">
              Discard what you wrote?
            </h4>
            <p className="text-sm text-slate-500 dark:text-slate-400">
              Closing now will clear your draft.
            </p>
            <div className="flex gap-3 pt-2">
              <button
                type="button"
                onClick={() => setDiscardPrompt(false)}
                className="flex-1 py-2.5 rounded-lg border border-slate-300 dark:border-slate-700 text-sm font-semibold cursor-pointer"
              >
                Keep editing
              </button>
              <button
                type="button"
                onClick={() => {
                  setDiscardPrompt(false);
                  resetForms();
                  setMode("hub");
                }}
                className="flex-1 py-2.5 rounded-lg bg-[#3744d8] text-white text-sm font-semibold cursor-pointer"
              >
                Discard
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Success Dialog */}
      {success && (
        <div
          onClick={(e) => e.stopPropagation()}
          className={`w-full max-w-sm rounded-2xl p-7 text-center shadow-2xl animate-orbit-pop space-y-4 ${
            success.type === "feedback"
              ? "bg-[#252fa8] text-white"
              : "bg-white dark:bg-[#131923] text-slate-900 dark:text-white"
          }`}
        >
          {success.type === "bug" ? (
            <CheckCircle2 className="w-16 h-16 mx-auto text-emerald-600" />
          ) : (
            <div className="flex items-center justify-center gap-1.5">
              {[1, 2, 3, 4, 5].map((n) => (
                <Star
                  key={n}
                  className={`w-8 h-8 ${
                    n <= success.rating
                      ? "fill-[#ffd166] stroke-[#ffd166]"
                      : "fill-white/20 stroke-white/60"
                  }`}
                />
              ))}
            </div>
          )}
          <h3 className="font-display font-bold text-xl">
            {success.type === "bug"
              ? "Report Successfully Received!"
              : "Thank You for Sharing Your Thoughts!"}
          </h3>
          <p className={`text-sm ${success.type === "feedback" ? "text-white/85" : "text-slate-500 dark:text-slate-400"}`}>
            {success.type === "bug"
              ? "Thanks for helping us improve. Our team will review your report."
              : "Your feedback helps us create a better Orbit experience."}
            {success.hadEmail ? " Your email was included." : ""}
          </p>
          <p className={`text-xs ${success.type === "feedback" ? "text-white/70" : "text-slate-400"}`}>
            Saved to: {success.savedWhere}
          </p>
          <button
            type="button"
            onClick={() => {
              setSuccess(null);
              onClose();
            }}
            className={`w-full py-3 rounded-xl font-semibold text-sm cursor-pointer min-h-[46px] ${
              success.type === "feedback"
                ? "bg-white text-[#252fa8]"
                : "bg-[#3744d8] text-white"
            }`}
          >
            Got it
          </button>
        </div>
      )}
    </div>
  );
};
