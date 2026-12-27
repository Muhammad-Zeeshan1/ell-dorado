import {
  ref,
  get,
  set,
  update,
  remove,
  push,
  onValue,
  onDisconnect,
  serverTimestamp,
  type Unsubscribe,
} from "firebase/database";
import {
  collection,
  doc,
  setDoc,
  getDocs,
  updateDoc,
  deleteDoc,
} from "firebase/firestore";
import { rtdb, firestore, isPermissionError, formatDbError } from "./firebase";
import {
  generatePasswordSalt,
  hashPasswordWithSalt,
  verifyPasswordWithSalt,
  normalizePhoneDigits,
  uid,
} from "./crypto";
import type {
  OrbitUser,
  ChatMessage,
  StoryItem,
  StoryComment,
  ChannelInfo,
  ChannelPost,
  FeedbackEntry,
  AdminBanRecord,
  AdminLogEntry,
  AnnouncementBanner,
} from "../types/orbit";

export function pairKey(phoneA: string, phoneB: string): string {
  const a = normalizePhoneDigits(phoneA);
  const b = normalizePhoneDigits(phoneB);
  return [a, b].sort().join("__");
}

function assertCleanPhone(raw: string): string {
  const digits = normalizePhoneDigits(raw);
  if (digits.length !== 11) {
    throw new Error("Phone number must be exactly 11 digits (e.g. 03001234567).");
  }
  return digits;
}

/* -------------------- Accounts & Auth -------------------- */
export async function lookupUserByPhone(phone: string): Promise<Record<string, unknown> | null> {
  const digits = normalizePhoneDigits(phone);
  if (digits.length !== 11) return null;
  const snap = await get(ref(rtdb, `orbit/users/${digits}`));
  if (!snap.exists()) return null;
  const val = snap.val();
  return val && val.phone ? val : null;
}

export async function lookupPublicProfile(phone: string): Promise<OrbitUser | null> {
  const digits = normalizePhoneDigits(phone);
  if (digits.length !== 11) return null;
  try {
    const snap = await get(ref(rtdb, `orbit/usersByPhone/${digits}`));
    if (snap.exists()) {
      const v = snap.val();
      return {
        id: `u_${digits}`,
        phone: digits,
        name: v.name || digits,
        gender: v.gender || "",
        country: v.country || "Pakistan",
        dialCode: v.dialCode || "+92",
        bio: v.bio || "",
        avatarUrl: v.avatarUrl || "",
        isAdmin: Boolean(v.isAdmin),
        createdAt: v.createdAt || Date.now(),
      };
    }
  } catch {
    return null;
  }
  return null;
}

export async function checkBanStatus(phone: string): Promise<AdminBanRecord | null> {
  const digits = normalizePhoneDigits(phone);
  if (digits.length !== 11) return null;
  try {
    const snap = await get(ref(rtdb, `orbit/bans/${digits}`));
    if (!snap.exists()) return null;
    const rec = snap.val() as AdminBanRecord;
    if (!rec) return null;
    if (rec.until && rec.until > Date.now()) return rec;
    return null;
  } catch {
    return null;
  }
}

export async function registerAccount(input: {
  name: string;
  gender?: string;
  country: string;
  dialCode: string;
  phone: string;
  password: string;
}): Promise<OrbitUser> {
  const digits = assertCleanPhone(input.phone);
  const pw = String(input.password || "");
  if (pw.length < 6) throw new Error("Password must be at least 6 characters.");

  const existing = await lookupUserByPhone(digits);
  if (existing) {
    throw new Error("This number is already registered. Please sign in with your password.");
  }

  const salt = generatePasswordSalt();
  const hash = await hashPasswordWithSalt(pw, salt);
  const now = Date.now();
  const record = {
    id: `u_${digits}`,
    phone: digits,
    name: input.name.trim().slice(0, 80),
    gender: (input.gender || "").trim().slice(0, 20),
    country: (input.country || "Pakistan").trim().slice(0, 60),
    dialCode: (input.dialCode || "+92").trim().slice(0, 10),
    bio: "",
    avatarUrl: "",
    isAdmin: false,
    passwordSalt: salt,
    passwordHash: hash,
    createdAt: now,
    updatedAt: now,
  };

  await set(ref(rtdb, `orbit/users/${digits}`), record);
  const publicIndex = {
    phone: digits,
    name: record.name,
    gender: record.gender,
    country: record.country,
    dialCode: record.dialCode,
    bio: "",
    avatarUrl: "",
    isAdmin: false,
    createdAt: now,
  };
  await set(ref(rtdb, `orbit/usersByPhone/${digits}`), publicIndex);

  // Best-effort mirror to Firestore (does not fail signup if Firestore rules differ)
  setDoc(doc(firestore, "users", digits), publicIndex).catch(() => {});

  return {
    id: record.id,
    phone: record.phone,
    name: record.name,
    gender: record.gender,
    country: record.country,
    dialCode: record.dialCode,
    bio: "",
    avatarUrl: "",
    isAdmin: false,
    createdAt: now,
  };
}

