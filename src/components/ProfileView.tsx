import React, { useRef, useState } from "react";
import {
  Camera,
  FolderKanban,
  Bug,
  QrCode,
  ShieldCheck,
  Download,
  LogOut,
  Trash2,
  Plus,
  Check,
  Sun,
  Moon,
  Monitor,
  Palette,
} from "lucide-react";
import { Avatar } from "./Avatar";
import { CountryPicker } from "./CountryPicker";
import { ACCENTS, BUBBLE_PALETTES, WALLPAPERS } from "../lib/constants";
import { compressImageToDataUrl, uid } from "../lib/crypto";
import type { ChatLookPrefs, OrbitUser, SpaceItem, ThemeMode } from "../types/orbit";

interface ProfileViewProps {
  user: OrbitUser;
  look: ChatLookPrefs;
  spaces: SpaceItem[];
  adminUnlocked: boolean;
  canInstall: boolean;
  onUpdateProfile: (patch: Partial<OrbitUser>) => Promise<void>;
  onUpdateLook: (patch: Partial<ChatLookPrefs>) => void;
  onAddSpace: (space: SpaceItem) => void;
  onDeleteSpace: (id: string) => void;
  onUnlockAdmin: () => void;
  onOpenAdmin: () => void;
  onOpenFeedback: () => void;
  onOpenQr: () => void;
  onInstallApp: () => void;
  onLogout: () => void;
  onDeleteAccount: () => void;
  onToast: (msg: string) => void;
}

