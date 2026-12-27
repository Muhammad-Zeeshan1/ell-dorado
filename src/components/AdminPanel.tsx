import React, { useEffect, useMemo, useState } from "react";
import {
  ShieldCheck,
  X,
  Search,
  RefreshCw,
  LogIn,
  Ban,
  Undo2,
  Trash2,
  Megaphone,
  Bug,
  Star,
  CheckCircle2,
  Copy,
  Check,
  Database,
  AlertTriangle,
  History,
  Users,
} from "lucide-react";
import { Avatar } from "./Avatar";
import { RTDB_RULES_SNIPPET, FIRESTORE_RULES_SNIPPET } from "../lib/constants";
import { formatRelativeDate } from "../lib/crypto";
import { runDatabaseHealthCheck } from "../lib/firebase";
import {
  fetchAdminSnapshot,
  adminBanUser,
  adminUnbanUser,
  adminDeleteUser,
  adminLoginAs,
  publishAnnouncement,
  clearAnnouncement,
  updateFeedbackStatus,
  deleteFeedbackEntry,
} from "../lib/orbitDb";
import type {
  AdminBanRecord,
  AdminLogEntry,
  AnnouncementBanner,
  DbHealthState,
  FeedbackEntry,
  OrbitUser,
} from "../types/orbit";

interface AdminPanelProps {
  currentUser: OrbitUser;
  presenceMap: Record<string, { online: boolean; lastSeen: number }>;
  currentAnnouncement: AnnouncementBanner | null;
  onLoginAs: (user: OrbitUser) => void;
  onClose: () => void;
  onToast: (msg: string) => void;
  initialTab?: "users" | "feedback" | "broadcast" | "logs" | "database";
}