export async function loginWithPassword(phone: string, password: string): Promise<OrbitUser> {
  const digits = assertCleanPhone(phone);
  const ban = await checkBanStatus(digits);
  if (ban) {
    const isPerm = ban.until > Date.now() + 1000 * 60 * 60 * 24 * 3650;
    throw new Error(
      isPerm
        ? `This account has been permanently suspended.${ban.reason ? ` Reason: ${ban.reason}` : ""}`
        : `This account is suspended until ${new Date(ban.until).toLocaleString()}.`
    );
  }

  const rec = await lookupUserByPhone(digits);
  if (!rec) throw new Error("No account found for this number.");

  const valid = await verifyPasswordWithSalt(
    password,
    String(rec.passwordSalt || ""),
    String(rec.passwordHash || "")
  );
  if (!valid) throw new Error("Incorrect password. Please try again.");

  return {
    id: String(rec.id || `u_${digits}`),
    phone: digits,
    name: String(rec.name || digits),
    gender: String(rec.gender || ""),
    country: String(rec.country || "Pakistan"),
    dialCode: String(rec.dialCode || "+92"),
    bio: String(rec.bio || ""),
    avatarUrl: String(rec.avatarUrl || ""),
    isAdmin: Boolean(rec.isAdmin),
    createdAt: Number(rec.createdAt || Date.now()),
  };
}

export async function updateUserProfile(
  phone: string,
  patch: Partial<OrbitUser>
): Promise<boolean> {
  const digits = normalizePhoneDigits(phone);
  if (digits.length !== 11) return false;
  const clean: Record<string, unknown> = { updatedAt: Date.now() };
  if (patch.name !== undefined) clean.name = patch.name.trim().slice(0, 80);
  if (patch.bio !== undefined) clean.bio = patch.bio.trim().slice(0, 280);
  if (patch.country !== undefined) clean.country = patch.country;
  if (patch.dialCode !== undefined) clean.dialCode = patch.dialCode;
  if (patch.gender !== undefined) clean.gender = patch.gender;
  if (patch.isAdmin !== undefined) clean.isAdmin = Boolean(patch.isAdmin);
  if (patch.avatarUrl !== undefined && patch.avatarUrl.length < 300000) {
    clean.avatarUrl = patch.avatarUrl;
  }

  await update(ref(rtdb, `orbit/users/${digits}`), clean);
  await update(ref(rtdb, `orbit/usersByPhone/${digits}`), clean);
  setDoc(doc(firestore, "users", digits), clean, { merge: true }).catch(() => {});
  return true;
}

export async function deleteAccountForever(phone: string): Promise<void> {
  const digits = normalizePhoneDigits(phone);
  if (digits.length !== 11) return;
  await Promise.all([
    remove(ref(rtdb, `orbit/users/${digits}`)),
    remove(ref(rtdb, `orbit/usersByPhone/${digits}`)),
    remove(ref(rtdb, `orbit/bans/${digits}`)),
    remove(ref(rtdb, `orbit/stories/${digits}`)),
    remove(ref(rtdb, `orbit/presence/${digits}`)),
  ]);
  deleteDoc(doc(firestore, "users", digits)).catch(() => {});
}