export const ProfileView: React.FC<ProfileViewProps> = ({
  user,
  look,
  spaces,
  adminUnlocked,
  canInstall,
  onUpdateProfile,
  onUpdateLook,
  onAddSpace,
  onDeleteSpace,
  onUnlockAdmin,
  onOpenAdmin,
  onOpenFeedback,
  onOpenQr,
  onInstallApp,
  onLogout,
  onDeleteAccount,
  onToast,
}) => {
  const [name, setName] = useState(user.name);
  const [bio, setBio] = useState(user.bio || "");
  const [country, setCountry] = useState(user.country || "Pakistan");
  const [saving, setSaving] = useState(false);
  const [nameClicks, setNameClicks] = useState(0);
  const [newSpaceName, setNewSpaceName] = useState("");
  const [showSpaceForm, setShowSpaceForm] = useState(false);
  const [confirmLogout, setConfirmLogout] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const avatarRef = useRef<HTMLInputElement>(null);

  const handleAvatarUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const dataUrl = await compressImageToDataUrl(file, 256, 0.78);
      await onUpdateProfile({ avatarUrl: dataUrl });
      onToast("Profile photo updated for everyone.");
    } catch {
      onToast("Could not upload photo.");
    }
    e.target.value = "";
  };

  const handleSaveProfile = async () => {
    setSaving(true);
    await onUpdateProfile({ name: name.trim() || user.name, bio: bio.trim(), country });
    setSaving(false);
    onToast("Profile saved.");
  };

  const handleSecretAdminClick = () => {
    const next = nameClicks + 1;
    setNameClicks(next);
    if (next >= 20) {
      setNameClicks(0);
      onUnlockAdmin();
      onToast("Admin Panel unlocked.");
    }
  };

  const handleCreateSpace = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newSpaceName.trim()) return;
    onAddSpace({
      id: uid("sp"),
      name: newSpaceName.trim(),
      description: "",
      items: [],
      createdAt: Date.now(),
    });
    setNewSpaceName("");
    setShowSpaceForm(false);
  };

  return (
    <div className="flex-1 h-full overflow-y-auto orbit-scroll bg-[#f6f7f9] dark:bg-[#0c1016]">
      <div className="max-w-3xl mx-auto px-4 sm:px-6 py-6 space-y-6 pb-28 md:pb-10">
        {/* Identity Header Card */}
        <section className="rounded-2xl bg-white dark:bg-[#131923] border border-slate-200 dark:border-slate-800 p-5 sm:p-6 space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-center gap-5">
            <div className="relative self-start">
              <Avatar name={user.name} src={user.avatarUrl} size="xl" />
              <input ref={avatarRef} type="file" accept="image/*" hidden onChange={handleAvatarUpload} />
              <button
                type="button"
                onClick={() => avatarRef.current?.click()}
                aria-label="Change profile photo"
                className="absolute -bottom-1 -right-1 w-9 h-9 rounded-full bg-orange-600 hover:bg-orange-700 text-white border-2 border-white dark:border-[#131923] flex items-center justify-center cursor-pointer shadow-sm"
              >
                <Camera className="w-4 h-4" />
              </button>
            </div>

            <div className="min-w-0 flex-1 space-y-1">
              <h1
                onClick={handleSecretAdminClick}
                className="font-display font-bold text-2xl text-slate-900 dark:text-white cursor-pointer select-none truncate"
                title={adminUnlocked ? "Admin unlocked" : ""}
              >
                {user.name}
              </h1>
              <p className="text-sm text-slate-500 dark:text-slate-400 font-mono">
                {user.phone} · {country}
              </p>
              {user.bio && (
                <p className="text-sm text-slate-600 dark:text-slate-300">{user.bio}</p>
              )}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2 border-t border-slate-100 dark:border-slate-800">
            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1.5">
                Display name
              </label>
              <input
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#1a2230] px-3.5 py-2.5 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-orange-500/35"
              />
            </div>

            <CountryPicker
              label="Country"
              value={country}
              onChange={(c) => setCountry(c.name)}
            />

            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1.5">
                Bio / About
              </label>
              <input
                type="text"
                value={bio}
                onChange={(e) => setBio(e.target.value)}
                placeholder="Write a short line about yourself..."
                className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#1a2230] px-3.5 py-2.5 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-orange-500/35"
              />
            </div>
          </div>

          <button
            type="button"
            disabled={saving}
            onClick={handleSaveProfile}
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-orange-600 hover:bg-orange-700 disabled:opacity-60 text-white text-sm font-semibold cursor-pointer min-h-[44px]"
          >
            <Check className="w-4 h-4" />
            {saving ? "Saving..." : "Save Profile"}
          </button>
        </section>

        {/* Spaces + Bugs & Feedback + QR Tools (Bugs & Feedback RIGHT BELOW Spaces!) */}
        <section className="rounded-2xl bg-white dark:bg-[#131923] border border-slate-200 dark:border-slate-800 overflow-hidden divide-y divide-slate-100 dark:divide-slate-800">
          {/* Spaces */}
          <div className="p-5 space-y-3">
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-teal-600/15 text-teal-700 dark:text-teal-300 flex items-center justify-center">
                  <FolderKanban className="w-5 h-5" />
                </div>
                <div>
                  <h2 className="font-display font-bold text-base text-slate-900 dark:text-white">
                    Spaces
                  </h2>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Organize your notes, links, and projects.
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowSpaceForm((v) => !v)}
                className="inline-flex items-center gap-1 px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                New
              </button>
            </div>

            {showSpaceForm && (
              <form onSubmit={handleCreateSpace} className="flex gap-2">
                <input
                  type="text"
                  value={newSpaceName}
                  onChange={(e) => setNewSpaceName(e.target.value)}
                  placeholder="Space name..."
                  className="flex-1 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#1a2230] px-3 py-2 text-sm text-slate-900 dark:text-white"
                />
                <button
                  type="submit"
                  className="px-4 py-2 rounded-xl bg-teal-600 text-white text-xs font-semibold cursor-pointer"
                >
                  Create
                </button>
              </form>
            )}

            {spaces.length === 0 ? (
              <p className="text-xs text-slate-400">No spaces yet — group your projects here.</p>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {spaces.map((sp) => (
                  <div
                    key={sp.id}
                    className="flex items-center justify-between gap-2 px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-[#1a2230] border border-slate-200/70 dark:border-slate-700/70"
                  >
                    <span className="text-sm font-medium text-slate-800 dark:text-slate-100 truncate">
                      {sp.name}
                    </span>
                    <button
                      type="button"
                      onClick={() => onDeleteSpace(sp.id)}
                      aria-label="Delete space"
                      className="text-slate-400 hover:text-rose-600 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Bugs & Feedback button RIGHT BELOW Spaces */}
          <button
            type="button"
            onClick={onOpenFeedback}
            className="w-full p-4 sm:px-5 flex items-center justify-between gap-3 text-left hover:bg-slate-50 dark:hover:bg-slate-800/50 transition-colors cursor-pointer min-h-[64px]"
          >
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-indigo-600/15 text-indigo-700 dark:text-indigo-300 flex items-center justify-center shrink-0">
                <Bug className="w-5 h-5" />
              </div>
              <div>
                <p className="font-display font-semibold text-sm text-slate-900 dark:text-white">
                  Bugs &amp; Feedback
                </p>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Report a bug with screenshots or rate your experience
                </p>
              </div>
            </div>
            <span className="text-xs font-semibold text-indigo-600 dark:text-indigo-400 shrink-0">
              Open
            </span>
          </button>

          {/* QR Scanner & Generator */}
          <button
            type="button"
            onClick={onOpenQr}
            className="w-full p-4 sm:px-5 flex items-center justify-between gap-3 text-left hover:bg-slate-50 dark:hover:bg-slate-800/50 transition-colors cursor-pointer min-h-[64px]"
          >
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-orange-600/15 text-orange-700 dark:text-orange-300 flex items-center justify-center shrink-0">
                <QrCode className="w-5 h-5" />
              </div>
              <div>
                <p className="font-display font-semibold text-sm text-slate-900 dark:text-white">
                  QR Scanner &amp; Generator
                </p>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Scan QR codes or share your Orbit contact QR
                </p>
              </div>
            </div>
            <span className="text-xs font-semibold text-orange-600 dark:text-orange-400 shrink-0">
              Open
            </span>
          </button>
        </section>

        {/* Chat Look Customization */}
        <section className="rounded-2xl bg-white dark:bg-[#131923] border border-slate-200 dark:border-slate-800 p-5 space-y-5">
          <div className="flex items-center gap-2.5">
            <Palette className="w-5 h-5 text-orange-600" />
            <h2 className="font-display font-bold text-base text-slate-900 dark:text-white">
              Chat Look
            </h2>
          </div>

          {/* Theme Switch */}
          <div>
            <p className="text-xs font-medium text-slate-500 dark:text-slate-400 mb-2">Theme</p>
            <div className="grid grid-cols-3 gap-2">
              {([
                { id: "light", label: "Day", icon: Sun },
                { id: "dark", label: "Night", icon: Moon },
                { id: "system", label: "System", icon: Monitor },
              ] as { id: ThemeMode; label: string; icon: React.FC<{ className?: string }> }[]).map((m) => {
                const Icon = m.icon;
                const active = look.theme === m.id;
                return (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => onUpdateLook({ theme: m.id })}
                    className={`flex items-center justify-center gap-2 py-2.5 rounded-xl border text-sm font-medium cursor-pointer min-h-[44px] ${
                      active
                        ? "border-orange-600 bg-orange-50 dark:bg-orange-500/15 text-orange-700 dark:text-orange-300"
                        : "border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300"
                    }`}
                  >
                    <Icon className="w-4 h-4" />
                    {m.label}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Accent */}
          <div>
            <p className="text-xs font-medium text-slate-500 dark:text-slate-400 mb-2">Accent color</p>
            <div className="flex flex-wrap gap-2.5">
              {ACCENTS.map((a) => (
                <button
                  key={a.id}
                  type="button"
                  title={a.label}
                  onClick={() => onUpdateLook({ accentId: a.id })}
                  className={`w-9 h-9 rounded-full cursor-pointer transition-transform ${
                    look.accentId === a.id ? "ring-2 ring-offset-2 ring-slate-900 dark:ring-white scale-110" : ""
                  }`}
                  style={{ backgroundColor: a.hex }}
                />
              ))}
            </div>
          </div>

          {/* Chat Wallpapers */}
          <div>
            <p className="text-xs font-medium text-slate-500 dark:text-slate-400 mb-2">Wallpaper</p>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
              {WALLPAPERS.map((w) => (
                <button
                  key={w.id}
                  type="button"
                  onClick={() => onUpdateLook({ wallpaperId: w.id })}
                  className={`h-14 rounded-xl border-2 text-xs font-semibold px-2 cursor-pointer transition-all ${
                    look.wallpaperId === w.id
                      ? "border-orange-600 ring-2 ring-orange-500/25"
                      : "border-slate-200 dark:border-slate-700"
                  }`}
                  style={{ background: look.theme === "dark" ? w.dark : w.light }}
                >
                  <span className="px-2 py-0.5 rounded bg-white/75 dark:bg-black/60 text-slate-900 dark:text-white">
                    {w.label}
                  </span>
                </button>
              ))}
            </div>
          </div>

          {/* Bubble Palettes */}
          <div>
            <p className="text-xs font-medium text-slate-500 dark:text-slate-400 mb-2">Message bubble color</p>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              {BUBBLE_PALETTES.map((b) => (
                <button
                  key={b.id}
                  type="button"
                  onClick={() => onUpdateLook({ bubbleId: b.id })}
                  className={`py-2 px-3 rounded-xl text-xs font-semibold text-white cursor-pointer ${
                    look.bubbleId === b.id ? "ring-2 ring-offset-2 ring-slate-900 dark:ring-white" : ""
                  }`}
                  style={{ backgroundColor: b.outBg }}
                >
                  {b.label}
                </button>
              ))}
            </div>
          </div>
        </section>

        {/* Bottom Account Actions */}
        <section className="space-y-2.5">
          {adminUnlocked && (
            <button
              type="button"
              onClick={onOpenAdmin}
              className="w-full flex items-center justify-center gap-2 py-3.5 rounded-xl bg-slate-900 hover:bg-slate-800 dark:bg-orange-600 dark:hover:bg-orange-700 text-white text-sm font-semibold cursor-pointer min-h-[48px]"
            >
              <ShieldCheck className="w-4 h-4" />
              Open Admin Panel
            </button>
          )}

          {canInstall && (
            <button
              type="button"
              onClick={onInstallApp}
              className="w-full flex items-center justify-center gap-2 py-3.5 rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-sm font-semibold cursor-pointer min-h-[48px]"
            >
              <Download className="w-4 h-4" />
              Install Application
            </button>
          )}

          <button
            type="button"
            onClick={() => setConfirmLogout(true)}
            className="w-full flex items-center justify-center gap-2 py-3.5 rounded-xl bg-white dark:bg-[#131923] border border-slate-300 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-900 dark:text-white text-sm font-semibold cursor-pointer min-h-[48px]"
          >
            <LogOut className="w-4 h-4" />
            Log Out
          </button>

          <button
            type="button"
            onClick={() => setConfirmDelete(true)}
            className="w-full flex items-center justify-center gap-2 py-3.5 rounded-xl bg-rose-50 dark:bg-rose-500/10 border border-rose-200 dark:border-rose-500/30 hover:bg-rose-100 dark:hover:bg-rose-500/20 text-rose-700 dark:text-rose-300 text-sm font-semibold cursor-pointer min-h-[48px]"
          >
            <Trash2 className="w-4 h-4" />
            Delete Account
          </button>
        </section>
      </div>

      {confirmLogout && (
        <div className="fixed inset-0 z-[1500] bg-black/60 flex items-center justify-center p-4">
          <div className="w-full max-w-sm rounded-2xl bg-white dark:bg-[#131923] p-6 space-y-3 shadow-2xl">
            <h3 className="font-display font-bold text-lg text-slate-900 dark:text-white">
              Log out of Orbit?
            </h3>
            <p className="text-sm text-slate-500 dark:text-slate-400">
              You can sign back in anytime with your 11-digit number and password.
            </p>
            <div className="flex gap-3 pt-2">
              <button
                type="button"
                onClick={() => setConfirmLogout(false)}
                className="flex-1 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 text-sm font-semibold cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={onLogout}
                className="flex-1 py-2.5 rounded-xl bg-slate-900 dark:bg-orange-600 text-white text-sm font-semibold cursor-pointer"
              >
                Log Out
              </button>
            </div>
          </div>
        </div>
      )}

      {confirmDelete && (
        <div className="fixed inset-0 z-[1500] bg-black/60 flex items-center justify-center p-4">
          <div className="w-full max-w-sm rounded-2xl bg-white dark:bg-[#131923] p-6 space-y-3 shadow-2xl">
            <h3 className="font-display font-bold text-lg text-slate-900 dark:text-white">
              Delete your account?
            </h3>
            <p className="text-sm text-slate-500 dark:text-slate-400">
              This permanently removes your account, profile photo, and active stories from Firebase.
            </p>
            <div className="flex gap-3 pt-2">
              <button
                type="button"
                onClick={() => setConfirmDelete(false)}
                className="flex-1 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 text-sm font-semibold cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={onDeleteAccount}
                className="flex-1 py-2.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-sm font-semibold cursor-pointer"
              >
                Delete Forever
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