export const AdminPanel: React.FC<AdminPanelProps> = ({
  currentUser,
  presenceMap,
  currentAnnouncement,
  onLoginAs,
  onClose,
  onToast,
  initialTab = "users",
}) => {
  const [tab, setTab] = useState(initialTab);
  const [loading, setLoading] = useState(true);
  const [users, setUsers] = useState<OrbitUser[]>([]);
  const [bans, setBans] = useState<Record<string, AdminBanRecord>>({});
  const [logs, setLogs] = useState<AdminLogEntry[]>([]);
  const [feedback, setFeedback] = useState<FeedbackEntry[]>([]);
  const [storyCount, setStoryCount] = useState(0);
  const [channelCount, setChannelCount] = useState(0);

  const [query, setQuery] = useState("");
  const [userFilter, setUserFilter] = useState<"all" | "active" | "banned" | "admins">("all");
  const [broadcastDraft, setBroadcastDraft] = useState(currentAnnouncement?.text || "");
  const [confirmDeletePhone, setConfirmDeletePhone] = useState<OrbitUser | null>(null);
  const [health, setHealth] = useState<DbHealthState | null>(null);
  const [copiedKey, setCopiedKey] = useState<string>("");

  const loadAll = async () => {
    setLoading(true);
    const [snap, dbHealth] = await Promise.all([
      fetchAdminSnapshot(),
      runDatabaseHealthCheck(),
    ]);
    setUsers(snap.users);
    setBans(snap.bans);
    setLogs(snap.logs);
    setStoryCount(snap.storyCount);
    setChannelCount(snap.channelCount);
    setFeedback(snap.feedback);
    setHealth(dbHealth);
    setLoading(false);
  };

  useEffect(() => {
    loadAll();
  }, []);

  const isBanned = (phone: string) => {
    const rec = bans[phone];
    return Boolean(rec && rec.until > Date.now());
  };

  const onlineCount = useMemo(
    () => users.filter((u) => presenceMap[u.phone]?.online).length,
    [users, presenceMap]
  );
  const bannedCount = useMemo(
    () => users.filter((u) => isBanned(u.phone)).length,
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [users, bans]
  );
  const openFeedbackCount = useMemo(
    () => feedback.filter((f) => f.status !== "resolved").length,
    [feedback]
  );

  const filteredUsers = useMemo(() => {
    const q = query.trim().toLowerCase();
    return users.filter((u) => {
      if (userFilter === "banned" && !isBanned(u.phone)) return false;
      if (userFilter === "active" && isBanned(u.phone)) return false;
      if (userFilter === "admins" && !u.isAdmin) return false;
      if (!q) return true;
      return (
        u.name.toLowerCase().includes(q) ||
        u.phone.includes(q) ||
        (u.country || "").toLowerCase().includes(q)
      );
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [users, bans, query, userFilter]);

  const handleBan = async (u: OrbitUser, hours: number) => {
    try {
      await adminBanUser(currentUser, u.phone, hours);
      onToast(hours <= 0 ? `${u.name} permanently banned.` : `${u.name} banned for ${hours}h.`);
      loadAll();
    } catch {
      onToast("Could not ban user. Check Firebase rules.");
    }
  };

  const handleUnban = async (u: OrbitUser) => {
    try {
      await adminUnbanUser(currentUser, u.phone);
      onToast(`${u.name} unbanned.`);
      loadAll();
    } catch {
      onToast("Could not unban user.");
    }
  };

  const handleDeleteConfirm = async () => {
    if (!confirmDeletePhone) return;
    try {
      await adminDeleteUser(currentUser, confirmDeletePhone.phone);
      onToast(`${confirmDeletePhone.name} deleted permanently.`);
      setConfirmDeletePhone(null);
      loadAll();
    } catch {
      onToast("Delete failed. Check Firebase RTDB rules.");
    }
  };

  const handleLoginAs = async (u: OrbitUser) => {
    const target = await adminLoginAs(u.phone);
    if (!target) {
      onToast("Could not load user account.");
      return;
    }
    onLoginAs(target);
  };

  const handleCopy = async (label: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(label);
      setTimeout(() => setCopiedKey(""), 1800);
    } catch {}
  };

  const tabs = [
    { id: "users" as const, label: "Users", icon: Users, count: users.length },
    { id: "feedback" as const, label: "Bugs & Feedback", icon: Bug, count: openFeedbackCount },
    { id: "broadcast" as const, label: "Broadcast", icon: Megaphone },
    { id: "logs" as const, label: "Audit Log", icon: History, count: logs.length },
    { id: "database" as const, label: "DB & Rules", icon: Database },
  ];

  return (
    <div className="fixed inset-0 z-[1480] bg-black/65 backdrop-blur-sm flex items-center justify-center p-2 sm:p-5">
      <div className="w-full max-w-6xl h-[92vh] rounded-2xl bg-[#f6f7f9] dark:bg-[#0c1016] border border-slate-200 dark:border-slate-800 shadow-2xl flex flex-col overflow-hidden animate-orbit-pop">
        {/* Header */}
        <div className="flex items-center justify-between gap-4 px-5 py-4 bg-white dark:bg-[#131923] border-b border-slate-200 dark:border-slate-800">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-slate-900 dark:bg-orange-600 text-white flex items-center justify-center shrink-0">
              <ShieldCheck className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h2 className="font-display font-bold text-lg text-slate-900 dark:text-white truncate">
                Orbit Admin Console
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                Project orbit-68435 · Live RTDB &amp; Firestore controls
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={loadAll}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer min-h-[40px]"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`} />
              Refresh
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close admin panel"
              className="w-10 h-10 rounded-xl flex items-center justify-center text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Summary KPI Strip */}
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5 px-5 py-3 bg-white dark:bg-[#131923] border-b border-slate-200 dark:border-slate-800">
          {[
            { label: "Total Users", value: users.length },
            { label: "Online Now", value: onlineCount },
            { label: "Banned", value: bannedCount },
            { label: "Active Stories", value: storyCount },
            { label: "Channels", value: channelCount },
            { label: "Open Reports", value: openFeedbackCount },
          ].map((stat) => (
            <div
              key={stat.label}
              className="rounded-xl bg-slate-50 dark:bg-[#1a2230] px-3.5 py-2.5 border border-slate-200/70 dark:border-slate-800"
            >
              <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">{stat.label}</p>
              <p className="font-display font-bold text-xl text-slate-900 dark:text-white tabular-nums">
                {stat.value}
              </p>
            </div>
          ))}
        </div>

        {/* Tabs */}
        <div className="flex items-center gap-1.5 px-5 py-2.5 bg-white dark:bg-[#131923] border-b border-slate-200 dark:border-slate-800 overflow-x-auto no-scrollbar">
          {tabs.map((t) => {
            const Icon = t.icon;
            const active = tab === t.id;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => setTab(t.id)}
                className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer min-h-[38px] ${
                  active
                    ? "bg-slate-900 dark:bg-orange-600 text-white"
                    : "text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                {t.label}
                {typeof t.count === "number" && (
                  <span className="opacity-75 font-mono">({t.count})</span>
                )}
              </button>
            );
          })}
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto orbit-scroll p-4 sm:p-5">
          {tab === "users" && (
            <div className="space-y-4">
              <div className="flex flex-col sm:flex-row gap-3 sm:items-center justify-between">
                <div className="relative flex-1 max-w-md">
                  <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                    placeholder="Search name, phone, or country..."
                    className="w-full pl-9 pr-3 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#131923] text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-orange-500/35"
                  />
                </div>
                <div className="flex items-center gap-1 p-1 rounded-xl bg-slate-200/70 dark:bg-slate-800 self-start">
                  {(["all", "active", "banned", "admins"] as const).map((f) => (
                    <button
                      key={f}
                      type="button"
                      onClick={() => setUserFilter(f)}
                      className={`px-3 py-1.5 rounded-lg text-xs font-semibold capitalize cursor-pointer ${
                        userFilter === f
                          ? "bg-white dark:bg-[#131923] text-slate-900 dark:text-white shadow-sm"
                          : "text-slate-600 dark:text-slate-400"
                      }`}
                    >
                      {f}
                    </button>
                  ))}
                </div>
              </div>

              {loading ? (
                <div className="py-12 text-center text-sm text-slate-500">Loading accounts...</div>
              ) : filteredUsers.length === 0 ? (
                <div className="rounded-2xl bg-white dark:bg-[#131923] border border-slate-200 dark:border-slate-800 p-10 text-center space-y-2">
                  <p className="font-semibold text-slate-900 dark:text-white">No accounts found</p>
                  <p className="text-xs text-slate-500">
                    If Firebase rules are locked, check the &ldquo;DB &amp; Rules&rdquo; tab.
                  </p>
                </div>
              ) : (
                <div className="space-y-2.5">
                  {filteredUsers.map((u) => {
                    const banned = isBanned(u.phone);
                    const online = Boolean(presenceMap[u.phone]?.online);
                    return (
                      <div
                        key={u.phone}
                        className="rounded-2xl bg-white dark:bg-[#131923] border border-slate-200 dark:border-slate-800 p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4"
                      >
                        <div className="flex items-center gap-3.5 min-w-0">
                          <Avatar name={u.name} src={u.avatarUrl} size="md" online={online} />
                          <div className="min-w-0">
                            <p className="font-display font-semibold text-sm text-slate-900 dark:text-white truncate">
                              {u.name}
                              {u.isAdmin ? " · Admin" : ""}
                              {banned ? " · Suspended" : ""}
                            </p>
                            <p className="text-xs text-slate-500 dark:text-slate-400 font-mono truncate">
                              {u.phone} · {u.country || "Pakistan"}
                              {u.createdAt ? ` · Joined ${formatRelativeDate(u.createdAt)}` : ""}
                            </p>
                          </div>
                        </div>

                        <div className="flex flex-wrap items-center gap-2 shrink-0">
                          <button
                            type="button"
                            onClick={() => handleLoginAs(u)}
                            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-slate-900 dark:bg-slate-700 hover:bg-slate-800 text-white text-xs font-semibold cursor-pointer"
                          >
                            <LogIn className="w-3.5 h-3.5" />
                            Login As
                          </button>

                          {banned ? (
                            <button
                              type="button"
                              onClick={() => handleUnban(u)}
                              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold cursor-pointer"
                            >
                              <Undo2 className="w-3.5 h-3.5" />
                              Unban
                            </button>
                          ) : (
                            <>
                              <button
                                type="button"
                                onClick={() => handleBan(u, 24)}
                                className="px-2.5 py-2 rounded-xl border border-amber-300 dark:border-amber-700 text-amber-700 dark:text-amber-300 text-xs font-semibold cursor-pointer"
                              >
                                Ban 24h
                              </button>
                              <button
                                type="button"
                                onClick={() => handleBan(u, 24 * 7)}
                                className="px-2.5 py-2 rounded-xl border border-amber-300 dark:border-amber-700 text-amber-700 dark:text-amber-300 text-xs font-semibold cursor-pointer"
                              >
                                7d
                              </button>
                              <button
                                type="button"
                                onClick={() => handleBan(u, 0)}
                                className="inline-flex items-center gap-1 px-2.5 py-2 rounded-xl border border-rose-300 dark:border-rose-700 text-rose-600 dark:text-rose-400 text-xs font-semibold cursor-pointer"
                              >
                                <Ban className="w-3 h-3" />
                                Perm
                              </button>
                            </>
                          )}

                          <button
                            type="button"
                            onClick={() => setConfirmDeletePhone(u)}
                            className="inline-flex items-center gap-1 px-3 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                            Delete
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {tab === "feedback" && (
            <div className="space-y-3">
              {feedback.length === 0 ? (
                <div className="rounded-2xl bg-white dark:bg-[#131923] border border-slate-200 dark:border-slate-800 p-10 text-center text-sm text-slate-500">
                  No bug reports or feedback submitted yet.
                </div>
              ) : (
                feedback.map((item) => (
                  <div
                    key={item.id}
                    className="rounded-2xl bg-white dark:bg-[#131923] border border-slate-200 dark:border-slate-800 p-4 space-y-3"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div className="space-y-1 min-w-0 flex-1">
                        <div className="flex items-center gap-2 text-xs text-slate-500">
                          {item.type === "bug" ? (
                            <span className="inline-flex items-center gap-1 font-semibold text-rose-600 dark:text-rose-400">
                              <Bug className="w-3.5 h-3.5" /> Bug Report
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 font-semibold text-indigo-600 dark:text-indigo-400">
                              <Star className="w-3.5 h-3.5 fill-current" /> {item.rating}/5 Feedback
                            </span>
                          )}
                          <span>·</span>
                          <span>{item.userName || "Anonymous"}</span>
                          <span>·</span>
                          <span>{formatRelativeDate(item.createdAt)}</span>
                          <span>·</span>
                          <span className={item.status === "resolved" ? "text-emerald-600 font-semibold" : "text-amber-600 font-semibold"}>
                            {item.status === "resolved" ? "Resolved" : "Open"}
                          </span>
                        </div>
                        {item.title && (
                          <h4 className="font-display font-semibold text-base text-slate-900 dark:text-white">
                            {item.title}
                          </h4>
                        )}
                        <p className="text-sm text-slate-600 dark:text-slate-300 whitespace-pre-wrap">
                          {item.description || item.comment || "No comment provided."}
                        </p>
                        {item.email && (
                          <p className="text-xs text-slate-400 font-mono">Email: {item.email}</p>
                        )}
                      </div>

                      <div className="flex items-center gap-2 shrink-0">
                        <button
                          type="button"
                          onClick={async () => {
                            const next = item.status === "resolved" ? "open" : "resolved";
                            await updateFeedbackStatus(item.id, next);
                            loadAll();
                          }}
                          className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-semibold cursor-pointer"
                        >
                          <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                          {item.status === "resolved" ? "Reopen" : "Resolve"}
                        </button>
                        <button
                          type="button"
                          onClick={async () => {
                            await deleteFeedbackEntry(item.id);
                            loadAll();
                          }}
                          className="w-8 h-8 rounded-lg flex items-center justify-center text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-500/15 cursor-pointer"
                          aria-label="Delete report"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>

                    {item.screenshotUrl && (
                      <img
                        src={item.screenshotUrl}
                        alt="Attached bug screenshot"
                        className="rounded-xl max-h-60 object-contain border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900"
                      />
                    )}
                  </div>
                ))
              )}
            </div>
          )}

          {tab === "broadcast" && (
            <div className="max-w-xl space-y-4">
              <div className="rounded-2xl bg-white dark:bg-[#131923] border border-slate-200 dark:border-slate-800 p-5 space-y-3">
                <h3 className="font-display font-bold text-base text-slate-900 dark:text-white">
                  Global Announcement Banner
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Shows immediately at the top of Orbit for all connected users.
                </p>
                <textarea
                  rows={3}
                  value={broadcastDraft}
                  onChange={(e) => setBroadcastDraft(e.target.value)}
                  placeholder="Write an announcement for all Orbit users..."
                  className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#1a2230] p-3 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-orange-500/35 resize-none"
                />
                <div className="flex items-center gap-3">
                  <button
                    type="button"
                    onClick={async () => {
                      if (!broadcastDraft.trim()) return;
                      await publishAnnouncement(currentUser, broadcastDraft);
                      onToast("Announcement published live.");
                    }}
                    className="px-4 py-2.5 rounded-xl bg-orange-600 hover:bg-orange-700 text-white text-sm font-semibold cursor-pointer"
                  >
                    Publish Banner
                  </button>
                  {currentAnnouncement && (
                    <button
                      type="button"
                      onClick={async () => {
                        await clearAnnouncement(currentUser);
                        setBroadcastDraft("");
                        onToast("Announcement cleared.");
                      }}
                      className="px-4 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 text-sm font-semibold cursor-pointer"
                    >
                      Clear Active Banner
                    </button>
                  )}
                </div>
              </div>
            </div>
          )}

          {tab === "logs" && (
            <div className="space-y-2">
              {logs.length === 0 ? (
                <div className="rounded-2xl bg-white dark:bg-[#131923] border border-slate-200 dark:border-slate-800 p-10 text-center text-sm text-slate-500">
                  No admin actions recorded yet.
                </div>
              ) : (
                logs.map((entry, idx) => (
                  <div
                    key={entry.id || idx}
                    className="rounded-xl bg-white dark:bg-[#131923] border border-slate-200 dark:border-slate-800 px-4 py-3 flex items-center justify-between gap-3 text-xs"
                  >
                    <div className="min-w-0">
                      <span className="font-mono font-semibold text-orange-600 dark:text-orange-400">
                        {entry.action}
                      </span>
                      <span className="mx-2 text-slate-400">·</span>
                      <span className="font-semibold text-slate-900 dark:text-white">
                        {entry.target}
                      </span>
                      {entry.detail && (
                        <span className="text-slate-500"> — {entry.detail}</span>
                      )}
                      <p className="text-[11px] text-slate-400 mt-0.5">
                        by {entry.adminName} ({entry.admin})
                      </p>
                    </div>
                    <span className="text-slate-400 font-mono shrink-0">
                      {formatRelativeDate(entry.t)}
                    </span>
                  </div>
                ))
              )}
            </div>
          )}

          {tab === "database" && (
            <div className="space-y-4 max-w-4xl">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                {[
                  { title: "Realtime Database", status: health?.rtdbStatus, msg: health?.rtdbMessage },
                  { title: "Cloud Firestore", status: health?.firestoreStatus, msg: health?.firestoreMessage },
                ].map((box) => {
                  const ok = box.status === "ok";
                  return (
                    <div
                      key={box.title}
                      className={`rounded-2xl p-4 border ${
                        ok
                          ? "bg-emerald-50 dark:bg-emerald-500/10 border-emerald-200 dark:border-emerald-500/30"
                          : "bg-rose-50 dark:bg-rose-500/10 border-rose-200 dark:border-rose-500/30"
                      }`}
                    >
                      <div className="flex items-center gap-2 font-display font-bold text-sm text-slate-900 dark:text-white">
                        {ok ? (
                          <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                        ) : (
                          <AlertTriangle className="w-4 h-4 text-rose-600" />
                        )}
                        {box.title}
                      </div>
                      <p className="text-xs text-slate-600 dark:text-slate-300 mt-1.5 leading-relaxed">
                        {box.msg || "Checking..."}
                      </p>
                    </div>
                  );
                })}
              </div>

              <div className="rounded-2xl bg-white dark:bg-[#131923] border border-slate-200 dark:border-slate-800 p-4 space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <h4 className="font-display font-bold text-sm text-slate-900 dark:text-white">
                    Realtime Database Rules (paste into Firebase Console → Realtime Database → Rules)
                  </h4>
                  <button
                    type="button"
                    onClick={() => handleCopy("rtdb", RTDB_RULES_SNIPPET)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-900 dark:bg-orange-600 text-white text-xs font-semibold cursor-pointer shrink-0"
                  >
                    {copiedKey === "rtdb" ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                    {copiedKey === "rtdb" ? "Copied" : "Copy Rules"}
                  </button>
                </div>
                <pre className="rounded-xl bg-slate-950 text-slate-100 p-4 text-xs font-mono overflow-x-auto leading-relaxed">
                  {RTDB_RULES_SNIPPET}
                </pre>
              </div>

              <div className="rounded-2xl bg-white dark:bg-[#131923] border border-slate-200 dark:border-slate-800 p-4 space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <h4 className="font-display font-bold text-sm text-slate-900 dark:text-white">
                    Firestore Rules (paste into Firebase Console → Firestore → Rules)
                  </h4>
                  <button
                    type="button"
                    onClick={() => handleCopy("fs", FIRESTORE_RULES_SNIPPET)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-900 dark:bg-orange-600 text-white text-xs font-semibold cursor-pointer shrink-0"
                  >
                    {copiedKey === "fs" ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                    {copiedKey === "fs" ? "Copied" : "Copy Rules"}
                  </button>
                </div>
                <pre className="rounded-xl bg-slate-950 text-slate-100 p-4 text-xs font-mono overflow-x-auto leading-relaxed">
                  {FIRESTORE_RULES_SNIPPET}
                </pre>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Properly stacked Delete Confirmation Modal (always above Admin Panel!) */}
      {confirmDeletePhone && (
        <div className="fixed inset-0 z-[1650] bg-black/65 flex items-center justify-center p-4">
          <div className="w-full max-w-sm rounded-2xl bg-white dark:bg-[#131923] border border-slate-200 dark:border-slate-700 p-6 shadow-2xl space-y-3 animate-orbit-pop">
            <h3 className="font-display font-bold text-lg text-slate-900 dark:text-white">
              Delete account forever?
            </h3>
            <p className="text-sm text-slate-500 dark:text-slate-400">
              This permanently removes <strong>{confirmDeletePhone.name}</strong> ({confirmDeletePhone.phone}) from Orbit.
            </p>
            <div className="flex gap-3 pt-2">
              <button
                type="button"
                onClick={() => setConfirmDeletePhone(null)}
                className="flex-1 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 text-sm font-semibold cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleDeleteConfirm}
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