/* -------------------- Presence -------------------- */
export function startPresenceHeartbeat(phone: string): Unsubscribe {
  const digits = normalizePhoneDigits(phone);
  if (digits.length !== 11) return () => {};
  const pRef = ref(rtdb, `orbit/presence/${digits}`);
  const connRef = ref(rtdb, ".info/connected");
  return onValue(connRef, (snap) => {
    if (snap.val() === true) {
      onDisconnect(pRef)
        .set({ online: false, lastSeen: serverTimestamp() })
        .catch(() => {});
      set(pRef, { online: true, lastSeen: Date.now() }).catch(() => {});
    }
  });
}

export function subscribePresence(
  onUpdate: (map: Record<string, { online: boolean; lastSeen: number }>) => void
): Unsubscribe {
  return onValue(
    ref(rtdb, "orbit/presence"),
    (snap) => {
      onUpdate((snap.val() as Record<string, { online: boolean; lastSeen: number }>) || {});
    },
    () => {}
  );
}

/* -------------------- Direct Messages & Voice Notes -------------------- */
export async function sendDirectMessage(
  fromUser: OrbitUser,
  toPhone: string,
  msg: ChatMessage
): Promise<{ ok: boolean; error?: string }> {
  const fromDigits = normalizePhoneDigits(fromUser.phone);
  const toDigits = normalizePhoneDigits(toPhone);
  if (fromDigits.length !== 11 || toDigits.length !== 11) {
    return { ok: false, error: "Invalid phone number." };
  }

  // CRITICAL FIX: Preserve BOTH audioUrl and mediaUrl and allow up to 950KB
  // so compressed Opus/WebM voice messages actually reach the recipient!
  const safeAudio = msg.audioUrl && msg.audioUrl.length < 950000 ? msg.audioUrl : "";
  const safeMedia = msg.mediaUrl && msg.mediaUrl.length < 950000 ? msg.mediaUrl : safeAudio;

  if (msg.kind === "voice" && !safeAudio) {
    return { ok: false, error: "Voice note is too large to send. Please keep recordings under ~60 seconds." };
  }

  const pk = pairKey(fromDigits, toDigits);
  const payload: Record<string, unknown> = {
    id: msg.id,
    fromPhone: fromDigits,
    fromName: fromUser.name || fromDigits,
    fromAvatar: (fromUser.avatarUrl || "").slice(0, 220000),
    toPhone: toDigits,
    kind: msg.kind || "text",
    intent: msg.intent || "normal",
    text: String(msg.text || "").slice(0, 4000),
    mediaUrl: safeMedia,
    audioUrl: safeAudio,
    fileName: msg.fileName || "",
    fileSize: msg.fileSize || 0,
    durationSec: msg.durationSec || 0,
    callMode: msg.callMode || "",
    callStatus: msg.callStatus || "",
    replyTo: msg.replyTo || null,
    forwarded: Boolean(msg.forwarded),
    createdAt: msg.createdAt || Date.now(),
  };

  try {
    await set(ref(rtdb, `orbit/dm/${pk}/messages/${msg.id}`), payload);
    if (toDigits !== fromDigits) {
      await set(ref(rtdb, `orbit/inbox/${toDigits}/${msg.id}`), payload);
    }
    return { ok: true };
  } catch (err) {
    return { ok: false, error: formatDbError(err) };
  }
}

export async function deleteRemoteMessage(
  phoneA: string,
  phoneB: string,
  msgId: string
): Promise<void> {
  const pk = pairKey(phoneA, phoneB);
  await update(ref(rtdb, `orbit/dm/${pk}/messages/${msgId}`), {
    deleted: true,
    text: "This message was deleted",
    mediaUrl: "",
    audioUrl: "",
  }).catch(() => {});
}

export function subscribeInbox(
  myPhone: string,
  onIncoming: (msg: ChatMessage) => void
): Unsubscribe {
  const digits = normalizePhoneDigits(myPhone);
  if (digits.length !== 11) return () => {};
  const inboxRef = ref(rtdb, `orbit/inbox/${digits}`);
  return onValue(
    inboxRef,
    (snap) => {
      if (!snap.exists()) return;
      const obj = snap.val() as Record<string, ChatMessage>;
      Object.values(obj).forEach((m) => {
        if (m && m.id && m.fromPhone) {
          onIncoming({
            ...m,
            mediaUrl: m.mediaUrl || m.audioUrl || "",
            audioUrl: m.audioUrl || (m.kind === "voice" ? m.mediaUrl : "") || "",
          });
        }
      });
    },
    () => {}
  );
}

