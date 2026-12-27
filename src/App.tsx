import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  MessageSquare,
  PhoneCall,
  Sparkles,
  Image as ImageIcon,
  Star,
  Radio,
  CircleDashed,
  Plus,
  Search,
  MoreVertical,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ArrowLeft,
  Phone,
  Video,
  Smile,
  Mic,
  Send,
  Paperclip,
  Archive,
  Pin,
  Heart,
  MailOpen,
  XCircle,
  ListPlus,
  Eraser,
  Trash2,
  Reply,
  Copy,
  Forward,
  CheckSquare,
  Info,
  X,
  Check,
  CheckCheck,
  ShieldCheck,
  AlertTriangle,
  UserPlus,
  Users,
  Megaphone,
  FileText,
  Download,
} from "lucide-react";
import { Avatar } from "./components/Avatar";
import { SmartPopoverMenu, type PopoverMenuItem } from "./components/SmartPopoverMenu";
import { AuthWizard } from "./components/AuthWizard";
import { CountryPicker } from "./components/CountryPicker";
import { VoiceRecorderBar, VoiceNotePlayer } from "./components/VoiceNote";
import { ActiveCallOverlay, IncomingCallModal } from "./components/CallOverlay";
import { StoriesView } from "./components/StoriesView";
import { ChannelsView } from "./components/ChannelsView";
import { FeedbackModal } from "./components/FeedbackModal";
import { AdminPanel } from "./components/AdminPanel";
import { ProfileView } from "./components/ProfileView";
import { QrModal } from "./components/QrModal";
import {
  ORBIT_LOGO,
  ACCENTS,
  BUBBLE_PALETTES,
  WALLPAPERS,
  MESSAGE_INTENTS,
  QUICK_EMOJIS,
  CHAT_LIST_TAGS,
  RTDB_RULES_SNIPPET,
  FIRESTORE_RULES_SNIPPET,
} from "./lib/constants";
import {
  normalizePhoneDigits,
  uid,
  formatMessageTime,
  formatRelativeDate,
  formatDuration,
  compressImageToDataUrl,
  isSafeMediaUrl,
} from "./lib/crypto";
import { runDatabaseHealthCheck } from "./lib/firebase";
import {
  lookupPublicProfile,
  updateUserProfile,
  deleteAccountForever,
  startPresenceHeartbeat,
  subscribePresence,
  sendDirectMessage,
  deleteRemoteMessage,
  subscribeInbox,
  ackInboxMessage,
  subscribeStories,
  subscribeChannels,
  subscribeAnnouncement,
  fetchAllPublicUsers,
} from "./lib/orbitDb";
import {
  CallRingtone,
  OrbitCallSession,
  subscribeIncomingCalls,
  rejectIncomingCall,
} from "./lib/webrtc";
import type {
  AnnouncementBanner,
  CallLogEntry,
  ChannelInfo,
  ChatFilter,
  ChatLookPrefs,
  ChatMessage,
  ChatThread,
  DbHealthState,
  IncomingCallSignal,
  MessageIntent,
  NavView,
  OrbitUser,
  ReplyPreview,
  SpaceItem,
  StoryItem,
} from "./types/orbit";

const LS_SESSION_KEY = "orbit_session_v2";
const LS_ADMIN_RETURN_KEY = "orbit_admin_return_v2";
const LS_ADMIN_UNLOCKED_KEY = "orbit_admin_unlocked_v2";
const LS_CHATS_PREFIX = "orbit_chats_v2_";
const LS_CALLS_PREFIX = "orbit_calls_v2_";
const LS_SPACES_PREFIX = "orbit_spaces_v2_";
const LS_FOLLOWS_PREFIX = "orbit_follows_v2_";
const LS_LOOK_KEY = "orbit_look_v2";
const LS_SIDEBAR_W_KEY = "orbit_sidebar_w_v2";

const DEFAULT_LOOK: ChatLookPrefs = {
  theme: "light",
  accentId: "orange",
  wallpaperId: "dawn",
  bubbleId: "orbit",
};

function loadJson<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

