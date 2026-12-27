import React, { useState } from "react";
import {
  ArrowLeft,
  ArrowRight,
  Copy,
  Check,
  KeyRound,
  Eye,
  EyeOff,
  AlertTriangle,
  ShieldCheck,
  Sparkles,
} from "lucide-react";
import { CountryPicker } from "./CountryPicker";
import { ORBIT_LOGO } from "../lib/constants";
import { generateStrongPassword, normalizePhoneDigits } from "../lib/crypto";
import { lookupUserByPhone, loginWithPassword, registerAccount } from "../lib/orbitDb";
import { isPermissionError, formatDbError } from "../lib/firebase";
import type { CountryOption, OrbitUser } from "../types/orbit";

interface AuthWizardProps {
  onAuthenticated: (user: OrbitUser) => void;
  dbLocked?: boolean;
  onShowRules?: () => void;
}

export const AuthWizard: React.FC<AuthWizardProps> = ({
  onAuthenticated,
  dbLocked = false,
  onShowRules,
}) => {
  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [name, setName] = useState("");
  const [gender, setGender] = useState("Male");
  const [country, setCountry] = useState("Pakistan");
  const [dialCode, setDialCode] = useState("+92");
  const [phone, setPhone] = useState("");
  const [existingUserName, setExistingUserName] = useState<string | null>(null);
  const [password, setPassword] = useState("");
  const [confirmPw, setConfirmPw] = useState("");
  const [showPw, setShowPw] = useState(false);
  const [copied, setCopied] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const handleCountryChange = (c: CountryOption) => {
    setCountry(c.name);
    setDialCode(c.code);
  };

  const handleStep1 = (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    if (name.trim().length < 2) {
      setError("Please enter your full name.");
      return;
    }
    setStep(2);
  };

  const handleCheckPhone = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    const digits = normalizePhoneDigits(phone);
    if (digits.length !== 11) {
      setError("Enter an 11-digit number (for example: 03001234567).");
      return;
    }
    setBusy(true);
    try {
      const existing = await lookupUserByPhone(digits);
      if (existing) {
        setExistingUserName(String(existing.name || digits));
        setPassword("");
      } else {
        setExistingUserName(null);
        setPassword("");
        setConfirmPw("");
        setStep(3);
      }
    } catch (err) {
      if (isPermissionError(err)) {
        setError(
          "Firebase Realtime Database rules are locked (orbit-68435). Update rules in Firebase Console to allow sign-up and login."
        );
      } else {
        setError(formatDbError(err));
      }
    } finally {
      setBusy(false);
    }
  };

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    if (!password) {
      setError("Enter your password to sign in.");
      return;
    }
    setBusy(true);
    try {
      const user = await loginWithPassword(phone, password);
      onAuthenticated(user);
    } catch (err) {
      setError((err as Error).message || "Could not sign in.");
    } finally {
      setBusy(false);
    }
  };

  const handleRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    if (password.length < 6) {
      setError("Password must be at least 6 characters.");
      return;
    }
    if (password !== confirmPw) {
      setError("Passwords do not match.");
      return;
    }
    setBusy(true);
    try {
      const user = await registerAccount({
        name,
        gender,
        country,
        dialCode,
        phone,
        password,
      });
      onAuthenticated(user);
    } catch (err) {
      setError(formatDbError(err));
    } finally {
      setBusy(false);
    }
  };

  const handleGeneratePassword = () => {
    const pw = generateStrongPassword(12);
    setPassword(pw);
    setConfirmPw(pw);
    setShowPw(true);
    setCopied(false);
  };

  const handleCopyPassword = async () => {
    if (!password) return;
    try {
      await navigator.clipboard.writeText(password);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {}
  };

  return (
    <div className="min-h-screen w-full flex flex-col lg:flex-row bg-[#f6f7f9] dark:bg-[#0c1016]">
      {/* Left Brand Showcase on Desktop */}
      <div className="hidden lg:flex lg:w-[46%] xl:w-[44%] bg-[#111722] text-white flex-col justify-between p-12 xl:p-16 relative overflow-hidden">
        <div
          className="absolute inset-0 pointer-events-none opacity-45"
          style={{
            background:
              "radial-gradient(600px circle at 20% 20%, rgba(234,88,12,0.28), transparent 60%), radial-gradient(500px circle at 85% 85%, rgba(15,118,110,0.25), transparent 60%)",
          }}
        />
        <div className="relative flex items-center gap-3">
          <img
            src={ORBIT_LOGO}
            alt="Orbit"
            className="w-10 h-10 rounded-xl object-cover"
          />
          <span className="font-display font-bold text-2xl tracking-tight">Orbit</span>
        </div>

        <div className="relative space-y-5 max-w-md">
          <h1 className="font-display font-bold text-4xl xl:text-[42px] leading-[1.12] tracking-tight text-balance">
            Quiet, reliable messaging built for real conversations.
          </h1>
          <p className="text-slate-300 text-base leading-relaxed">
            Private and group chats, voice messages, peer-to-peer voice and video calls,
            24-hour stories, and broadcast channels — synced live across your devices.
          </p>
        </div>

        <div className="relative flex items-center gap-6 text-sm text-slate-400">
          <span>WebRTC Calls</span>
          <span aria-hidden="true">·</span>
          <span>Live Stories</span>
          <span aria-hidden="true">·</span>
          <span>Voice Notes</span>
        </div>
      </div>

      {/* Right Auth Form Column */}
      <div className="flex-1 flex flex-col items-center justify-center p-5 sm:p-8 lg:p-12">
        <div className="w-full max-w-md">
          {/* Mobile Brand Header */}
          <div className="flex lg:hidden items-center justify-center gap-2.5 mb-7">
            <img src={ORBIT_LOGO} alt="Orbit" className="w-9 h-9 rounded-xl object-cover" />
            <span className="font-display font-bold text-2xl text-slate-900 dark:text-white tracking-tight">
              Orbit
            </span>
          </div>

          {dbLocked && (
            <div className="mb-5 rounded-2xl bg-amber-50 dark:bg-amber-500/10 border border-amber-200 dark:border-amber-500/30 p-4 text-amber-900 dark:text-amber-200 flex items-start gap-3">
              <AlertTriangle className="w-5 h-5 shrink-0 mt-0.5 text-amber-600 dark:text-amber-400" />
              <div className="text-xs sm:text-sm space-y-1.5 flex-1">
                <p className="font-semibold">Firebase rules are locked on orbit-68435</p>
                <p className="opacity-90 leading-relaxed">
                  Your Realtime Database and Firestore rules currently block access. Update them in Firebase Console to enable live accounts, chat, and calls.
                </p>
                {onShowRules && (
                  <button
                    type="button"
                    onClick={onShowRules}
                    className="underline font-semibold cursor-pointer"
                  >
                    View exact rules to paste
                  </button>
                )}
              </div>
            </div>
          )}

          <div className="rounded-2xl bg-white dark:bg-[#131923] border border-slate-200 dark:border-slate-800 shadow-sm p-6 sm:p-8">
            {/* Step progress bar */}
            <div className="flex items-center gap-2 mb-6">
              {[1, 2, 3].map((idx) => (
                <div
                  key={idx}
                  className={`h-1.5 flex-1 rounded-full transition-colors ${
                    idx <= step ? "bg-orange-600" : "bg-slate-200 dark:bg-slate-800"
                  }`}
                />
              ))}
            </div>

            {step === 1 && (
              <form onSubmit={handleStep1} className="space-y-5">
                <div>
                  <h2 className="font-display font-bold text-2xl text-slate-900 dark:text-white">
                    Welcome to Orbit
                  </h2>
                  <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
                    Tell us a bit about yourself to get started.
                  </p>
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1.5">
                    Full name
                  </label>
                  <input
                    type="text"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="e.g. Muhammad Zeeshan"
                    autoFocus
                    className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#1a2230] px-3.5 py-2.5 text-sm text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-orange-500/35 focus:border-orange-500 min-h-[44px]"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1.5">
                    Gender
                  </label>
                  <div className="grid grid-cols-3 gap-2">
                    {["Male", "Female", "Other"].map((g) => (
                      <button
                        key={g}
                        type="button"
                        onClick={() => setGender(g)}
                        className={`py-2.5 px-3 rounded-xl text-sm font-medium border transition-colors cursor-pointer min-h-[44px] ${
                          gender === g
                            ? "border-orange-600 bg-orange-50 dark:bg-orange-500/15 text-orange-700 dark:text-orange-300"
                            : "border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800"
                        }`}
                      >
                        {g}
                      </button>
                    ))}
                  </div>
                </div>

                <CountryPicker
                  label="Country"
                  value={country}
                  onChange={handleCountryChange}
                />

                {error && (
                  <p className="text-xs font-medium text-rose-600 dark:text-rose-400">{error}</p>
                )}

                <button
                  type="submit"
                  className="w-full inline-flex items-center justify-center gap-2 py-3 px-4 rounded-xl bg-orange-600 hover:bg-orange-700 text-white text-sm font-semibold transition-colors cursor-pointer min-h-[48px]"
                >
                  Continue
                  <ArrowRight className="w-4 h-4" />
                </button>
              </form>
            )}

            {step === 2 && !existingUserName && (
              <form onSubmit={handleCheckPhone} className="space-y-5">
                <div>
                  <button
                    type="button"
                    onClick={() => {
                      setStep(1);
                      setError("");
                    }}
                    className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-500 hover:text-slate-900 dark:hover:text-white mb-3 cursor-pointer"
                  >
                    <ArrowLeft className="w-3.5 h-3.5" />
                    Back
                  </button>
                  <h2 className="font-display font-bold text-2xl text-slate-900 dark:text-white">
                    Your phone number
                  </h2>
                  <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
                    Enter your 11-digit number to sign in or create your account.
                  </p>
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1.5">
                    Phone number ({country})
                  </label>
                  <input
                    type="tel"
                    inputMode="numeric"
                    maxLength={11}
                    value={phone}
                    onChange={(e) => setPhone(normalizePhoneDigits(e.target.value).slice(0, 11))}
                    placeholder="03001234567"
                    autoFocus
                    className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#1a2230] px-3.5 py-2.5 text-base font-mono tracking-wider text-slate-900 dark:text-white placeholder:text-slate-400 placeholder:tracking-normal focus:outline-none focus:ring-2 focus:ring-orange-500/35 focus:border-orange-500 min-h-[48px]"
                  />
                  <p className="text-xs text-slate-400 mt-1.5 font-mono">
                    {normalizePhoneDigits(phone).length} / 11 digits
                  </p>
                </div>

                {error && (
                  <p className="text-xs font-medium text-rose-600 dark:text-rose-400 leading-relaxed">
                    {error}
                  </p>
                )}

                <button
                  type="submit"
                  disabled={busy}
                  className="w-full inline-flex items-center justify-center gap-2 py-3 px-4 rounded-xl bg-orange-600 hover:bg-orange-700 disabled:opacity-60 text-white text-sm font-semibold transition-colors cursor-pointer min-h-[48px]"
                >
                  {busy ? "Checking..." : "Continue"}
                  {!busy && <ArrowRight className="w-4 h-4" />}
                </button>
              </form>
            )}

            {step === 2 && existingUserName && (
              <form onSubmit={handleLogin} className="space-y-5">
                <div>
                  <button
                    type="button"
                    onClick={() => {
                      setExistingUserName(null);
                      setPassword("");
                      setError("");
                    }}
                    className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-500 hover:text-slate-900 dark:hover:text-white mb-3 cursor-pointer"
                  >
                    <ArrowLeft className="w-3.5 h-3.5" />
                    Use different number
                  </button>
                  <h2 className="font-display font-bold text-2xl text-slate-900 dark:text-white">
                    Welcome back, {existingUserName}
                  </h2>
                  <p className="text-sm text-slate-500 dark:text-slate-400 mt-1 font-mono">
                    {phone}
                  </p>
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1.5">
                    Account password
                  </label>
                  <div className="relative">
                    <input
                      type={showPw ? "text" : "password"}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="Enter your password"
                      autoFocus
                      className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#1a2230] pl-3.5 pr-11 py-2.5 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-orange-500/35 focus:border-orange-500 min-h-[48px]"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPw((v) => !v)}
                      aria-label={showPw ? "Hide password" : "Show password"}
                      className="absolute right-2 top-1/2 -translate-y-1/2 w-9 h-9 flex items-center justify-center text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 cursor-pointer"
                    >
                      {showPw ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                </div>

                {error && (
                  <p className="text-xs font-medium text-rose-600 dark:text-rose-400">{error}</p>
                )}

                <button
                  type="submit"
                  disabled={busy}
                  className="w-full inline-flex items-center justify-center gap-2 py-3 px-4 rounded-xl bg-orange-600 hover:bg-orange-700 disabled:opacity-60 text-white text-sm font-semibold transition-colors cursor-pointer min-h-[48px]"
                >
                  <KeyRound className="w-4 h-4" />
                  {busy ? "Signing in..." : "Sign In"}
                </button>
              </form>
            )}

            {step === 3 && (
              <form onSubmit={handleRegister} className="space-y-5">
                <div>
                  <button
                    type="button"
                    onClick={() => {
                      setStep(2);
                      setError("");
                    }}
                    className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-500 hover:text-slate-900 dark:hover:text-white mb-3 cursor-pointer"
                  >
                    <ArrowLeft className="w-3.5 h-3.5" />
                    Back
                  </button>
                  <h2 className="font-display font-bold text-2xl text-slate-900 dark:text-white">
                    Create a password
                  </h2>
                  <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
                    Keep your account safe with at least 6 characters.
                  </p>
                </div>

                <div className="space-y-3">
                  <div className="relative">
                    <input
                      type={showPw ? "text" : "password"}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="New password"
                      autoFocus
                      className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#1a2230] pl-3.5 pr-11 py-2.5 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-orange-500/35 focus:border-orange-500 min-h-[48px]"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPw((v) => !v)}
                      aria-label={showPw ? "Hide password" : "Show password"}
                      className="absolute right-2 top-1/2 -translate-y-1/2 w-9 h-9 flex items-center justify-center text-slate-400 cursor-pointer"
                    >
                      {showPw ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>

                  <input
                    type={showPw ? "text" : "password"}
                    value={confirmPw}
                    onChange={(e) => setConfirmPw(e.target.value)}
                    placeholder="Confirm password"
                    className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#1a2230] px-3.5 py-2.5 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-orange-500/35 focus:border-orange-500 min-h-[48px]"
                  />

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={handleGeneratePassword}
                      className="flex-1 inline-flex items-center justify-center gap-1.5 py-2 px-3 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer min-h-[40px]"
                    >
                      <Sparkles className="w-3.5 h-3.5 text-orange-600" />
                      Generate Strong Password
                    </button>
                    {password && (
                      <button
                        type="button"
                        onClick={handleCopyPassword}
                        className="inline-flex items-center gap-1 py-2 px-3 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer min-h-[40px]"
                      >
                        {copied ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
                        {copied ? "Copied" : "Copy"}
                      </button>
                    )}
                  </div>
                </div>

                {error && (
                  <p className="text-xs font-medium text-rose-600 dark:text-rose-400">{error}</p>
                )}

                <button
                  type="submit"
                  disabled={busy}
                  className="w-full inline-flex items-center justify-center gap-2 py-3 px-4 rounded-xl bg-orange-600 hover:bg-orange-700 disabled:opacity-60 text-white text-sm font-semibold transition-colors cursor-pointer min-h-[48px]"
                >
                  <ShieldCheck className="w-4 h-4" />
                  {busy ? "Creating account..." : "Create Account"}
                </button>
              </form>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