export async function ackInboxMessage(myPhone: string, msgId: string): Promise<void> {
  const digits = normalizePhoneDigits(myPhone);
  if (digits.length !== 11 || !msgId) return;
  await remove(ref(rtdb, `orbit/inbox/${digits}/${msgId}`)).catch(() => {});
}

export async function fetchAllPublicUsers(): Promise<OrbitUser[]> {
  try {
    const snap = await get(ref(rtdb, "orbit/usersByPhone"));
    if (!snap.exists()) return [];
    const data = snap.val() as Record<string, OrbitUser>;
    return Object.entries(data)
      .filter(([k, v]) => k.length === 11 && v && v.name)
      .map(([phone, v]) => ({
        id: `u_${phone}`,
        phone,
        name: v.name || phone,
        gender: v.gender || "",
        country: v.country || "Pakistan",
        dialCode: v.dialCode || "+92",
        bio: v.bio || "",
        avatarUrl: v.avatarUrl || "",
        isAdmin: Boolean(v.isAdmin),
        createdAt: v.createdAt || 0,
      }));
  } catch {
    return [];
  }
}

/* -------------------- Stories & Story Comments -------------------- */
export function subscribeStories(onUpdate: (stories: StoryItem[]) => void): Unsubscribe {
  return onValue(
    ref(rtdb, "orbit/stories"),
    (snap) => {
      if (!snap.exists()) {
        onUpdate([]);
        return;
      }
      const now = Date.now();
      const all = snap.val() as Record<string, Record<string, StoryItem>>;
      const list: StoryItem[] = [];
      Object.entries(all).forEach(([ownerPhone, bucket]) => {
        if (!bucket || typeof bucket !== "object") return;
        Object.entries(bucket).forEach(([sid, item]) => {
          if (item && item.expiresAt > now) {
            list.push({ ...item, id: sid, ownerPhone });
          }
        });
      });
      list.sort((a, b) => b.createdAt - a.createdAt);
      onUpdate(list);
    },
    () => {}
  );
}

export async function publishStory(
  user: OrbitUser,
  input: { kind: "text" | "image"; text: string; mediaUrl?: string; bgColor: string }
): Promise<{ ok: boolean; error?: string }> {
  const digits = normalizePhoneDigits(user.phone);
  const storyId = uid("st");
  const now = Date.now();
  const payload: StoryItem = {
    id: storyId,
    ownerPhone: digits,
    ownerName: user.name || digits,
    ownerAvatar: (user.avatarUrl || "").slice(0, 180000),
    kind: input.kind,
    text: input.text.trim().slice(0, 600),
    mediaUrl: input.mediaUrl && input.mediaUrl.length < 700000 ? input.mediaUrl : "",
    bgColor: input.bgColor,
    createdAt: now,
    expiresAt: now + 24 * 60 * 60 * 1000,
  };
  try {
    await set(ref(rtdb, `orbit/stories/${digits}/${storyId}`), payload);
    return { ok: true };
  } catch (err) {
    return { ok: false, error: formatDbError(err) };
  }
}

export async function deleteStory(ownerPhone: string, storyId: string): Promise<void> {
  const digits = normalizePhoneDigits(ownerPhone);
  await remove(ref(rtdb, `orbit/stories/${digits}/${storyId}`)).catch(() => {});
  await remove(ref(rtdb, `orbit/storyComments/${digits}/${storyId}`)).catch(() => {});
}

export function subscribeStoryComments(
  ownerPhone: string,
  storyId: string,
  onUpdate: (comments: StoryComment[]) => void
): Unsubscribe {
  const digits = normalizePhoneDigits(ownerPhone);
  return onValue(
    ref(rtdb, `orbit/storyComments/${digits}/${storyId}`),
    (snap) => {
      if (!snap.exists()) return onUpdate([]);
      const val = snap.val() as Record<string, StoryComment>;
      const list = Object.values(val)
        .filter((c) => c && c.text)
        .sort((a, b) => a.createdAt - b.createdAt);
      onUpdate(list);
    },
    () => {}
  );
}