export default function App() {
  const [user, setUser] = useState<OrbitUser | null>(() => loadJson<OrbitUser | null>(LS_SESSION_KEY, null));
  const [adminReturnUser, setAdminReturnUser] = useState<OrbitUser | null>(() =>
    loadJson<OrbitUser | null>(LS_ADMIN_RETURN_KEY, null)
  );
  const [adminUnlocked, setAdminUnlocked] = useState<boolean>(() =>
    loadJson<boolean>(LS_ADMIN_UNLOCKED_KEY, false)
  );

  const [look, setLook] = useState<ChatLookPrefs>(() => loadJson<ChatLookPrefs>(LS_LOOK_KEY, DEFAULT_LOOK));
  const [navView, setNavView] = useState<NavView>("chats");
  const [chatFilter, setChatFilter] = useState<ChatFilter>("all");
  const [searchQuery, setSearchQuery] = useState("");
  const [callsSearch, setCallsSearch] = useState("");

  const [chats, setChats] = useState<ChatThread[]>([]);
  const [activeChatId, setActiveChatId] = useState<string | null>(null);
  const activeChatIdRef = useRef<string | null>(null);
  useEffect(() => {
    activeChatIdRef.current = activeChatId;
  }, [activeChatId]);
  const [callLog, setCallLog] = useState<CallLogEntry[]>([]);
  const [spaces, setSpaces] = useState<SpaceItem[]>([]);
  const [followedChannelIds, setFollowedChannelIds] = useState<string[]>([]);

  const [presenceMap, setPresenceMap] = useState<Record<string, { online: boolean; lastSeen: number }>>({});
  const [stories, setStories] = useState<StoryItem[]>([]);
  const [channels, setChannels] = useState<ChannelInfo[]>([]);
  const [announcement, setAnnouncement] = useState<AnnouncementBanner | null>(null);
  const [dbHealth, setDbHealth] = useState<DbHealthState | null>(null);

  // Composer state
  const [composerText, setComposerText] = useState("");
  const [intent, setIntent] = useState<MessageIntent>("normal");
  const [replyTo, setReplyTo] = useState<ReplyPreview | null>(null);
  const [recordingVoice, setRecordingVoice] = useState(false);
  const [emojiOpen, setEmojiOpen] = useState(false);

  // Selection mode
  const [selectMode, setSelectMode] = useState(false);
  const [selectedMsgIds, setSelectedMsgIds] = useState<string[]>([]);

  // Overlays & Modals
  const [newChatOpen, setNewChatOpen] = useState(false);
  const [newContactCountry, setNewContactCountry] = useState("Pakistan");
  const [newContactName, setNewContactName] = useState("");
  const [newContactPhone, setNewContactPhone] = useState("");
  const [newContactStatus, setNewContactStatus] = useState("");
  const [newGroupMode, setNewGroupMode] = useState(false);
  const [directoryUsers, setDirectoryUsers] = useState<OrbitUser[]>([]);
  const [selectedGroupPhones, setSelectedGroupPhones] = useState<string[]>([]);

  const [feedbackOpen, setFeedbackOpen] = useState(false);
  const [adminOpen, setAdminOpen] = useState(false);
  const [adminInitialTab, setAdminInitialTab] = useState<"users" | "feedback" | "broadcast" | "logs" | "database">("users");
  const [qrOpen, setQrOpen] = useState(false);
  const [rulesModalOpen, setRulesModalOpen] = useState(false);
  const [forwardMsg, setForwardMsg] = useState<ChatMessage | null>(null);
  const [infoMsg, setInfoMsg] = useState<ChatMessage | null>(null);
  const [listTagChatId, setListTagChatId] = useState<string | null>(null);
  const [lightboxUrl, setLightboxUrl] = useState<string | null>(null);

  // Popover Menus (Portal-based, viewport-clamped, NEVER clipped!)
  const [msgMenu, setMsgMenu] = useState<{ msg: ChatMessage; anchor: HTMLElement } | null>(null);
  const [chatRowMenu, setChatRowMenu] = useState<{ chat: ChatThread; anchor: HTMLElement } | null>(null);
  const [plusMenuAnchor, setPlusMenuAnchor] = useState<HTMLElement | null>(null);
  const [headerMenuAnchor, setHeaderMenuAnchor] = useState<HTMLElement | null>(null);

  // Toast
  const [toast, setToast] = useState<string | null>(null);
  const toastTimerRef = useRef<number | null>(null);
  const showToast = (msg: string) => {
    setToast(msg);
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => setToast(null), 3200);
  };

  // PWA install prompt
  const [installPrompt, setInstallPrompt] = useState<Event | null>(null);

  // Resizable chat sidebar width (PC only)
  const [sidebarW, setSidebarW] = useState<number>(() => loadJson<number>(LS_SIDEBAR_W_KEY, 340));
  const resizingRef = useRef(false);

  // Scroll refs
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const filterStripRef = useRef<HTMLDivElement>(null);
  const imageInputRef = useRef<HTMLInputElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // WebRTC Calling state
  const ringtoneRef = useRef(new CallRingtone());
  const callSessionRef = useRef<OrbitCallSession | null>(null);
  const callTimerRef = useRef<number | null>(null);
  const [incomingCall, setIncomingCall] = useState<IncomingCallSignal | null>(null);
  const [activeCall, setActiveCall] = useState<{
    peerPhone: string;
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
    errorText: string | null;
    startedAt: number;
  } | null>(null);

  /* ---------------- Theme & Look Application ---------------- */
  const resolvedDark = useMemo(() => {
    if (look.theme === "dark") return true;
    if (look.theme === "light") return false;
    return window.matchMedia?.("(prefers-color-scheme: dark)").matches ?? false;
  }, [look.theme]);

  useEffect(() => {
    document.documentElement.classList.toggle("dark", resolvedDark);
    const accent = ACCENTS.find((a) => a.id === look.accentId) || ACCENTS[0];
    const bubble = BUBBLE_PALETTES.find((b) => b.id === look.bubbleId) || BUBBLE_PALETTES[0];
    document.documentElement.style.setProperty("--orbit-accent", accent.hex);
    document.documentElement.style.setProperty("--orbit-accent-hover", accent.hover);
    document.documentElement.style.setProperty("--orbit-accent-soft", accent.soft);
    document.documentElement.style.setProperty("--orbit-bubble-out", bubble.outBg);
    document.documentElement.style.setProperty("--orbit-bubble-out-text", bubble.outText);
    localStorage.setItem(LS_LOOK_KEY, JSON.stringify(look));
  }, [look, resolvedDark]);

  /* ---------------- PWA Prompt & DB Health Check ---------------- */
  useEffect(() => {
    const onPrompt = (e: Event) => {
      e.preventDefault();
      setInstallPrompt(e);
    };
    window.addEventListener("beforeinstallprompt", onPrompt);
    runDatabaseHealthCheck().then(setDbHealth);
    if ("serviceWorker" in navigator) {
      navigator.serviceWorker.register("/sw.js").catch(() => {});
    }
    return () => window.removeEventListener("beforeinstallprompt", onPrompt);
  }, []);

  /* ---------------- Load per-user local state ---------------- */
  useEffect(() => {
    if (!user) {
      setChats([]);
      setCallLog([]);
      setSpaces([]);
      setFollowedChannelIds([]);
      setActiveChatId(null);
      return;
    }
    const p = user.phone;
    const savedChats = loadJson<ChatThread[]>(`${LS_CHATS_PREFIX}${p}`, []);
    setChats(savedChats);
    setCallLog(loadJson<CallLogEntry[]>(`${LS_CALLS_PREFIX}${p}`, []));
    setSpaces(loadJson<SpaceItem[]>(`${LS_SPACES_PREFIX}${p}`, []));
    setFollowedChannelIds(loadJson<string[]>(`${LS_FOLLOWS_PREFIX}${p}`, []));
    if (user.isAdmin) {
      setAdminUnlocked(true);
      localStorage.setItem(LS_ADMIN_UNLOCKED_KEY, "true");
    }
  }, [user?.phone]);

  // Persist per-user state
  useEffect(() => {
    if (user) localStorage.setItem(`${LS_CHATS_PREFIX}${user.phone}`, JSON.stringify(chats));
  }, [chats, user]);

  useEffect(() => {
    if (user) localStorage.setItem(`${LS_CALLS_PREFIX}${user.phone}`, JSON.stringify(callLog));
  }, [callLog, user]);

  useEffect(() => {
    if (user) localStorage.setItem(`${LS_SPACES_PREFIX}${user.phone}`, JSON.stringify(spaces));
  }, [spaces, user]);

  useEffect(() => {
    if (user) localStorage.setItem(`${LS_FOLLOWS_PREFIX}${user.phone}`, JSON.stringify(followedChannelIds));
  }, [followedChannelIds, user]);

  /* ---------------- Real-Time Firebase Subscriptions ---------------- */
  useEffect(() => {
    if (!user) return;
    const unsubs = [
      startPresenceHeartbeat(user.phone),
      subscribePresence(setPresenceMap),
      subscribeStories(setStories),
      subscribeChannels(setChannels),
      subscribeAnnouncement(setAnnouncement),
      subscribeInbox(user.phone, (incoming) => {
        const peerPhone = normalizePhoneDigits(incoming.fromPhone);
        if (!peerPhone) return;
        setChats((prev) => {
          const next = [...prev];
          let idx = next.findIndex((c) => c.type === "private" && c.phone === peerPhone);
          if (idx === -1) {
            next.unshift({
              id: `dm_${peerPhone}`,
              type: "private",
              title: incoming.fromName || peerPhone,
              phone: peerPhone,
              avatarUrl: incoming.fromAvatar || "",
              memberPhones: [user.phone, peerPhone],
              messages: [],
              unreadCount: 0,
              lastUpdated: incoming.createdAt || Date.now(),
            });
            idx = 0;
          }
          const chat = { ...next[idx] };
          if (chat.messages.some((m) => m.id === incoming.id)) {
            return prev;
          }
          if (incoming.fromName) chat.title = incoming.fromName;
          if (incoming.fromAvatar) chat.avatarUrl = incoming.fromAvatar;
          chat.messages = [...chat.messages, { ...incoming, status: "delivered" }];
          chat.lastUpdated = incoming.createdAt || Date.now();
          chat.closed = false;
          if (activeChatIdRef.current !== chat.id) {
            chat.unreadCount = (chat.unreadCount || 0) + 1;
          }
          next[idx] = chat;
          next.sort((a, b) => (b.lastUpdated || 0) - (a.lastUpdated || 0));
          return next;
        });
        ackInboxMessage(user.phone, incoming.id).catch(() => {});
      }),
      subscribeIncomingCalls(user.phone, (sig) => {
        if (callSessionRef.current) return;
        setIncomingCall(sig);
        ringtoneRef.current.start("incoming");
      }),
    ];

    return () => {
      unsubs.forEach((u) => u());
      ringtoneRef.current.stop();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user?.phone]);

  // Periodically refresh contact profile photos & names from Firebase RTDB
  useEffect(() => {
    if (!user) return;
    const refreshContacts = async () => {
      const phones = chats
        .filter((c) => c.type === "private" && c.phone)
        .map((c) => c.phone!)
        .slice(0, 30);
      for (const p of phones) {
        const remote = await lookupPublicProfile(p);
        if (remote) {
          setChats((prev) =>
            prev.map((c) =>
              c.phone === p
                ? {
                    ...c,
                    title: remote.name || c.title,
                    avatarUrl: remote.avatarUrl || c.avatarUrl,
                    country: remote.country || c.country,
                    bio: remote.bio || c.bio,
                  }
                : c
            )
          );
        }
      }
    };
    const timer = window.setInterval(refreshContacts, 45000);
    return () => clearInterval(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user?.phone, chats.length]);

  /* ---------------- Resizable Sidebar Handler ---------------- */
  useEffect(() => {
    const onMove = (e: MouseEvent) => {
      if (!resizingRef.current) return;
      const maxW = Math.min(Math.floor(window.innerWidth * 0.48), 520);
      const next = Math.max(260, Math.min(maxW, e.clientX - 68));
      setSidebarW(next);
    };
    const onUp = () => {
      if (resizingRef.current) {
        resizingRef.current = false;
        localStorage.setItem(LS_SIDEBAR_W_KEY, JSON.stringify(sidebarW));
      }
    };
    window.addEventListener("mousemove", onMove);
    window.addEventListener("mouseup", onUp);
    return () => {
      window.removeEventListener("mousemove", onMove);
      window.removeEventListener("mouseup", onUp);
    };
  }, [sidebarW]);

  const activeChat = useMemo(
    () => chats.find((c) => c.id === activeChatId) || null,
    [chats, activeChatId]
  );

  // Scroll to bottom when new message arrives in active chat
  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [activeChat?.id, activeChat?.messages.length]);

  /* ---------------- Auth & Session Handlers ---------------- */
  const handleAuthenticated = (u: OrbitUser) => {
    setUser(u);
    localStorage.setItem(LS_SESSION_KEY, JSON.stringify(u));
    showToast(`Welcome, ${u.name}!`);
  };

  const handleLogout = () => {
    setUser(null);
    setAdminReturnUser(null);
    localStorage.removeItem(LS_SESSION_KEY);
    localStorage.removeItem(LS_ADMIN_RETURN_KEY);
    setNavView("chats");
  };

  const handleDeleteOwnAccount = async () => {
    if (!user) return;
    try {
      await deleteAccountForever(user.phone);
      showToast("Account deleted permanently.");
      handleLogout();
    } catch {
      showToast("Could not delete account. Check Firebase rules.");
    }
  };

  const handleAdminLoginAs = (target: OrbitUser) => {
    if (!user) return;
    if (!adminReturnUser) {
      setAdminReturnUser(user);
      localStorage.setItem(LS_ADMIN_RETURN_KEY, JSON.stringify(user));
    }
    setUser(target);
    localStorage.setItem(LS_SESSION_KEY, JSON.stringify(target));
    setAdminOpen(false);
    setNavView("chats");
    showToast(`Now viewing as ${target.name}.`);
  };

  const handleReturnToAdmin = () => {
    if (!adminReturnUser) return;
    setUser(adminReturnUser);
    localStorage.setItem(LS_SESSION_KEY, JSON.stringify(adminReturnUser));
    setAdminReturnUser(null);
    localStorage.removeItem(LS_ADMIN_RETURN_KEY);
    showToast("Returned to your Admin account.");
  };

  /* ---------------- Filtered Chats & Derived Views ---------------- */
  const visibleChats = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return chats
      .filter((c) => {
        if (c.closed && !q) return false;
        if (chatFilter === "archived") return Boolean(c.archived);
        if (c.archived && !q) return false;
        if (chatFilter === "private" && c.type !== "private") return false;
        if (chatFilter === "groups" && c.type !== "group") return false;
        if (chatFilter === "favs" && !c.favorite) return false;
        if (chatFilter === "unread" && !(c.unreadCount > 0)) return false;
        if (!q) return true;
        return (
          c.title.toLowerCase().includes(q) ||
          (c.phone || "").includes(q) ||
          c.messages.some((m) => (m.text || "").toLowerCase().includes(q))
        );
      })
      .sort((a, b) => {
        if (Boolean(a.pinned) !== Boolean(b.pinned)) return a.pinned ? -1 : 1;
        return (b.lastUpdated || 0) - (a.lastUpdated || 0);
      });
  }, [chats, chatFilter, searchQuery]);

  const starredMessages = useMemo(
    () =>
      chats.flatMap((c) =>
        c.messages.filter((m) => m.starred && !m.deleted).map((m) => ({ chat: c, msg: m }))
      ),
    [chats]
  );

  const mediaMessages = useMemo(
    () =>
      chats
        .flatMap((c) =>
          c.messages
            .filter((m) => !m.deleted && (m.kind === "image" || m.kind === "file") && isSafeMediaUrl(m.mediaUrl))
            .map((m) => ({ chat: c, msg: m }))
        )
        .sort((a, b) => b.msg.createdAt - a.msg.createdAt),
    [chats]
  );

  const momentMessages = useMemo(
    () =>
      chats
        .flatMap((c) =>
          c.messages
            .filter((m) => !m.deleted && m.intent !== "normal")
            .map((m) => ({ chat: c, msg: m }))
        )
        .sort((a, b) => b.msg.createdAt - a.msg.createdAt),
    [chats]
  );

  const contactPhones = useMemo(
    () => chats.filter((c) => c.type === "private" && c.phone).map((c) => c.phone!),
    [chats]
  );

  /* ---------------- Chat Operations ---------------- */
  const openChat = (chatId: string) => {
    setActiveChatId(chatId);
    setSelectMode(false);
    setSelectedMsgIds([]);
    setReplyTo(null);
    setRecordingVoice(false);
    setChats((prev) =>
      prev.map((c) => (c.id === chatId ? { ...c, unreadCount: 0, closed: false } : c))
    );
  };

  const updateChat = (chatId: string, updater: (c: ChatThread) => ChatThread) => {
    setChats((prev) => prev.map((c) => (c.id === chatId ? updater(c) : c)));
  };

  const sendMessage = async (payload: Partial<ChatMessage>) => {
    if (!user || !activeChat) return;
    const msg: ChatMessage = {
      id: uid("m"),
      chatId: activeChat.id,
      fromPhone: user.phone,
      fromName: user.name,
      fromAvatar: user.avatarUrl || "",
      toPhone: activeChat.phone,
      kind: payload.kind || "text",
      intent: payload.intent || intent,
      text: payload.text || "",
      mediaUrl: payload.mediaUrl || payload.audioUrl || "",
      audioUrl: payload.audioUrl || (payload.kind === "voice" ? payload.mediaUrl : "") || "",
      fileName: payload.fileName,
      fileSize: payload.fileSize,
      durationSec: payload.durationSec,
      callMode: payload.callMode,
      callStatus: payload.callStatus,
      replyTo: payload.replyTo !== undefined ? payload.replyTo : replyTo,
      forwarded: payload.forwarded,
      status: activeChat.type === "private" ? "sending" : "sent",
      createdAt: Date.now(),
    };

    updateChat(activeChat.id, (c) => ({
      ...c,
      messages: [...c.messages, msg],
      lastUpdated: msg.createdAt,
    }));
    setComposerText("");
    setReplyTo(null);
    setIntent("normal");
    setEmojiOpen(false);

    if (activeChat.type === "private" && activeChat.phone) {
      const res = await sendDirectMessage(user, activeChat.phone, msg);
      updateChat(activeChat.id, (c) => ({
        ...c,
        messages: c.messages.map((m) =>
          m.id === msg.id ? { ...m, status: res.ok ? "sent" : "failed" } : m
        ),
      }));
      if (!res.ok) {
        showToast(res.error || "Message could not sync. Check Firebase rules.");
      }
    }
  };

  const handleComposerSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!composerText.trim()) return;
    sendMessage({ kind: "text", text: composerText.trim() });
  };

  const handleAttachImage = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const url = await compressImageToDataUrl(file, 800, 0.78);
      await sendMessage({ kind: "image", text: file.name, mediaUrl: url, fileName: file.name });
    } catch {
      showToast("Could not process image.");
    }
    e.target.value = "";
  };

  const handleAttachFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 600_000) {
      showToast("Files sent directly must be under 600 KB.");
      e.target.value = "";
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      sendMessage({
        kind: "file",
        text: file.name,
        fileName: file.name,
        fileSize: file.size,
        mediaUrl: String(reader.result),
      });
    };
    reader.readAsDataURL(file);
    e.target.value = "";
  };

  const toggleReaction = (chatId: string, msgId: string, emoji: string) => {
    if (!user) return;
    updateChat(chatId, (c) => ({
      ...c,
      messages: c.messages.map((m) => {
        if (m.id !== msgId) return m;
        const reactions = { ...(m.reactions || {}) };
        const arr = [...(reactions[emoji] || [])];
        const i = arr.indexOf(user.phone);
        if (i >= 0) arr.splice(i, 1);
        else arr.push(user.phone);
        if (arr.length) reactions[emoji] = arr;
        else delete reactions[emoji];
        return { ...m, reactions };
      }),
    }));
  };

  const handleDeleteMessage = (chat: ChatThread, msg: ChatMessage, forEveryone: boolean) => {
    if (forEveryone && chat.type === "private" && chat.phone && user) {
      deleteRemoteMessage(user.phone, chat.phone, msg.id).catch(() => {});
    }
    updateChat(chat.id, (c) => ({
      ...c,
      messages: c.messages.map((m) =>
        m.id === msg.id
          ? { ...m, deleted: true, text: "This message was deleted", mediaUrl: "", audioUrl: "" }
          : m
      ),
    }));
  };

  const handleDeleteSelectedMessages = () => {
    if (!activeChat || selectedMsgIds.length === 0) return;
    const idSet = new Set(selectedMsgIds);
    updateChat(activeChat.id, (c) => ({
      ...c,
      messages: c.messages.filter((m) => !idSet.has(m.id)),
    }));
    setSelectMode(false);
    setSelectedMsgIds([]);
    showToast(`Deleted ${idSet.size} message(s).`);
  };

  /* ---------------- New Contact & Group Creation ---------------- */
  const openNewChatModal = async () => {
    setNewChatOpen(true);
    setNewGroupMode(false);
    setNewContactName("");
    setNewContactPhone("");
    setNewContactStatus("");
    setSelectedGroupPhones([]);
    const all = await fetchAllPublicUsers();
    setDirectoryUsers(all.filter((u) => u.phone !== user?.phone));
  };

  const handleAddContact = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return;
    const digits = normalizePhoneDigits(newContactPhone);
    if (digits.length !== 11) {
      setNewContactStatus("Enter an 11-digit Orbit number (e.g. 03001234567).");
      return;
    }
    if (digits === user.phone) {
      setNewContactStatus("You cannot add your own number.");
      return;
    }
    setNewContactStatus("Checking Orbit directory...");
    const remote = await lookupPublicProfile(digits);
    const title = remote?.name || newContactName.trim() || digits;
    const existing = chats.find((c) => c.type === "private" && c.phone === digits);
    if (existing) {
      openChat(existing.id);
      setNewChatOpen(false);
      setNavView("chats");
      return;
    }
    const newThread: ChatThread = {
      id: `dm_${digits}`,
      type: "private",
      title,
      phone: digits,
      avatarUrl: remote?.avatarUrl || "",
      country: remote?.country || newContactCountry,
      bio: remote?.bio || "",
      memberPhones: [user.phone, digits],
      messages: [],
      unreadCount: 0,
      lastUpdated: Date.now(),
    };
    setChats((prev) => [newThread, ...prev]);
    setActiveChatId(newThread.id);
    setNavView("chats");
    setNewChatOpen(false);
    showToast(remote ? `Added ${title} (verified on Orbit).` : `Added ${title}.`);
  };

  const handleCreateGroup = (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !newContactName.trim()) return;
    const g: ChatThread = {
      id: uid("grp"),
      type: "group",
      title: newContactName.trim(),
      memberPhones: [user.phone, ...selectedGroupPhones],
      messages: [
        {
          id: uid("sys"),
          fromPhone: "system",
          fromName: "Orbit",
          kind: "system",
          intent: "normal",
          text: `${user.name} created group "${newContactName.trim()}"`,
          createdAt: Date.now(),
        },
      ],
      unreadCount: 0,
      lastUpdated: Date.now(),
    };
    setChats((prev) => [g, ...prev]);
    setActiveChatId(g.id);
    setNavView("chats");
    setNewChatOpen(false);
  };

  /* ---------------- Real WebRTC Voice / Video Call Engine ---------------- */
  const stopCallTimer = () => {
    if (callTimerRef.current !== null) {
      clearInterval(callTimerRef.current);
      callTimerRef.current = null;
    }
  };

  const startOutgoingCall = async (
    peerPhone: string,
    peerName: string,
    peerAvatar: string | undefined,
    mode: "voice" | "video"
  ) => {
    if (!user) return;
    if (callSessionRef.current) {
      showToast("You are already in a call.");
      return;
    }
    const startedAt = Date.now();
    const session = new OrbitCallSession({
      mode,
      role: "caller",
      me: user,
      peerPhone,
      callbacks: {
        onStatus: (st) =>
          setActiveCall((prev) => (prev ? { ...prev, statusText: st } : prev)),
        onRemoteStream: (rs) =>
          setActiveCall((prev) => (prev ? { ...prev, remoteStream: new MediaStream(rs.getTracks()) } : prev)),
        onConnected: () => {
          ringtoneRef.current.stop();
          setActiveCall((prev) => (prev ? { ...prev, statusText: "Connected" } : prev));
        },
        onEnded: (reason) => {
          showToast(reason);
          finishCall("out", peerPhone, peerName, peerAvatar, mode, startedAt, "done");
        },
        onError: (msg) => {
          ringtoneRef.current.stop();
          setActiveCall((prev) => (prev ? { ...prev, errorText: msg, statusText: "Connection failed" } : prev));
        },
      },
    });
    callSessionRef.current = session;
    setActiveCall({
      peerPhone,
      peerName,
      peerAvatar,
      mode,
      statusText: "Requesting device access...",
      elapsedSec: 0,
      muted: false,
      camOn: mode === "video",
      screenSharing: false,
      localStream: null,
      remoteStream: null,
      screenStream: null,
      errorText: null,
      startedAt,
    });

    stopCallTimer();
    callTimerRef.current = window.setInterval(() => {
      setActiveCall((prev) =>
        prev ? { ...prev, elapsedSec: Math.floor((Date.now() - prev.startedAt) / 1000) } : null
      );
    }, 1000);

    try {
      const localStream = await session.startOutgoing();
      ringtoneRef.current.start("outgoing");
      setActiveCall((prev) => (prev ? { ...prev, localStream, statusText: "Calling..." } : prev));
    } catch (err) {
      ringtoneRef.current.stop();
      setActiveCall((prev) =>
        prev ? { ...prev, errorText: (err as Error).message, statusText: "Could not start call" } : prev
      );
    }
  };

  const acceptIncomingCall = async () => {
    if (!user || !incomingCall) return;
    ringtoneRef.current.stop();
    const sig = incomingCall;
    setIncomingCall(null);
    const startedAt = Date.now();

    const session = new OrbitCallSession({
      callId: sig.callId,
      mode: sig.mode,
      role: "callee",
      me: user,
      peerPhone: sig.fromPhone,
      callbacks: {
        onStatus: (st) => setActiveCall((prev) => (prev ? { ...prev, statusText: st } : prev)),
        onRemoteStream: (rs) =>
          setActiveCall((prev) => (prev ? { ...prev, remoteStream: new MediaStream(rs.getTracks()) } : prev)),
        onConnected: () => setActiveCall((prev) => (prev ? { ...prev, statusText: "Connected" } : prev)),
        onEnded: (reason) => {
          showToast(reason);
          finishCall("in", sig.fromPhone, sig.fromName, sig.fromAvatar, sig.mode, startedAt, "done");
        },
        onError: (msg) =>
          setActiveCall((prev) => (prev ? { ...prev, errorText: msg, statusText: "Failed" } : prev)),
      },
    });
    callSessionRef.current = session;
    setActiveCall({
      peerPhone: sig.fromPhone,
      peerName: sig.fromName,
      peerAvatar: sig.fromAvatar,
      mode: sig.mode,
      statusText: "Joining call...",
      elapsedSec: 0,
      muted: false,
      camOn: sig.mode === "video",
      screenSharing: false,
      localStream: null,
      remoteStream: null,
      screenStream: null,
      errorText: null,
      startedAt,
    });

    stopCallTimer();
    callTimerRef.current = window.setInterval(() => {
      setActiveCall((prev) =>
        prev ? { ...prev, elapsedSec: Math.floor((Date.now() - prev.startedAt) / 1000) } : null
      );
    }, 1000);

    try {
      const localStream = await session.acceptIncoming();
      setActiveCall((prev) => (prev ? { ...prev, localStream, statusText: "Connecting..." } : prev));
    } catch (err) {
      setActiveCall((prev) =>
        prev ? { ...prev, errorText: (err as Error).message, statusText: "Permission required" } : prev
      );
    }
  };

  const declineIncomingCall = async () => {
    if (!user || !incomingCall) return;
    ringtoneRef.current.stop();
    const sig = incomingCall;
    setIncomingCall(null);
    await rejectIncomingCall(user.phone, sig.callId);
    setCallLog((prev) => [
      {
        id: uid("cl"),
        peerPhone: sig.fromPhone,
        peerName: sig.fromName,
        peerAvatar: sig.fromAvatar,
        mode: sig.mode,
        direction: "in",
        status: "rejected",
        durationSec: 0,
        createdAt: Date.now(),
      },
      ...prev.slice(0, 199),
    ]);
  };

  const finishCall = (
    direction: "in" | "out",
    peerPhone: string,
    peerName: string,
    peerAvatar: string | undefined,
    mode: "voice" | "video",
    startedAt: number,
    status: "done" | "missed" | "rejected" | "noanswer"
  ) => {
    ringtoneRef.current.stop();
    stopCallTimer();
    const sess = callSessionRef.current;
    callSessionRef.current = null;
    if (sess) sess.end("ended").catch(() => {});
    const dur = Math.max(0, Math.round((Date.now() - startedAt) / 1000));
    setActiveCall(null);

    setCallLog((prev) => [
      {
        id: uid("cl"),
        peerPhone,
        peerName,
        peerAvatar,
        mode,
        direction,
        status: dur <= 2 && direction === "out" ? "noanswer" : status,
        durationSec: dur,
        createdAt: Date.now(),
      },
      ...prev.slice(0, 199),
    ]);

    const dm = chats.find((c) => c.type === "private" && c.phone === peerPhone);
    if (dm && user) {
      const msg: ChatMessage = {
        id: uid("mcall"),
        fromPhone: user.phone,
        fromName: user.name,
        toPhone: peerPhone,
        kind: "call",
        intent: "normal",
        callMode: mode,
        callStatus: dur <= 2 ? "noanswer" : "done",
        durationSec: dur,
        text: `${mode === "video" ? "Video call" : "Voice call"} · ${formatDuration(dur)}`,
        createdAt: Date.now(),
      };
      updateChat(dm.id, (c) => ({ ...c, messages: [...c.messages, msg], lastUpdated: msg.createdAt }));
      sendDirectMessage(user, peerPhone, msg).catch(() => {});
    }
  };

  /* ---------------- Auth Gate ---------------- */
  const dbLocked =
    dbHealth?.rtdbStatus === "permission_denied" || dbHealth?.firestoreStatus === "permission_denied";

  if (!user) {
    return (
      <>
        <AuthWizard
          onAuthenticated={handleAuthenticated}
          dbLocked={dbLocked}
          onShowRules={() => setRulesModalOpen(true)}
        />
        {rulesModalOpen && (
          <RulesGuideModal health={dbHealth} onClose={() => setRulesModalOpen(false)} />
        )}
      </>
    );
  }

  /* ---------------- Navigation Items (Stories RIGHT below Channels!) ---------------- */
  const totalUnread = chats.reduce((s, c) => s + (c.archived ? 0 : c.unreadCount || 0), 0);

  const railNav: { id: NavView; label: string; icon: React.FC<{ className?: string }>; badge?: number }[] = [
    { id: "chats", label: "Chats", icon: MessageSquare, badge: totalUnread },
    { id: "calls", label: "Calls", icon: PhoneCall },
    { id: "moments", label: "Moments", icon: Sparkles },
    { id: "media", label: "Media", icon: ImageIcon },
    { id: "starred", label: "Starred", icon: Star },
    { id: "channels", label: "Channels", icon: Radio },
    { id: "stories", label: "Stories", icon: CircleDashed }, // RIGHT BELOW CHANNELS!
  ];

  const mobileNav: { id: NavView; label: string; icon: React.FC<{ className?: string }>; badge?: number }[] = [
    { id: "chats", label: "Chats", icon: MessageSquare, badge: totalUnread },
    { id: "calls", label: "Calls", icon: PhoneCall },
    { id: "stories", label: "Stories", icon: CircleDashed },
    { id: "channels", label: "Channels", icon: Radio },
    { id: "moments", label: "Moments", icon: Sparkles },
    { id: "profile", label: "Profile", icon: Users },
  ];

  const activeWallpaper = WALLPAPERS.find((w) => w.id === look.wallpaperId) || WALLPAPERS[0];
  const wallpaperStyle = resolvedDark ? activeWallpaper.dark : activeWallpaper.light;

  /* ---------------- Build Popover Menu Items ---------------- */
  const buildChatRowMenuItems = (chat: ChatThread): PopoverMenuItem[] => [
    {
      id: "archive",
      label: chat.archived ? "Unarchive chat" : "Archive chat",
      icon: <Archive className="w-4 h-4" />,
      onClick: () => {
        updateChat(chat.id, (c) => ({ ...c, archived: !c.archived }));
        showToast(chat.archived ? "Chat moved back to Chats." : "Chat archived.");
      },
    },
    {
      id: "pin",
      label: chat.pinned ? "Unpin chat" : "Pin chat",
      icon: <Pin className="w-4 h-4" />,
      onClick: () => updateChat(chat.id, (c) => ({ ...c, pinned: !c.pinned })),
    },
    {
      id: "unread",
      label: chat.unreadCount > 0 ? "Mark as read" : "Mark as unread",
      icon: <MailOpen className="w-4 h-4" />,
      onClick: () =>
        updateChat(chat.id, (c) => ({ ...c, unreadCount: c.unreadCount > 0 ? 0 : 1 })),
    },
    {
      id: "fav",
      label: chat.favorite ? "Remove from favourites" : "Add to favourites",
      icon: <Heart className="w-4 h-4" />,
      onClick: () => updateChat(chat.id, (c) => ({ ...c, favorite: !c.favorite })),
    },
    {
      id: "close",
      label: "Close chat",
      icon: <XCircle className="w-4 h-4" />,
      onClick: () => {
        updateChat(chat.id, (c) => ({ ...c, closed: true }));
        if (activeChatId === chat.id) setActiveChatId(null);
      },
    },
    {
      id: "list",
      label: chat.listTag ? `List: ${chat.listTag}` : "Add to list",
      icon: <ListPlus className="w-4 h-4" />,
      onClick: () => setListTagChatId(chat.id),
    },
    {
      id: "clear",
      label: "Clear chat",
      icon: <Eraser className="w-4 h-4" />,
      dividerBefore: true,
      onClick: () => {
        updateChat(chat.id, (c) => ({ ...c, messages: [] }));
        showToast("Chat history cleared.");
      },
    },
    {
      id: "delete",
      label: "Delete chat",
      icon: <Trash2 className="w-4 h-4" />,
      danger: true,
      onClick: () => {
        setChats((prev) => prev.filter((c) => c.id !== chat.id));
        if (activeChatId === chat.id) setActiveChatId(null);
        showToast("Chat deleted.");
      },
    },
  ];

  const buildMsgMenuItems = (msg: ChatMessage, chat: ChatThread): PopoverMenuItem[] => [
    {
      id: "info",
      label: "Message info",
      icon: <Info className="w-4 h-4" />,
      onClick: () => setInfoMsg(msg),
    },
    {
      id: "reply",
      label: "Reply",
      icon: <Reply className="w-4 h-4" />,
      onClick: () =>
        setReplyTo({
          id: msg.id,
          senderName: msg.fromPhone === user.phone ? "You" : msg.fromName,
          text: msg.kind === "voice" ? "Voice message" : msg.text || "Media",
          kind: msg.kind,
        }),
    },
    ...(msg.text
      ? [
          {
            id: "copy",
            label: "Copy",
            icon: <Copy className="w-4 h-4" />,
            onClick: () => {
              navigator.clipboard?.writeText(msg.text).catch(() => {});
              showToast("Message copied.");
            },
          },
        ]
      : []),
    {
      id: "forward",
      label: "Forward",
      icon: <Forward className="w-4 h-4" />,
      onClick: () => setForwardMsg(msg),
    },
    {
      id: "star",
      label: msg.starred ? "Unstar" : "Star message",
      icon: <Star className="w-4 h-4" />,
      onClick: () =>
        updateChat(chat.id, (c) => ({
          ...c,
          messages: c.messages.map((m) => (m.id === msg.id ? { ...m, starred: !m.starred } : m)),
        })),
    },
    {
      id: "select",
      label: "Select",
      icon: <CheckSquare className="w-4 h-4" />,
      onClick: () => {
        setSelectMode(true);
        setSelectedMsgIds([msg.id]);
      },
    },
    {
      id: "delete-me",
      label: "Delete for me",
      icon: <Trash2 className="w-4 h-4" />,
      danger: true,
      dividerBefore: true,
      onClick: () => handleDeleteMessage(chat, msg, false),
    },
    ...(msg.fromPhone === user.phone && !msg.deleted
      ? [
          {
            id: "delete-all",
            label: "Delete for everyone",
            icon: <Trash2 className="w-4 h-4" />,
            danger: true,
            onClick: () => handleDeleteMessage(chat, msg, true),
          },
        ]
      : []),
  ];

  const showMobileChat = navView === "chats" && Boolean(activeChat);

  return (
    <div className="h-[100dvh] w-full flex flex-col bg-[#f6f7f9] dark:bg-[#0c1016] text-slate-900 dark:text-slate-100 overflow-hidden">
      {/* Silent Admin Impersonation Bar */}
      {adminReturnUser && (
        <div className="bg-slate-950 text-white px-4 py-2 flex items-center justify-between gap-3 text-xs shrink-0">
          <span className="truncate">
            Viewing as <strong>{user.name}</strong> ({user.phone})
          </span>
          <button
            type="button"
            onClick={handleReturnToAdmin}
            className="px-3 py-1 rounded-lg bg-orange-600 hover:bg-orange-700 font-semibold cursor-pointer shrink-0"
          >
            Back to Admin
          </button>
        </div>
      )}

      {/* Global Announcement Banner */}
      {announcement && (
        <div className="bg-orange-600 text-white px-4 py-2 flex items-center gap-2.5 text-xs sm:text-sm shrink-0">
          <Megaphone className="w-4 h-4 shrink-0" />
          <span className="flex-1 truncate font-medium">{announcement.text}</span>
          <span className="hidden sm:inline text-white/75 text-xs shrink-0">
            {announcement.byName}
          </span>
        </div>
      )}

      {/* Locked Firebase Rules Diagnostic Strip */}
      {dbLocked && (
        <div className="bg-amber-50 dark:bg-amber-500/15 border-b border-amber-200 dark:border-amber-500/30 px-4 py-2 flex items-center justify-between gap-3 text-xs text-amber-900 dark:text-amber-200 shrink-0">
          <span className="flex items-center gap-2 truncate">
            <AlertTriangle className="w-4 h-4 shrink-0 text-amber-600" />
            Firebase rules locked on orbit-68435 — messages, voice notes, calls &amp; stories need updated rules.
          </span>
          <button
            type="button"
            onClick={() => setRulesModalOpen(true)}
            className="px-3 py-1 rounded-lg bg-amber-600 hover:bg-amber-700 text-white font-semibold cursor-pointer shrink-0 whitespace-nowrap"
          >
            Fix Rules
          </button>
        </div>
      )}

      {/* Main Responsive Workspace */}
      <div className="flex-1 flex min-h-0 overflow-hidden">
        {/* Desktop Left Navigation Rail (Stories RIGHT BELOW Channels!) */}
        <aside className="hidden md:flex w-[68px] flex-col items-center justify-between py-3 bg-[#f1f3f6] dark:bg-[#10151e] border-r border-slate-200 dark:border-slate-800 shrink-0">
          <div className="flex flex-col items-center gap-1.5 w-full px-2">
            <button
              type="button"
              onClick={() => setNavView("chats")}
              className="mb-2 rounded-xl overflow-hidden cursor-pointer"
              title="Orbit"
            >
              <img src={ORBIT_LOGO} alt="Orbit" className="w-9 h-9 object-cover" />
            </button>

            {railNav.map((item) => {
              const Icon = item.icon;
              const active = navView === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  title={item.label}
                  aria-label={item.label}
                  onClick={() => setNavView(item.id)}
                  className={`relative w-11 h-11 rounded-xl flex items-center justify-center transition-colors cursor-pointer ${
                    active
                      ? "bg-orange-600/15 text-orange-600 dark:text-orange-400"
                      : "text-slate-500 dark:text-slate-400 hover:bg-slate-200/70 dark:hover:bg-slate-800 hover:text-slate-900 dark:hover:text-white"
                  }`}
                >
                  <Icon className="w-5 h-5" />
                  {item.badge ? (
                    <span className="absolute -top-0.5 -right-0.5 min-w-[18px] h-[18px] px-1 rounded-full bg-orange-600 text-white text-[10px] font-bold flex items-center justify-center">
                      {item.badge > 99 ? "99+" : item.badge}
                    </span>
                  ) : null}
                </button>
              );
            })}
          </div>

          <div className="flex flex-col items-center gap-2">
            {adminUnlocked && (
              <button
                type="button"
                title="Admin Panel"
                aria-label="Admin Panel"
                onClick={() => {
                  setAdminInitialTab("users");
                  setAdminOpen(true);
                }}
                className="w-10 h-10 rounded-xl flex items-center justify-center text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-800 cursor-pointer"
              >
                <ShieldCheck className="w-5 h-5" />
              </button>
            )}
            <button
              type="button"
              title="Profile & Settings"
              aria-label="Profile"
              onClick={() => setNavView("profile")}
              className={`rounded-full p-0.5 cursor-pointer transition-all ${
                navView === "profile" ? "ring-2 ring-orange-600" : ""
              }`}
            >
              <Avatar name={user.name} src={user.avatarUrl} size="sm" />
            </button>
          </div>
        </aside>

        {/* CHATS VIEW */}
        {navView === "chats" && (
          <div className="flex-1 flex min-w-0 min-h-0 overflow-hidden">
            {/* Chat List Pane */}
            <div
              className={`${
                showMobileChat ? "hidden md:flex" : "flex"
              } w-full md:w-auto flex-col bg-white dark:bg-[#131923] border-r border-slate-200 dark:border-slate-800 shrink-0 min-h-0`}
              style={
                typeof window !== "undefined" && window.innerWidth >= 768
                  ? { width: sidebarW }
                  : undefined
              }
            >
              {/* Top List Header */}
              <div className="px-4 pt-4 pb-3 space-y-3 border-b border-slate-100 dark:border-slate-800/80">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2.5">
                    <img src={ORBIT_LOGO} alt="Orbit" className="w-7 h-7 rounded-lg md:hidden" />
                    <h1 className="font-display font-bold text-xl text-slate-900 dark:text-white tracking-tight">
                      Orbit
                    </h1>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={openNewChatModal}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-orange-600 hover:bg-orange-700 text-white text-xs font-semibold cursor-pointer min-h-[38px]"
                    >
                      <Plus className="w-4 h-4" />
                      New
                    </button>
                  </div>
                </div>

                {/* Search */}
                <div className="relative">
                  <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Search chats or messages..."
                    className="w-full pl-9 pr-3 py-2 rounded-xl bg-slate-100 dark:bg-[#1a2230] text-sm text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-orange-500/35"
                  />
                </div>

                {/* Clean Scrollable Filter Tabs (zero ugly native scrollbar!) */}
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    aria-label="Scroll filters left"
                    onClick={() => filterStripRef.current?.scrollBy({ left: -120, behavior: "smooth" })}
                    className="hidden md:flex w-6 h-7 items-center justify-center rounded text-slate-400 hover:text-slate-700 dark:hover:text-white cursor-pointer shrink-0"
                  >
                    <ChevronLeft className="w-3.5 h-3.5" />
                  </button>
                  <div
                    ref={filterStripRef}
                    className="flex items-center gap-1.5 overflow-x-auto no-scrollbar flex-1"
                  >
                    {([
                      ["all", "All"],
                      ["private", "Private"],
                      ["groups", "Groups"],
                      ["favs", "Favs"],
                      ["unread", "Unread"],
                      ["archived", "Archived"],
                    ] as [ChatFilter, string][]).map(([id, label]) => (
                      <button
                        key={id}
                        type="button"
                        onClick={() => setChatFilter(id)}
                        className={`px-3 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                          chatFilter === id
                            ? "bg-orange-600/15 text-orange-700 dark:text-orange-300"
                            : "text-slate-500 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
                        }`}
                      >
                        {label}
                      </button>
                    ))}
                  </div>
                  <button
                    type="button"
                    aria-label="Scroll filters right"
                    onClick={() => filterStripRef.current?.scrollBy({ left: 120, behavior: "smooth" })}
                    className="hidden md:flex w-6 h-7 items-center justify-center rounded text-slate-400 hover:text-slate-700 dark:hover:text-white cursor-pointer shrink-0"
                  >
                    <ChevronRight className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>

              {/* Chat Rows with Bordered Cards & WhatsApp-style Chevron Menu */}
              <div className="flex-1 overflow-y-auto orbit-scroll p-2.5 space-y-2 pb-20 md:pb-3">
                {visibleChats.length === 0 ? (
                  <div className="py-12 px-4 text-center space-y-3">
                    <p className="font-display font-semibold text-sm text-slate-700 dark:text-slate-300">
                      {chatFilter === "archived"
                        ? "No archived chats"
                        : searchQuery
                        ? "No chats match your search"
                        : "No conversations yet"}
                    </p>
                    <button
                      type="button"
                      onClick={openNewChatModal}
                      className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-orange-600 hover:bg-orange-700 text-white text-xs font-semibold cursor-pointer"
                    >
                      <UserPlus className="w-3.5 h-3.5" />
                      Start a chat
                    </button>
                  </div>
                ) : (
                  visibleChats.map((chat) => {
                    const lastMsg = chat.messages[chat.messages.length - 1];
                    const isSelected = activeChatId === chat.id;
                    const isOnline = Boolean(chat.phone && presenceMap[chat.phone]?.online);
                    return (
                      <div
                        key={chat.id}
                        className={`group relative flex items-center gap-3 p-3 rounded-2xl border transition-colors ${
                          isSelected
                            ? "bg-orange-50/90 dark:bg-orange-500/12 border-orange-300 dark:border-orange-500/40"
                            : "bg-white dark:bg-[#161e2b] border-slate-200/80 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700"
                        }`}
                      >
                        <button
                          type="button"
                          onClick={() => openChat(chat.id)}
                          className="flex items-center gap-3 flex-1 min-w-0 text-left cursor-pointer"
                        >
                          <Avatar name={chat.title} src={chat.avatarUrl} size="md" online={isOnline} />
                          <div className="flex-1 min-w-0">
                            <div className="flex items-center justify-between gap-2">
                              <span className="font-display font-semibold text-sm text-slate-900 dark:text-white truncate">
                                {chat.pinned && <Pin className="w-3 h-3 inline mr-1 text-orange-600" />}
                                {chat.title}
                              </span>
                              <span className="text-[11px] text-slate-400 font-mono shrink-0">
                                {lastMsg ? formatMessageTime(lastMsg.createdAt) : ""}
                              </span>
                            </div>
                            <div className="flex items-center justify-between gap-2 mt-0.5">
                              <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                                {lastMsg
                                  ? lastMsg.deleted
                                    ? "Message deleted"
                                    : lastMsg.kind === "voice"
                                    ? `Voice message (${formatDuration(lastMsg.durationSec || 0)})`
                                    : lastMsg.kind === "image"
                                    ? "Photo"
                                    : lastMsg.text
                                  : chat.phone || "No messages yet"}
                              </p>
                              <div className="flex items-center gap-1.5 shrink-0">
                                {chat.favorite && (
                                  <Heart className="w-3 h-3 fill-rose-500 text-rose-500" />
                                )}
                                {chat.unreadCount > 0 && (
                                  <span className="min-w-[20px] h-5 px-1.5 rounded-full bg-orange-600 text-white text-[10px] font-bold flex items-center justify-center">
                                    {chat.unreadCount}
                                  </span>
                                )}
                              </div>
                            </div>
                          </div>
                        </button>

                        {/* Contact Row Chevron Dropdown Button (WhatsApp-style v arrow!) */}
                        <button
                          type="button"
                          aria-label={`Chat options for ${chat.title}`}
                          onClick={(e) => {
                            e.stopPropagation();
                            setChatRowMenu({ chat, anchor: e.currentTarget });
                          }}
                          className="w-7 h-7 rounded-lg flex items-center justify-center text-slate-400 hover:text-slate-700 dark:hover:text-white hover:bg-slate-200/70 dark:hover:bg-slate-700/60 cursor-pointer shrink-0 transition-opacity"
                        >
                          <ChevronDown className="w-4 h-4" />
                        </button>
                      </div>
                    );
                  })
                )}
              </div>
            </div>

            {/* PC Resize Handle */}
            <div
              onMouseDown={() => {
                resizingRef.current = true;
              }}
              className="hidden md:block w-1 cursor-col-resize hover:bg-orange-500/40 transition-colors shrink-0"
              title="Drag to resize chat list"
            />

            {/* Active Conversation Pane */}
            <div
              className={`${
                showMobileChat ? "flex" : "hidden md:flex"
              } flex-1 flex-col min-w-0 min-h-0 relative`}
              style={{ background: wallpaperStyle }}
            >
              {!activeChat ? (
                <div className="flex-1 flex flex-col items-center justify-center p-8 text-center space-y-4">
                  <img src={ORBIT_LOGO} alt="Orbit" className="w-16 h-16 rounded-2xl shadow-md" />
                  <div className="space-y-1 max-w-sm">
                    <h2 className="font-display font-bold text-2xl text-slate-900 dark:text-white">
                      Select a conversation
                    </h2>
                    <p className="text-sm text-slate-500 dark:text-slate-400">
                      Send real messages, voice notes, photos, or start a live WebRTC voice or video call.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={openNewChatModal}
                    className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-orange-600 hover:bg-orange-700 text-white text-sm font-semibold cursor-pointer min-h-[44px]"
                  >
                    <Plus className="w-4 h-4" />
                    New Chat
                  </button>
                </div>
              ) : (
                <>
                  {/* Chat Top Bar */}
                  <div className="flex items-center justify-between gap-3 px-3 sm:px-5 py-3 bg-white/95 dark:bg-[#131923]/95 backdrop-blur-md border-b border-slate-200 dark:border-slate-800 shrink-0">
                    <div className="flex items-center gap-3 min-w-0">
                      <button
                        type="button"
                        onClick={() => setActiveChatId(null)}
                        aria-label="Back to chats"
                        className="md:hidden w-10 h-10 rounded-xl flex items-center justify-center hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer shrink-0"
                      >
                        <ArrowLeft className="w-5 h-5" />
                      </button>
                      <Avatar
                        name={activeChat.title}
                        src={activeChat.avatarUrl}
                        size="md"
                        online={Boolean(activeChat.phone && presenceMap[activeChat.phone]?.online)}
                      />
                      <div className="min-w-0">
                        <h2 className="font-display font-bold text-base text-slate-900 dark:text-white truncate">
                          {activeChat.title}
                        </h2>
                        <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                          {activeChat.type === "private"
                            ? `${
                                activeChat.phone && presenceMap[activeChat.phone]?.online
                                  ? "Online"
                                  : "Offline"
                              }${activeChat.phone ? ` · ${activeChat.phone}` : ""}`
                            : `${activeChat.memberPhones.length} members`}
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0">
                      {activeChat.type === "private" && activeChat.phone && (
                        <>
                          <button
                            type="button"
                            aria-label="Start voice call"
                            onClick={() =>
                              startOutgoingCall(
                                activeChat.phone!,
                                activeChat.title,
                                activeChat.avatarUrl,
                                "voice"
                              )
                            }
                            className="w-10 h-10 rounded-xl border border-slate-200 dark:border-slate-700 hover:bg-teal-50 dark:hover:bg-teal-500/15 hover:text-teal-700 dark:hover:text-teal-300 flex items-center justify-center cursor-pointer"
                          >
                            <Phone className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            aria-label="Start video call"
                            onClick={() =>
                              startOutgoingCall(
                                activeChat.phone!,
                                activeChat.title,
                                activeChat.avatarUrl,
                                "video"
                              )
                            }
                            className="hidden sm:flex w-10 h-10 rounded-xl border border-slate-200 dark:border-slate-700 hover:bg-teal-50 dark:hover:bg-teal-500/15 hover:text-teal-700 dark:hover:text-teal-300 items-center justify-center cursor-pointer"
                          >
                            <Video className="w-4 h-4" />
                          </button>
                        </>
                      )}
                      <button
                        type="button"
                        aria-label="Chat menu"
                        onClick={(e) => setHeaderMenuAnchor(e.currentTarget)}
                        className="w-10 h-10 rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center justify-center cursor-pointer"
                      >
                        <MoreVertical className="w-5 h-5" />
                      </button>
                    </div>
                  </div>

                  {/* Multi-Select Toolbar */}
                  {selectMode && (
                    <div className="px-4 py-2.5 bg-slate-900 text-white flex items-center justify-between gap-3 text-xs shrink-0">
                      <span>{selectedMsgIds.length} selected</span>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={handleDeleteSelectedMessages}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-700 font-semibold cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          Delete Selected
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setSelectMode(false);
                            setSelectedMsgIds([]);
                          }}
                          className="px-3 py-1.5 rounded-lg bg-white/15 hover:bg-white/25 font-semibold cursor-pointer"
                        >
                          Cancel
                        </button>
                      </div>
                    </div>
                  )}

                  {/* Messages Stream */}
                  <div className="flex-1 overflow-y-auto orbit-scroll px-3 sm:px-6 py-4 space-y-2.5">
                    {activeChat.messages.length === 0 ? (
                      <div className="h-full flex items-center justify-center text-sm text-slate-500">
                        Say hello to {activeChat.title}!
                      </div>
                    ) : (
                      activeChat.messages.map((msg) => {
                        if (msg.kind === "system") {
                          return (
                            <div key={msg.id} className="text-center py-1">
                              <span className="text-xs text-slate-500 dark:text-slate-400">
                                {msg.text}
                              </span>
                            </div>
                          );
                        }
                        const isMine = msg.fromPhone === user.phone;
                        const isPicked = selectedMsgIds.includes(msg.id);

                        return (
                          <div
                            key={msg.id}
                            className={`group flex items-end gap-2 ${
                              isMine ? "justify-end" : "justify-start"
                            }`}
                            onClick={() => {
                              if (!selectMode) return;
                              setSelectedMsgIds((prev) =>
                                prev.includes(msg.id)
                                  ? prev.filter((id) => id !== msg.id)
                                  : [...prev, msg.id]
                              );
                            }}
                          >
                            {selectMode && (
                              <input
                                type="checkbox"
                                checked={isPicked}
                                onChange={() => {}}
                                className="w-4 h-4 accent-orange-600 shrink-0 mb-2"
                              />
                            )}

                            {!isMine && (
                              <Avatar name={msg.fromName} src={activeChat.avatarUrl || msg.fromAvatar} size="xs" className="mb-0.5" />
                            )}

                            {/* Action buttons LEFT of outgoing messages */}
                            {isMine && !selectMode && (
                              <div className="flex items-center gap-0.5 opacity-100 md:opacity-0 md:group-hover:opacity-100 transition-opacity shrink-0 mb-1">
                                <button
                                  type="button"
                                  aria-label="Reply"
                                  onClick={() =>
                                    setReplyTo({
                                      id: msg.id,
                                      senderName: "You",
                                      text: msg.kind === "voice" ? "Voice message" : msg.text,
                                    })
                                  }
                                  className="w-7 h-7 rounded-lg flex items-center justify-center text-slate-500 hover:bg-black/10 dark:hover:bg-white/10 cursor-pointer"
                                >
                                  <Reply className="w-3.5 h-3.5" />
                                </button>
                                <button
                                  type="button"
                                  aria-label="Message actions"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    setMsgMenu({ msg, anchor: e.currentTarget });
                                  }}
                                  className="w-7 h-7 rounded-lg flex items-center justify-center text-slate-500 hover:bg-black/10 dark:hover:bg-white/10 cursor-pointer"
                                >
                                  <MoreVertical className="w-3.5 h-3.5" />
                                </button>
                              </div>
                            )}

                            {/* Message Bubble */}
                            <div
                              className={`relative max-w-[78%] sm:max-w-[62%] md:max-w-[54%] rounded-2xl px-3.5 py-2 shadow-sm text-sm ${
                                isMine
                                  ? "rounded-br-md"
                                  : "bg-white dark:bg-[#1c2432] text-slate-900 dark:text-slate-100 rounded-bl-md border border-slate-200/70 dark:border-slate-700/60"
                              } ${isPicked ? "ring-2 ring-orange-500" : ""}`}
                              style={
                                isMine
                                  ? {
                                      backgroundColor: "var(--orbit-bubble-out)",
                                      color: "var(--orbit-bubble-out-text)",
                                    }
                                  : undefined
                              }
                            >
                              {msg.replyTo && (
                                <div
                                  className={`mb-1.5 rounded-lg px-2.5 py-1.5 text-xs ${
                                    isMine
                                      ? "bg-black/15 text-white/90"
                                      : "bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300"
                                  }`}
                                >
                                  <p className="font-semibold truncate">{msg.replyTo.senderName}</p>
                                  <p className="truncate opacity-85">{msg.replyTo.text}</p>
                                </div>
                              )}

                              {msg.intent !== "normal" && !msg.deleted && (
                                <p
                                  className={`text-[10px] font-bold uppercase tracking-wider mb-0.5 ${
                                    isMine ? "text-white/85" : "text-orange-600 dark:text-orange-400"
                                  }`}
                                >
                                  {msg.intent}
                                </p>
                              )}

                              {msg.deleted ? (
                                <p className="italic opacity-75 text-xs">{msg.text}</p>
                              ) : msg.kind === "voice" ? (
                                <VoiceNotePlayer
                                  src={msg.audioUrl || msg.mediaUrl}
                                  durationSec={msg.durationSec}
                                  outgoing={isMine}
                                />
                              ) : msg.kind === "image" && isSafeMediaUrl(msg.mediaUrl) ? (
                                <button
                                  type="button"
                                  onClick={() => setLightboxUrl(msg.mediaUrl!)}
                                  className="block rounded-xl overflow-hidden cursor-pointer"
                                >
                                  <img
                                    src={msg.mediaUrl}
                                    alt={msg.text || "Shared photo"}
                                    className="max-h-64 w-auto object-cover"
                                  />
                                </button>
                              ) : msg.kind === "file" ? (
                                <a
                                  href={msg.mediaUrl}
                                  download={msg.fileName || "file"}
                                  className={`flex items-center gap-2.5 py-1 ${
                                    isMine ? "text-white" : "text-slate-900 dark:text-white"
                                  }`}
                                >
                                  <FileText className="w-5 h-5 shrink-0" />
                                  <span className="truncate text-xs font-medium underline">
                                    {msg.fileName || msg.text}
                                  </span>
                                  <Download className="w-4 h-4 shrink-0 opacity-80" />
                                </a>
                              ) : msg.kind === "call" ? (
                                <div className="flex items-center gap-3 min-w-[180px]">
                                  <div className="w-9 h-9 rounded-full bg-white/20 flex items-center justify-center shrink-0">
                                    {msg.callMode === "video" ? (
                                      <Video className="w-4 h-4" />
                                    ) : (
                                      <Phone className="w-4 h-4" />
                                    )}
                                  </div>
                                  <div className="flex-1 min-w-0">
                                    <p className="font-semibold text-xs">{msg.text}</p>
                                    <p className="text-[11px] opacity-80">Tap to call again</p>
                                  </div>
                                  {activeChat.phone && (
                                    <button
                                      type="button"
                                      onClick={() =>
                                        startOutgoingCall(
                                          activeChat.phone!,
                                          activeChat.title,
                                          activeChat.avatarUrl,
                                          msg.callMode || "voice"
                                        )
                                      }
                                      className="px-2.5 py-1 rounded-lg bg-white text-slate-900 text-xs font-semibold cursor-pointer"
                                    >
                                      Call
                                    </button>
                                  )}
                                </div>
                              ) : (
                                <p className="whitespace-pre-wrap break-words leading-relaxed">
                                  {msg.text}
                                </p>
                              )}

                              <div
                                className={`flex items-center justify-end gap-1 mt-1 text-[10px] font-mono ${
                                  isMine ? "text-white/80" : "text-slate-400"
                                }`}
                              >
                                {msg.starred && <Star className="w-2.5 h-2.5 fill-current" />}
                                <span>{formatMessageTime(msg.createdAt)}</span>
                                {isMine &&
                                  (msg.status === "failed" ? (
                                    <span className="text-amber-200">!</span>
                                  ) : msg.status === "delivered" || msg.status === "read" ? (
                                    <CheckCheck className="w-3 h-3" />
                                  ) : (
                                    <Check className="w-3 h-3" />
                                  ))}
                              </div>

                              {/* Reactions */}
                              {msg.reactions && Object.keys(msg.reactions).length > 0 && (
                                <div className="flex flex-wrap gap-1 mt-1">
                                  {Object.entries(msg.reactions).map(([em, phones]) => (
                                    <button
                                      key={em}
                                      type="button"
                                      onClick={() => toggleReaction(activeChat.id, msg.id, em)}
                                      className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-full bg-white/95 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-[11px] text-slate-800 dark:text-white cursor-pointer"
                                    >
                                      <span>{em}</span>
                                      <span className="font-mono">{phones.length}</span>
                                    </button>
                                  ))}
                                </div>
                              )}
                            </div>

                            {/* Action buttons RIGHT of incoming messages */}
                            {!isMine && !selectMode && (
                              <div className="flex items-center gap-0.5 opacity-100 md:opacity-0 md:group-hover:opacity-100 transition-opacity shrink-0 mb-1">
                                <button
                                  type="button"
                                  aria-label="Reply"
                                  onClick={() =>
                                    setReplyTo({
                                      id: msg.id,
                                      senderName: msg.fromName,
                                      text: msg.kind === "voice" ? "Voice message" : msg.text,
                                    })
                                  }
                                  className="w-7 h-7 rounded-lg flex items-center justify-center text-slate-500 hover:bg-black/10 dark:hover:bg-white/10 cursor-pointer"
                                >
                                  <Reply className="w-3.5 h-3.5" />
                                </button>
                                <button
                                  type="button"
                                  aria-label="Message actions"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    setMsgMenu({ msg, anchor: e.currentTarget });
                                  }}
                                  className="w-7 h-7 rounded-lg flex items-center justify-center text-slate-500 hover:bg-black/10 dark:hover:bg-white/10 cursor-pointer"
                                >
                                  <MoreVertical className="w-3.5 h-3.5" />
                                </button>
                              </div>
                            )}
                          </div>
                        );
                      })
                    )}
                    <div ref={messagesEndRef} />
                  </div>

                  {/* Composer Area */}
                  <div className="px-3 sm:px-4 py-2.5 bg-white/95 dark:bg-[#131923]/95 backdrop-blur-md border-t border-slate-200 dark:border-slate-800 space-y-2 shrink-0">
                    {replyTo && (
                      <div className="flex items-center justify-between gap-3 px-3 py-2 rounded-xl bg-slate-100 dark:bg-[#1a2230] text-xs">
                        <div className="min-w-0">
                          <p className="font-semibold text-orange-600 dark:text-orange-400">
                            Replying to {replyTo.senderName}
                          </p>
                          <p className="text-slate-600 dark:text-slate-300 truncate">{replyTo.text}</p>
                        </div>
                        <button
                          type="button"
                          onClick={() => setReplyTo(null)}
                          className="w-7 h-7 flex items-center justify-center rounded-lg hover:bg-slate-200 dark:hover:bg-slate-700 cursor-pointer"
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    )}

                    {emojiOpen && (
                      <div className="flex flex-wrap gap-1.5 p-2 rounded-xl bg-slate-50 dark:bg-[#1a2230] border border-slate-200 dark:border-slate-700">
                        {QUICK_EMOJIS.map((em) => (
                          <button
                            key={em}
                            type="button"
                            onClick={() => setComposerText((t) => t + em)}
                            className="w-9 h-9 rounded-lg hover:bg-slate-200 dark:hover:bg-slate-700 text-lg cursor-pointer"
                          >
                            {em}
                          </button>
                        ))}
                      </div>
                    )}

                    <input ref={imageInputRef} type="file" accept="image/*" hidden onChange={handleAttachImage} />
                    <input ref={fileInputRef} type="file" hidden onChange={handleAttachFile} />

                    {recordingVoice ? (
                      <VoiceRecorderBar
                        onCancel={() => setRecordingVoice(false)}
                        onSend={(audioDataUrl, durationSec) => {
                          setRecordingVoice(false);
                          sendMessage({
                            kind: "voice",
                            audioUrl: audioDataUrl,
                            mediaUrl: audioDataUrl,
                            durationSec,
                            text: `Voice message (${formatDuration(durationSec)})`,
                          });
                        }}
                      />
                    ) : (
                      <form onSubmit={handleComposerSubmit} className="flex items-center gap-2">
                        <button
                          type="button"
                          aria-label="Emoji picker"
                          onClick={() => setEmojiOpen((v) => !v)}
                          className="w-11 h-11 rounded-xl border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center justify-center text-slate-600 dark:text-slate-300 cursor-pointer shrink-0"
                        >
                          <Smile className="w-5 h-5" />
                        </button>

                        <button
                          type="button"
                          aria-label="Attach or tag message"
                          onClick={(e) => setPlusMenuAnchor(e.currentTarget)}
                          className="w-11 h-11 rounded-xl border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center justify-center text-slate-600 dark:text-slate-300 cursor-pointer shrink-0"
                        >
                          <Plus className="w-5 h-5" />
                        </button>

                        <input
                          type="text"
                          value={composerText}
                          onChange={(e) => setComposerText(e.target.value)}
                          placeholder={
                            intent === "normal"
                              ? `Message ${activeChat.title}...`
                              : `[${intent.toUpperCase()}] Message ${activeChat.title}...`
                          }
                          className="flex-1 min-w-0 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#1a2230] px-4 py-2.5 text-sm sm:text-[15px] text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-orange-500/35 min-h-[46px]"
                        />

                        {composerText.trim() ? (
                          <button
                            type="submit"
                            aria-label="Send message"
                            className="w-11 h-11 rounded-xl bg-orange-600 hover:bg-orange-700 text-white flex items-center justify-center cursor-pointer shrink-0"
                          >
                            <Send className="w-5 h-5" />
                          </button>
                        ) : (
                          <button
                            type="button"
                            aria-label="Record voice message"
                            onClick={() => setRecordingVoice(true)}
                            className="w-11 h-11 rounded-xl bg-orange-600 hover:bg-orange-700 text-white flex items-center justify-center cursor-pointer shrink-0"
                          >
                            <Mic className="w-5 h-5" />
                          </button>
                        )}
                      </form>
                    )}
                  </div>
                </>
              )}
            </div>
          </div>
        )}

        {/* CALLS HISTORY VIEW */}
        {navView === "calls" && (
          <div className="flex-1 overflow-y-auto orbit-scroll p-4 sm:p-6 pb-24 md:pb-8">
            <div className="max-w-3xl mx-auto space-y-5">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <h1 className="font-display font-bold text-2xl text-slate-900 dark:text-white">
                    Calls
                  </h1>
                  <p className="text-sm text-slate-500 dark:text-slate-400">
                    Real WebRTC voice &amp; video call history.
                  </p>
                </div>
                <div className="relative sm:w-64">
                  <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={callsSearch}
                    onChange={(e) => setCallsSearch(e.target.value)}
                    placeholder="Search calls..."
                    className="w-full pl-9 pr-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#131923] text-sm"
                  />
                </div>
              </div>

              {callLog.filter((l) => l.peerName.toLowerCase().includes(callsSearch.toLowerCase())).length === 0 ? (
                <div className="rounded-2xl bg-white dark:bg-[#131923] border border-slate-200 dark:border-slate-800 p-10 text-center space-y-2">
                  <p className="font-display font-semibold text-slate-900 dark:text-white">
                    No calls yet
                  </p>
                  <p className="text-sm text-slate-500">
                    Open any chat and tap the phone or video button to start a real call.
                  </p>
                </div>
              ) : (
                <div className="space-y-2.5">
                  {callLog
                    .filter((l) => l.peerName.toLowerCase().includes(callsSearch.toLowerCase()))
                    .map((cl) => (
                      <div
                        key={cl.id}
                        className="rounded-2xl bg-white dark:bg-[#131923] border border-slate-200 dark:border-slate-800 p-4 flex items-center justify-between gap-3"
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          <Avatar name={cl.peerName} src={cl.peerAvatar} size="md" />
                          <div className="min-w-0">
                            <p className="font-display font-semibold text-sm text-slate-900 dark:text-white truncate">
                              {cl.peerName}
                            </p>
                            <p className="text-xs text-slate-500 font-mono">
                              {cl.direction === "out" ? "Outgoing" : "Incoming"} ·{" "}
                              {cl.mode === "video" ? "Video" : "Voice"} ·{" "}
                              {cl.durationSec ? formatDuration(cl.durationSec) : cl.status} ·{" "}
                              {formatRelativeDate(cl.createdAt)}
                            </p>
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() =>
                            startOutgoingCall(cl.peerPhone, cl.peerName, cl.peerAvatar, cl.mode)
                          }
                          className="w-10 h-10 rounded-xl bg-teal-600/15 text-teal-700 dark:text-teal-300 hover:bg-teal-600 hover:text-white flex items-center justify-center cursor-pointer shrink-0 transition-colors"
                          aria-label={`Call ${cl.peerName}`}
                        >
                          {cl.mode === "video" ? <Video className="w-4 h-4" /> : <Phone className="w-4 h-4" />}
                        </button>
                      </div>
                    ))}
                </div>
              )}
            </div>
          </div>
        )}

        {/* MOMENTS VIEW */}
        {navView === "moments" && (
          <div className="flex-1 overflow-y-auto orbit-scroll p-4 sm:p-6 pb-24 md:pb-8">
            <div className="max-w-3xl mx-auto space-y-4">
              <div>
                <h1 className="font-display font-bold text-2xl text-slate-900 dark:text-white">
                  Moments
                </h1>
                <p className="text-sm text-slate-500 dark:text-slate-400">
                  Tagged questions, decisions, and urgent messages across your chats.
                </p>
              </div>
              {momentMessages.length === 0 ? (
                <div className="rounded-2xl bg-white dark:bg-[#131923] border border-slate-200 dark:border-slate-800 p-10 text-center text-sm text-slate-500">
                  Tap + inside any chat to tag a message as Question, Decision, or Urgent.
                </div>
              ) : (
                momentMessages.map(({ chat, msg }) => (
                  <button
                    key={msg.id}
                    type="button"
                    onClick={() => {
                      openChat(chat.id);
                      setNavView("chats");
                    }}
                    className="w-full text-left rounded-2xl bg-white dark:bg-[#131923] border border-slate-200 dark:border-slate-800 p-4 space-y-1.5 hover:border-orange-300 cursor-pointer"
                  >
                    <p className="text-xs font-semibold text-orange-600 dark:text-orange-400 uppercase tracking-wide">
                      {msg.intent} · {chat.title}
                    </p>
                    <p className="text-sm text-slate-900 dark:text-white">{msg.text}</p>
                    <p className="text-[11px] text-slate-400">
                      {msg.fromName} · {formatRelativeDate(msg.createdAt)}
                    </p>
                  </button>
                ))
              )}
            </div>
          </div>
        )}

        {/* MEDIA VIEW */}
        {navView === "media" && (
          <div className="flex-1 overflow-y-auto orbit-scroll p-4 sm:p-6 pb-24 md:pb-8">
            <div className="max-w-4xl mx-auto space-y-4">
              <h1 className="font-display font-bold text-2xl text-slate-900 dark:text-white">
                Media &amp; Files
              </h1>
              {mediaMessages.length === 0 ? (
                <div className="rounded-2xl bg-white dark:bg-[#131923] border border-slate-200 dark:border-slate-800 p-10 text-center text-sm text-slate-500">
                  Photos and documents shared in your chats appear here.
                </div>
              ) : (
                <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3">
                  {mediaMessages.map(({ chat, msg }) => (
                    <button
                      key={msg.id}
                      type="button"
                      onClick={() => (msg.kind === "image" ? setLightboxUrl(msg.mediaUrl!) : openChat(chat.id))}
                      className="rounded-2xl overflow-hidden border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#131923] aspect-square flex items-center justify-center cursor-pointer"
                    >
                      {msg.kind === "image" ? (
                        <img src={msg.mediaUrl} alt={msg.text} className="w-full h-full object-cover" />
                      ) : (
                        <div className="p-3 text-center space-y-1">
                          <FileText className="w-7 h-7 mx-auto text-orange-600" />
                          <p className="text-xs font-medium truncate max-w-[140px]">{msg.fileName || msg.text}</p>
                        </div>
                      )}
                    </button>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}

        {/* STARRED VIEW */}
        {navView === "starred" && (
          <div className="flex-1 overflow-y-auto orbit-scroll p-4 sm:p-6 pb-24 md:pb-8">
            <div className="max-w-3xl mx-auto space-y-4">
              <h1 className="font-display font-bold text-2xl text-slate-900 dark:text-white">
                Starred Messages
              </h1>
              {starredMessages.length === 0 ? (
                <div className="rounded-2xl bg-white dark:bg-[#131923] border border-slate-200 dark:border-slate-800 p-10 text-center text-sm text-slate-500">
                  No starred messages yet. Use the three-dots menu on any message to star it.
                </div>
              ) : (
                starredMessages.map(({ chat, msg }) => (
                  <button
                    key={msg.id}
                    type="button"
                    onClick={() => {
                      openChat(chat.id);
                      setNavView("chats");
                    }}
                    className="w-full text-left rounded-2xl bg-white dark:bg-[#131923] border border-slate-200 dark:border-slate-800 p-4 space-y-1 hover:border-orange-300 cursor-pointer"
                  >
                    <p className="text-xs text-slate-500">
                      {chat.title} · {formatRelativeDate(msg.createdAt)}
                    </p>
                    <p className="text-sm text-slate-900 dark:text-white">{msg.text}</p>
                  </button>
                ))
              )}
            </div>
          </div>
        )}

        {/* CHANNELS VIEW */}
        {navView === "channels" && (
          <ChannelsView
            currentUser={user}
            channels={channels}
            followedIds={followedChannelIds}
            onToggleFollowLocal={(cid, follow) =>
              setFollowedChannelIds((prev) =>
                follow ? Array.from(new Set([...prev, cid])) : prev.filter((id) => id !== cid)
              )
            }
            onToast={showToast}
          />
        )}

        {/* STORIES VIEW (RIGHT BELOW CHANNELS!) */}
        {navView === "stories" && (
          <StoriesView
            currentUser={user}
            stories={stories}
            contactPhones={contactPhones}
            onToast={showToast}
          />
        )}

        {/* PROFILE VIEW */}
        {navView === "profile" && (
          <ProfileView
            user={user}
            look={look}
            spaces={spaces}
            adminUnlocked={adminUnlocked}
            canInstall={Boolean(installPrompt)}
            onUpdateProfile={async (patch) => {
              const updated = { ...user, ...patch };
              setUser(updated);
              localStorage.setItem(LS_SESSION_KEY, JSON.stringify(updated));
              await updateUserProfile(user.phone, patch).catch(() => {});
            }}
            onUpdateLook={(patch) => setLook((prev) => ({ ...prev, ...patch }))}
            onAddSpace={(sp) => setSpaces((prev) => [sp, ...prev])}
            onDeleteSpace={(id) => setSpaces((prev) => prev.filter((s) => s.id !== id))}
            onUnlockAdmin={() => {
              setAdminUnlocked(true);
              localStorage.setItem(LS_ADMIN_UNLOCKED_KEY, "true");
              updateUserProfile(user.phone, { isAdmin: true }).catch(() => {});
            }}
            onOpenAdmin={() => {
              setAdminInitialTab("users");
              setAdminOpen(true);
            }}
            onOpenFeedback={() => setFeedbackOpen(true)}
            onOpenQr={() => setQrOpen(true)}
            onInstallApp={() => {
              const p = installPrompt as { prompt?: () => void } | null;
              p?.prompt?.();
              setInstallPrompt(null);
            }}
            onLogout={handleLogout}
            onDeleteAccount={handleDeleteOwnAccount}
            onToast={showToast}
          />
        )}
      </div>

      {/* Mobile Bottom Thumb-Zone Tab Bar (hidden while inside an open chat) */}
      {!showMobileChat && (
        <nav className="md:hidden fixed bottom-0 left-0 right-0 z-40 h-[62px] bg-white/95 dark:bg-[#10151e]/95 backdrop-blur-md border-t border-slate-200 dark:border-slate-800 grid grid-cols-6 items-center px-1">
          {mobileNav.map((item) => {
            const Icon = item.icon;
            const active = navView === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setNavView(item.id)}
                className={`relative flex flex-col items-center justify-center gap-0.5 h-full cursor-pointer ${
                  active ? "text-orange-600 dark:text-orange-400" : "text-slate-500 dark:text-slate-400"
                }`}
              >
                <Icon className="w-5 h-5" />
                <span className="text-[10px] font-medium leading-none">{item.label}</span>
                {item.badge ? (
                  <span className="absolute top-1.5 right-2.5 min-w-[16px] h-4 px-1 rounded-full bg-orange-600 text-white text-[9px] font-bold flex items-center justify-center">
                    {item.badge > 99 ? "99+" : item.badge}
                  </span>
                ) : null}
              </button>
            );
          })}
        </nav>
      )}

      {/* ----------------- Portal Popover Menus (Viewport-Clamped, ZERO Cutoff!) ----------------- */}
      <SmartPopoverMenu
        open={Boolean(msgMenu)}
        anchorEl={msgMenu?.anchor || null}
        onClose={() => setMsgMenu(null)}
        width={224}
        align={msgMenu?.msg.fromPhone === user.phone ? "right" : "left"}
      >
        {msgMenu && activeChat && (
          <div>
            {/* Quick Reaction Row inside Menu */}
            <div className="flex items-center justify-between gap-1 px-2.5 py-2 border-b border-slate-100 dark:border-slate-700/70">
              {QUICK_EMOJIS.slice(0, 6).map((em) => (
                <button
                  key={em}
                  type="button"
                  onClick={() => {
                    toggleReaction(activeChat.id, msgMenu.msg.id, em);
                    setMsgMenu(null);
                  }}
                  className="w-8 h-8 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-700 text-base cursor-pointer"
                >
                  {em}
                </button>
              ))}
            </div>
            {buildMsgMenuItems(msgMenu.msg, activeChat).map((item) => (
              <React.Fragment key={item.id}>
                {item.dividerBefore && (
                  <div className="my-1 border-t border-slate-100 dark:border-slate-700/70" />
                )}
                <button
                  type="button"
                  onClick={() => {
                    setMsgMenu(null);
                    item.onClick();
                  }}
                  className={`w-full flex items-center gap-3 px-3.5 py-2.5 text-sm font-medium text-left transition-colors cursor-pointer ${
                    item.danger
                      ? "text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-500/15"
                      : "text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700/50"
                  }`}
                >
                  {item.icon}
                  <span>{item.label}</span>
                </button>
              </React.Fragment>
            ))}
          </div>
        )}
      </SmartPopoverMenu>

      <SmartPopoverMenu
        open={Boolean(chatRowMenu)}
        anchorEl={chatRowMenu?.anchor || null}
        onClose={() => setChatRowMenu(null)}
        width={216}
        items={chatRowMenu ? buildChatRowMenuItems(chatRowMenu.chat) : []}
      />

      <SmartPopoverMenu
        open={Boolean(plusMenuAnchor)}
        anchorEl={plusMenuAnchor}
        onClose={() => setPlusMenuAnchor(null)}
        align="left"
        width={210}
        items={[
          {
            id: "photo",
            label: "Send photo",
            icon: <ImageIcon className="w-4 h-4" />,
            onClick: () => imageInputRef.current?.click(),
          },
          {
            id: "file",
            label: "Send file",
            icon: <Paperclip className="w-4 h-4" />,
            onClick: () => fileInputRef.current?.click(),
          },
          ...MESSAGE_INTENTS.map((m, i) => ({
            id: `intent_${m.id}`,
            label: `Tag: ${m.label}${intent === m.id ? " ✓" : ""}`,
            active: intent === m.id,
            dividerBefore: i === 0,
            onClick: () => setIntent(m.id),
          })),
        ]}
      />

      <SmartPopoverMenu
        open={Boolean(headerMenuAnchor) && Boolean(activeChat)}
        anchorEl={headerMenuAnchor}
        onClose={() => setHeaderMenuAnchor(null)}
        width={216}
        items={activeChat ? [
          ...(activeChat.type === "private" && activeChat.phone
            ? [
                {
                  id: "video-call",
                  label: "Video call",
                  icon: <Video className="w-4 h-4" />,
                  onClick: () =>
                    startOutgoingCall(activeChat.phone!, activeChat.title, activeChat.avatarUrl, "video"),
                },
              ]
            : []),
          ...buildChatRowMenuItems(activeChat),
        ] : []}
      />

      {/* ----------------- Modals & Overlays ----------------- */}
      {newChatOpen && (
        <div
          className="fixed inset-0 z-[1300] bg-black/60 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={() => setNewChatOpen(false)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md rounded-2xl bg-white dark:bg-[#131923] border border-slate-200 dark:border-slate-800 shadow-2xl p-5 space-y-4 animate-orbit-pop"
          >
            <div className="flex items-center justify-between">
              <h3 className="font-display font-bold text-lg text-slate-900 dark:text-white">
                {newGroupMode ? "New Group" : "New Contact"}
              </h3>
              <button
                type="button"
                onClick={() => setNewChatOpen(false)}
                className="w-9 h-9 rounded-lg flex items-center justify-center hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-2 gap-1 p-1 rounded-xl bg-slate-100 dark:bg-slate-800">
              <button
                type="button"
                onClick={() => setNewGroupMode(false)}
                className={`py-2 rounded-lg text-xs font-semibold cursor-pointer ${
                  !newGroupMode ? "bg-white dark:bg-[#131923] shadow-sm" : "text-slate-500"
                }`}
              >
                Direct Chat
              </button>
              <button
                type="button"
                onClick={() => setNewGroupMode(true)}
                className={`py-2 rounded-lg text-xs font-semibold cursor-pointer ${
                  newGroupMode ? "bg-white dark:bg-[#131923] shadow-sm" : "text-slate-500"
                }`}
              >
                New Group
              </button>
            </div>

            {!newGroupMode ? (
              <form onSubmit={handleAddContact} className="space-y-4">
                <input
                  type="text"
                  value={newContactName}
                  onChange={(e) => setNewContactName(e.target.value)}
                  placeholder="Contact name"
                  className="w-full border-b border-slate-300 dark:border-slate-700 bg-transparent px-1 py-2.5 text-sm text-slate-900 dark:text-white focus:outline-none focus:border-orange-500"
                />
                <CountryPicker
                  variant="underline"
                  value={newContactCountry}
                  onChange={(c) => setNewContactCountry(c.name)}
                />
                <input
                  type="tel"
                  inputMode="numeric"
                  maxLength={11}
                  value={newContactPhone}
                  onChange={(e) => setNewContactPhone(normalizePhoneDigits(e.target.value).slice(0, 11))}
                  placeholder="11-digit phone number (e.g. 03001234567)"
                  className="w-full border-b border-slate-300 dark:border-slate-700 bg-transparent px-1 py-2.5 text-sm font-mono text-slate-900 dark:text-white focus:outline-none focus:border-orange-500"
                />
                {newContactStatus && (
                  <p className="text-xs text-slate-500 dark:text-slate-400">{newContactStatus}</p>
                )}
                <button
                  type="submit"
                  className="w-full py-3 rounded-xl bg-orange-600 hover:bg-orange-700 text-white text-sm font-semibold cursor-pointer min-h-[46px]"
                >
                  Save &amp; Start Chat
                </button>
              </form>
            ) : (
              <form onSubmit={handleCreateGroup} className="space-y-4">
                <input
                  type="text"
                  value={newContactName}
                  onChange={(e) => setNewContactName(e.target.value)}
                  placeholder="Group name"
                  required
                  className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#1a2230] px-3.5 py-2.5 text-sm"
                />
                <div className="max-h-44 overflow-y-auto orbit-scroll space-y-1">
                  {directoryUsers.map((du) => {
                    const checked = selectedGroupPhones.includes(du.phone);
                    return (
                      <label
                        key={du.phone}
                        className="flex items-center gap-3 p-2 rounded-xl hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
                      >
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() =>
                            setSelectedGroupPhones((prev) =>
                              checked ? prev.filter((p) => p !== du.phone) : [...prev, du.phone]
                            )
                          }
                          className="accent-orange-600"
                        />
                        <Avatar name={du.name} src={du.avatarUrl} size="xs" />
                        <span className="text-sm truncate">{du.name}</span>
                      </label>
                    );
                  })}
                </div>
                <button
                  type="submit"
                  className="w-full py-3 rounded-xl bg-orange-600 hover:bg-orange-700 text-white text-sm font-semibold cursor-pointer min-h-[46px]"
                >
                  Create Group
                </button>
              </form>
            )}
          </div>
        </div>
      )}

      {/* List Tag Assignment Modal */}
      {listTagChatId && (
        <div
          className="fixed inset-0 z-[1400] bg-black/55 flex items-center justify-center p-4"
          onClick={() => setListTagChatId(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-xs rounded-2xl bg-white dark:bg-[#131923] p-5 space-y-3 shadow-2xl"
          >
            <h3 className="font-display font-bold text-base">Add chat to list</h3>
            <div className="space-y-1.5">
              {CHAT_LIST_TAGS.map((tag) => (
                <button
                  key={tag}
                  type="button"
                  onClick={() => {
                    updateChat(listTagChatId, (c) => ({ ...c, listTag: tag }));
                    setListTagChatId(null);
                    showToast(`Added to ${tag}`);
                  }}
                  className="w-full text-left px-3.5 py-2.5 rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800 text-sm font-medium cursor-pointer"
                >
                  {tag}
                </button>
              ))}
              <button
                type="button"
                onClick={() => {
                  updateChat(listTagChatId, (c) => ({ ...c, listTag: undefined }));
                  setListTagChatId(null);
                }}
                className="w-full text-left px-3.5 py-2 rounded-xl text-xs text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
              >
                Remove list tag
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Forward Message Modal */}
      {forwardMsg && (
        <div
          className="fixed inset-0 z-[1400] bg-black/55 flex items-center justify-center p-4"
          onClick={() => setForwardMsg(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-sm rounded-2xl bg-white dark:bg-[#131923] p-5 space-y-3 shadow-2xl"
          >
            <h3 className="font-display font-bold text-base">Forward message to...</h3>
            <div className="max-h-64 overflow-y-auto orbit-scroll space-y-1.5">
              {chats.map((c) => (
                <button
                  key={c.id}
                  type="button"
                  onClick={async () => {
                    const fwd: ChatMessage = {
                      ...forwardMsg,
                      id: uid("m"),
                      fromPhone: user.phone,
                      fromName: user.name,
                      toPhone: c.phone,
                      forwarded: true,
                      createdAt: Date.now(),
                    };
                    updateChat(c.id, (prev) => ({
                      ...prev,
                      messages: [...prev.messages, fwd],
                      lastUpdated: fwd.createdAt,
                    }));
                    if (c.type === "private" && c.phone) {
                      await sendDirectMessage(user, c.phone, fwd);
                    }
                    setForwardMsg(null);
                    showToast(`Forwarded to ${c.title}`);
                  }}
                  className="w-full flex items-center gap-3 p-2.5 rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800 text-left cursor-pointer"
                >
                  <Avatar name={c.title} src={c.avatarUrl} size="sm" />
                  <span className="text-sm font-medium truncate">{c.title}</span>
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Message Info Modal */}
      {infoMsg && (
        <div
          className="fixed inset-0 z-[1400] bg-black/55 flex items-center justify-center p-4"
          onClick={() => setInfoMsg(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-sm rounded-2xl bg-white dark:bg-[#131923] p-5 space-y-3 shadow-2xl"
          >
            <h3 className="font-display font-bold text-base">Message info</h3>
            <div className="text-xs space-y-1.5 text-slate-600 dark:text-slate-300 font-mono">
              <p>From: {infoMsg.fromName} ({infoMsg.fromPhone})</p>
              <p>Type: {infoMsg.kind}</p>
              <p>Tag: {infoMsg.intent}</p>
              <p>Status: {infoMsg.status || "sent"}</p>
              <p>Time: {new Date(infoMsg.createdAt).toLocaleString()}</p>
            </div>
            <button
              type="button"
              onClick={() => setInfoMsg(null)}
              className="w-full py-2.5 rounded-xl bg-slate-900 dark:bg-orange-600 text-white text-sm font-semibold cursor-pointer"
            >
              Close
            </button>
          </div>
        </div>
      )}

      {/* Image Lightbox */}
      {lightboxUrl && (
        <div
          className="fixed inset-0 z-[1600] bg-black/90 flex items-center justify-center p-4"
          onClick={() => setLightboxUrl(null)}
        >
          <img
            src={lightboxUrl}
            alt="Full preview"
            className="max-w-full max-h-full rounded-xl object-contain"
          />
          <button
            type="button"
            onClick={() => setLightboxUrl(null)}
            className="absolute top-4 right-4 w-10 h-10 rounded-full bg-white/15 text-white flex items-center justify-center cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>
      )}

      {feedbackOpen && (
        <FeedbackModal
          currentUser={user}
          onClose={() => setFeedbackOpen(false)}
          onToast={showToast}
        />
      )}

      {adminOpen && (
        <AdminPanel
          currentUser={user}
          presenceMap={presenceMap}
          currentAnnouncement={announcement}
          onLoginAs={handleAdminLoginAs}
          onClose={() => setAdminOpen(false)}
          onToast={showToast}
          initialTab={adminInitialTab}
        />
      )}

      {qrOpen && (
        <QrModal
          defaultText={`orbit:${user.phone}`}
          onClose={() => setQrOpen(false)}
        />
      )}

      {rulesModalOpen && (
        <RulesGuideModal health={dbHealth} onClose={() => setRulesModalOpen(false)} />
      )}

      {/* Real WebRTC Incoming & Active Calls */}
      {incomingCall && !activeCall && (
        <IncomingCallModal
          signal={incomingCall}
          onAccept={acceptIncomingCall}
          onDecline={declineIncomingCall}
        />
      )}

      {activeCall && (
        <ActiveCallOverlay
          peerName={activeCall.peerName}
          peerAvatar={activeCall.peerAvatar}
          mode={activeCall.mode}
          statusText={activeCall.statusText}
          elapsedSec={activeCall.elapsedSec}
          muted={activeCall.muted}
          camOn={activeCall.camOn}
          screenSharing={activeCall.screenSharing}
          localStream={activeCall.localStream}
          remoteStream={activeCall.remoteStream}
          screenStream={activeCall.screenStream}
          errorText={activeCall.errorText}
          myName={user.name}
          myAvatar={user.avatarUrl}
          onToggleMute={() => {
            const next = !activeCall.muted;
            callSessionRef.current?.setMuted(next);
            setActiveCall((p) => (p ? { ...p, muted: next } : null));
          }}
          onToggleCam={async () => {
            const next = !activeCall.camOn;
            const ok = await callSessionRef.current?.toggleCamera(next);
            setActiveCall((p) => (p ? { ...p, camOn: Boolean(ok) } : null));
          }}
          onToggleScreen={async () => {
            try {
              const next = !activeCall.screenSharing;
              const stream = await callSessionRef.current?.toggleScreenShare(next);
              setActiveCall((p) =>
                p ? { ...p, screenSharing: next && Boolean(stream), screenStream: stream || null } : null
              );
            } catch (err) {
              showToast((err as Error).message || "Screen share cancelled.");
            }
          }}
          onRetry={() => {
            const { peerPhone, peerName, peerAvatar, mode } = activeCall;
            finishCall("out", peerPhone, peerName, peerAvatar, mode, activeCall.startedAt, "missed");
            setTimeout(() => startOutgoingCall(peerPhone, peerName, peerAvatar, mode), 120);
          }}
          onEnd={() =>
            finishCall(
              "out",
              activeCall.peerPhone,
              activeCall.peerName,
              activeCall.peerAvatar,
              activeCall.mode,
              activeCall.startedAt,
              "done"
            )
          }
        />
      )}

      {/* Toast Notification */}
      {toast && (
        <div className="fixed bottom-20 md:bottom-6 left-1/2 -translate-x-1/2 z-[1700] px-4 py-2.5 rounded-xl bg-slate-900 dark:bg-white text-white dark:text-slate-900 text-xs sm:text-sm font-medium shadow-xl animate-orbit-pop max-w-[90vw] text-center">
          {toast}
        </div>
      )}
    </div>
  );
}

/* Quick Rules Guide Modal accessible from anywhere when Firebase rules are locked */
const RulesGuideModal: React.FC<{ health: DbHealthState | null; onClose: () => void }> = ({
  health,
  onClose,
}) => {
  const [copied, setCopied] = useState("");
  const copy = async (k: string, val: string) => {
    try {
      await navigator.clipboard.writeText(val);
      setCopied(k);
      setTimeout(() => setCopied(""), 1600);
    } catch {}
  };
  return (
    <div
      className="fixed inset-0 z-[1650] bg-black/70 backdrop-blur-sm flex items-center justify-center p-4"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-2xl max-h-[88vh] overflow-y-auto orbit-scroll rounded-2xl bg-white dark:bg-[#131923] border border-slate-200 dark:border-slate-700 p-6 space-y-5 shadow-2xl"
      >
        <div className="flex items-start justify-between gap-3">
          <div>
            <h3 className="font-display font-bold text-xl text-slate-900 dark:text-white">
              Update Firebase Rules (orbit-68435)
            </h3>
            <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
              Your screenshots showed both databases locked. Paste these rules in Firebase Console and click <strong>Publish</strong>.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-9 h-9 rounded-lg flex items-center justify-center hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="space-y-2">
          <div className="flex items-center justify-between gap-2">
            <p className="text-xs font-semibold text-slate-800 dark:text-slate-200">
              1. Realtime Database → Rules ({health?.rtdbStatus === "ok" ? "Connected" : "Locked"})
            </p>
            <button
              type="button"
              onClick={() => copy("rtdb", RTDB_RULES_SNIPPET)}
              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-orange-600 text-white text-xs font-semibold cursor-pointer"
            >
              {copied === "rtdb" ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
              {copied === "rtdb" ? "Copied" : "Copy"}
            </button>
          </div>
          <pre className="rounded-xl bg-slate-950 text-slate-100 p-3.5 text-xs font-mono overflow-x-auto">
            {RTDB_RULES_SNIPPET}
          </pre>
        </div>

        <div className="space-y-2">
          <div className="flex items-center justify-between gap-2">
            <p className="text-xs font-semibold text-slate-800 dark:text-slate-200">
              2. Cloud Firestore → Rules ({health?.firestoreStatus === "ok" ? "Connected" : "Locked"})
            </p>
            <button
              type="button"
              onClick={() => copy("fs", FIRESTORE_RULES_SNIPPET)}
              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-orange-600 text-white text-xs font-semibold cursor-pointer"
            >
              {copied === "fs" ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
              {copied === "fs" ? "Copied" : "Copy"}
            </button>
          </div>
          <pre className="rounded-xl bg-slate-950 text-slate-100 p-3.5 text-xs font-mono overflow-x-auto">
            {FIRESTORE_RULES_SNIPPET}
          </pre>
        </div>
      </div>
    </div>
  );
};
