export type ThemeMode = "light" | "dark" | "system";
export type NavView = "chats" | "calls" | "moments" | "media" | "starred" | "channels" | "stories" | "profile";
export type ChatFilter = "all" | "private" | "groups" | "favs" | "unread" | "archived";
export type MessageIntent = "normal" | "question" | "decision" | "urgent";
export type MessageKind = "text" | "voice" | "image" | "file" | "call" | "system";

export interface CountryOption {
  name: string;
  code: string;
  iso: string;
  search?: string;
}

export interface OrbitUser {
  id: string;
  phone: string;
  name: string;
  gender?: string;
  country: string;
  dialCode: string;
  bio?: string;
  avatarUrl?: string;
  isAdmin?: boolean;
  createdAt: number;
  updatedAt?: number;
}

export interface ReplyPreview {
  id: string;
  senderName: string;
  text: string;
  kind?: MessageKind;
}

export interface ChatMessage {
  id: string;
  chatId?: string;
  fromPhone: string;
  fromName: string;
  fromAvatar?: string;
  toPhone?: string;
  kind: MessageKind;
  intent: MessageIntent;
  text: string;
  mediaUrl?: string;
  audioUrl?: string;
  fileName?: string;
  fileSize?: number;
  durationSec?: number;
  callMode?: "voice" | "video";
  callStatus?: "done" | "missed" | "rejected" | "noanswer";
  replyTo?: ReplyPreview | null;
  reactions?: Record<string, string[]>;
  starred?: boolean;
  deleted?: boolean;
  edited?: boolean;
  forwarded?: boolean;
  status?: "sending" | "sent" | "delivered" | "read" | "failed";
  createdAt: number;
}

export interface ChatThread {
  id: string;
  type: "private" | "group";
  title: string;
  phone?: string;
  avatarUrl?: string;
  country?: string;
  bio?: string;
  memberPhones: string[];
  messages: ChatMessage[];
  pinned?: boolean;
  archived?: boolean;
  favorite?: boolean;
  muted?: boolean;
  unreadCount: number;
  closed?: boolean;
  listTag?: string;
  lastUpdated: number;
  draft?: string;
}

export interface StoryComment {
  id: string;
  storyId: string;
  authorPhone: string;
  authorName: string;
  authorAvatar?: string;
  text: string;
  createdAt: number;
}

export interface StoryItem {
  id: string;
  ownerPhone: string;
  ownerName: string;
  ownerAvatar?: string;
  kind: "text" | "image";
  text: string;
  mediaUrl?: string;
  bgColor: string;
  createdAt: number;
  expiresAt: number;
  viewers?: Record<string, boolean>;
}

export interface ChannelInfo {
  id: string;
  name: string;
  description: string;
  ownerPhone: string;
  ownerName: string;
  avatarUrl?: string;
  createdAt: number;
  followerCount?: number;
}

export interface ChannelPost {
  id: string;
  channelId: string;
  authorPhone: string;
  authorName: string;
  text: string;
  mediaUrl?: string;
  createdAt: number;
}

export interface CallLogEntry {
  id: string;
  peerPhone: string;
  peerName: string;
  peerAvatar?: string;
  mode: "voice" | "video";
  direction: "in" | "out";
  status: "done" | "missed" | "rejected" | "noanswer";
  durationSec: number;
  createdAt: number;
}

export interface IncomingCallSignal {
  callId: string;
  fromPhone: string;
  fromName: string;
  fromAvatar?: string;
  toPhone: string;
  mode: "voice" | "video";
  status: "ringing" | "accepted" | "rejected" | "ended" | "busy";
  createdAt: number;
}

export interface SpaceItem {
  id: string;
  name: string;
  description: string;
  items: string[];
  createdAt: number;
}

export interface FeedbackEntry {
  id: string;
  type: "bug" | "feedback";
  title?: string;
  description?: string;
  rating?: number;
  comment?: string;
  email?: string;
  screenshotUrl?: string;
  userPhone?: string;
  userName?: string;
  status: "open" | "resolved";
  createdAt: number;
}

export interface AdminBanRecord {
  until: number; // 0 or huge number for permanent
  reason?: string;
  by: string;
  t: number;
}

export interface AdminLogEntry {
  id?: string;
  admin: string;
  adminName: string;
  action: string;
  target: string;
  detail?: string;
  t: number;
}

export interface AnnouncementBanner {
  id: string;
  text: string;
  byName: string;
  createdAt: number;
}

export interface ChatLookPrefs {
  theme: ThemeMode;
  accentId: string;
  wallpaperId: string;
  customWallpaperUrl?: string;
  bubbleId: string;
}

export interface DbHealthState {
  rtdbStatus: "checking" | "ok" | "permission_denied" | "error";
  rtdbMessage: string;
  firestoreStatus: "checking" | "ok" | "permission_denied" | "error";
  firestoreMessage: string;
  checkedAt: number;
}