export async function addStoryComment(
  user: OrbitUser,
  ownerPhone: string,
  storyId: string,
  text: string
): Promise<{ ok: boolean; error?: string }> {
  const clean = text.trim().slice(0, 400);
  if (!clean) return { ok: false, error: "Comment cannot be empty." };
  const ownerDigits = normalizePhoneDigits(ownerPhone);
  const cid = uid("sc");
  const payload: StoryComment = {
    id: cid,
    storyId,
    authorPhone: normalizePhoneDigits(user.phone),
    authorName: user.name || user.phone,
    authorAvatar: (user.avatarUrl || "").slice(0, 120000),
    text: clean,
    createdAt: Date.now(),
  };
  try {
    await set(ref(rtdb, `orbit/storyComments/${ownerDigits}/${storyId}/${cid}`), payload);
    return { ok: true };
  } catch (err) {
    return { ok: false, error: formatDbError(err) };
  }
}

/* -------------------- Channels -------------------- */
export function subscribeChannels(onUpdate: (channels: ChannelInfo[]) => void): Unsubscribe {
  return onValue(
    ref(rtdb, "orbit/channels"),
    (snap) => {
      if (!snap.exists()) return onUpdate([]);
      const raw = snap.val() as Record<string, ChannelInfo>;
      const list = Object.entries(raw)
        .filter(([, c]) => c && c.name)
        .map(([id, c]) => ({ ...c, id }))
        .sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
      onUpdate(list);
    },
    () => {}
  );
}

export async function createChannel(
  owner: OrbitUser,
  name: string,
  description: string
): Promise<{ ok: boolean; channel?: ChannelInfo; error?: string }> {
  const id = uid("ch");
  const info: ChannelInfo = {
    id,
    name: name.trim().slice(0, 60),
    description: description.trim().slice(0, 240),
    ownerPhone: normalizePhoneDigits(owner.phone),
    ownerName: owner.name || owner.phone,
    createdAt: Date.now(),
  };
  try {
    await set(ref(rtdb, `orbit/channels/${id}`), info);
    await set(ref(rtdb, `orbit/channelFollows/${id}/${info.ownerPhone}`), true);
    return { ok: true, channel: info };
  } catch (err) {
    return { ok: false, error: formatDbError(err) };
  }
}

export function subscribeChannelPosts(
  channelId: string,
  onUpdate: (posts: ChannelPost[]) => void
): Unsubscribe {
  return onValue(
    ref(rtdb, `orbit/channelPosts/${channelId}`),
    (snap) => {
      if (!snap.exists()) return onUpdate([]);
      const raw = snap.val() as Record<string, ChannelPost>;
      const list = Object.values(raw)
        .filter((p) => p && p.text)
        .sort((a, b) => a.createdAt - b.createdAt);
      onUpdate(list);
    },
    () => {}
  );
}

export async function publishChannelPost(
  owner: OrbitUser,
  channelId: string,
  text: string
): Promise<{ ok: boolean; error?: string }> {
  const id = uid("cp");
  const post: ChannelPost = {
    id,
    channelId,
    authorPhone: normalizePhoneDigits(owner.phone),
    authorName: owner.name || owner.phone,
    text: text.trim().slice(0, 2000),
    createdAt: Date.now(),
  };
  try {
    await set(ref(rtdb, `orbit/channelPosts/${channelId}/${id}`), post);
    return { ok: true };
  } catch (err) {
    return { ok: false, error: formatDbError(err) };
  }
}

export async function toggleChannelFollow(
  channelId: string,
  phone: string,
  follow: boolean
): Promise<void> {
  const digits = normalizePhoneDigits(phone);
  if (follow) {
    await set(ref(rtdb, `orbit/channelFollows/${channelId}/${digits}`), true);
  } else {
    await remove(ref(rtdb, `orbit/channelFollows/${channelId}/${digits}`));
  }
}

/* -------------------- Bugs & Feedback -------------------- */
export async function submitFeedback(
  entry: Omit<FeedbackEntry, "id" | "status" | "createdAt">
): Promise<{ ok: boolean; error?: string; storedIn?: string }> {
  const id = uid("fb");
  const record: FeedbackEntry = {
    ...entry,
    id,
    status: "open",
    createdAt: Date.now(),
    screenshotUrl:
      entry.screenshotUrl && entry.screenshotUrl.length < 750000
        ? entry.screenshotUrl
        : undefined,
  };

  let rtdbOk = false;
  let fsOk = false;
  let lastErr: unknown = null;

  try {
    await set(ref(rtdb, `orbit/feedback/${id}`), JSON.parse(JSON.stringify(record)));
    rtdbOk = true;
  } catch (err) {
    lastErr = err;
  }

  try {
    await setDoc(doc(firestore, "feedback", id), JSON.parse(JSON.stringify(record)));
    fsOk = true;
  } catch (err) {
    lastErr = lastErr || err;
  }

  if (rtdbOk || fsOk) {
    return {
      ok: true,
      storedIn: rtdbOk && fsOk ? "RTDB + Firestore" : rtdbOk ? "RTDB" : "Firestore",
    };
  }

  return {
    ok: false,
    error: isPermissionError(lastErr)
      ? "Database rules are currently locked for orbit-68435. Saved locally until rules are updated."
      : formatDbError(lastErr),
  };
}

export async function fetchAllFeedback(): Promise<FeedbackEntry[]> {
  const byId = new Map<string, FeedbackEntry>();
  try {
    const snap = await get(ref(rtdb, "orbit/feedback"));
    if (snap.exists()) {
      const val = snap.val() as Record<string, FeedbackEntry>;
      Object.values(val).forEach((item) => {
        if (item && item.id) byId.set(item.id, item);
      });
    }
  } catch {}

  try {
    const q = await getDocs(collection(firestore, "feedback"));
    q.forEach((d) => {
      const item = d.data() as FeedbackEntry;
      if (item && item.id && !byId.has(item.id)) byId.set(item.id, item);
    });
  } catch {}

  return Array.from(byId.values()).sort((a, b) => b.createdAt - a.createdAt);
}

export async function updateFeedbackStatus(id: string, status: "open" | "resolved"): Promise<void> {
  await update(ref(rtdb, `orbit/feedback/${id}`), { status }).catch(() => {});
  await updateDoc(doc(firestore, "feedback", id), { status }).catch(() => {});
}

export async function deleteFeedbackEntry(id: string): Promise<void> {
  await remove(ref(rtdb, `orbit/feedback/${id}`)).catch(() => {});
  await deleteDoc(doc(firestore, "feedback", id)).catch(() => {});
}

/* -------------------- Admin & Announcements -------------------- */
export async function logAdminAction(
  admin: OrbitUser,
  action: string,
  target: string,
  detail = ""
): Promise<void> {
  const entry: AdminLogEntry = {
    admin: admin.phone,
    adminName: admin.name || admin.phone,
    action,
    target,
    detail,
    t: Date.now(),
  };
  await push(ref(rtdb, "orbit/adminLog"), entry).catch(() => {});
}

export async function fetchAdminSnapshot(): Promise<{
  users: OrbitUser[];
  bans: Record<string, AdminBanRecord>;
  logs: AdminLogEntry[];
  storyCount: number;
  channelCount: number;
  feedback: FeedbackEntry[];
}> {
  let users: OrbitUser[] = [];
  let bans: Record<string, AdminBanRecord> = {};
  let logs: AdminLogEntry[] = [];
  let storyCount = 0;
  let channelCount = 0;

  try {
    const snap = await get(ref(rtdb, "orbit/users"));
    if (snap.exists()) {
      const raw = snap.val() as Record<string, OrbitUser>;
      users = Object.entries(raw)
        .filter(([, u]) => u && u.phone)
        .map(([k, u]) => ({ ...u, phone: u.phone || k, id: u.id || `u_${k}` }))
        .sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
    }
  } catch {}

  try {
    const bSnap = await get(ref(rtdb, "orbit/bans"));
    if (bSnap.exists()) bans = bSnap.val() || {};
  } catch {}

  try {
    const lSnap = await get(ref(rtdb, "orbit/adminLog"));
    if (lSnap.exists()) {
      const raw = lSnap.val() as Record<string, AdminLogEntry>;
      logs = Object.entries(raw)
        .map(([id, v]) => ({ ...v, id }))
        .sort((a, b) => (b.t || 0) - (a.t || 0))
        .slice(0, 120);
    }
  } catch {}

  try {
    const sSnap = await get(ref(rtdb, "orbit/stories"));
    if (sSnap.exists()) {
      const all = sSnap.val() as Record<string, Record<string, StoryItem>>;
      const now = Date.now();
      Object.values(all).forEach((bucket) => {
        if (bucket && typeof bucket === "object") {
          storyCount += Object.values(bucket).filter((s) => s && s.expiresAt > now).length;
        }
      });
    }
  } catch {}

  try {
    const cSnap = await get(ref(rtdb, "orbit/channels"));
    if (cSnap.exists()) channelCount = Object.keys(cSnap.val() || {}).length;
  } catch {}

  const feedback = await fetchAllFeedback();

  return { users, bans, logs, storyCount, channelCount, feedback };
}

export async function adminBanUser(
  admin: OrbitUser,
  targetPhone: string,
  hours: number,
  reason = ""
): Promise<void> {
  const digits = normalizePhoneDigits(targetPhone);
  const until = hours <= 0 ? Date.now() + 1000 * 60 * 60 * 24 * 36500 : Date.now() + hours * 3600000;
  await set(ref(rtdb, `orbit/bans/${digits}`), {
    until,
    reason: reason.trim().slice(0, 200),
    by: admin.phone,
    t: Date.now(),
  });
  await logAdminAction(admin, hours <= 0 ? "BAN_PERM" : `BAN_${hours}H`, digits, reason);
}

export async function adminUnbanUser(admin: OrbitUser, targetPhone: string): Promise<void> {
  const digits = normalizePhoneDigits(targetPhone);
  await remove(ref(rtdb, `orbit/bans/${digits}`));
  await logAdminAction(admin, "UNBAN", digits);
}

export async function adminDeleteUser(admin: OrbitUser, targetPhone: string): Promise<void> {
  const digits = normalizePhoneDigits(targetPhone);
  await deleteAccountForever(digits);
  await logAdminAction(admin, "DELETE_USER", digits);
}

export async function adminLoginAs(targetPhone: string): Promise<OrbitUser | null> {
  const rec = await lookupUserByPhone(targetPhone);
  if (!rec) return null;
  return {
    id: String(rec.id || `u_${targetPhone}`),
    phone: String(rec.phone || targetPhone),
    name: String(rec.name || targetPhone),
    gender: String(rec.gender || ""),
    country: String(rec.country || "Pakistan"),
    dialCode: String(rec.dialCode || "+92"),
    bio: String(rec.bio || ""),
    avatarUrl: String(rec.avatarUrl || ""),
    isAdmin: Boolean(rec.isAdmin),
    createdAt: Number(rec.createdAt || Date.now()),
  };
}

export async function publishAnnouncement(
  admin: OrbitUser,
  text: string
): Promise<AnnouncementBanner> {
  const banner: AnnouncementBanner = {
    id: uid("ann"),
    text: text.trim().slice(0, 320),
    byName: admin.name || "Admin",
    createdAt: Date.now(),
  };
  await set(ref(rtdb, "orbit/announcement"), banner);
  await logAdminAction(admin, "BROADCAST", "ALL_USERS", banner.text);
  return banner;
}

export async function clearAnnouncement(admin: OrbitUser): Promise<void> {
  await remove(ref(rtdb, "orbit/announcement"));
  await logAdminAction(admin, "CLEAR_BROADCAST", "ALL_USERS");
}

export function subscribeAnnouncement(
  onUpdate: (banner: AnnouncementBanner | null) => void
): Unsubscribe {
  return onValue(
    ref(rtdb, "orbit/announcement"),
    (snap) => {
      onUpdate(snap.exists() ? (snap.val() as AnnouncementBanner) : null);
    },
    () => {}
  );
}
