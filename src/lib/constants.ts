import type { CountryOption, MessageIntent } from "../types/orbit";

export const ORBIT_LOGO = "/assets/aistudio/logo_1cf15477.png";

export const COUNTRIES: CountryOption[] = [
  { name: "Pakistan", code: "+92", iso: "PK", search: "pak lahore karachi islamabad" },
  { name: "India", code: "+91", iso: "IN", search: "ind delhi mumbai" },
  { name: "United States", code: "+1", iso: "US", search: "usa america" },
  { name: "United Kingdom", code: "+44", iso: "GB", search: "uk britain london england" },
  { name: "United Arab Emirates", code: "+971", iso: "AE", search: "uae dubai abudhabi" },
  { name: "Saudi Arabia", code: "+966", iso: "SA", search: "ksa riyadh jeddah makkah" },
  { name: "Canada", code: "+1", iso: "CA", search: "can toronto" },
  { name: "Australia", code: "+61", iso: "AU", search: "aus sydney" },
  { name: "Germany", code: "+49", iso: "DE", search: "deu berlin" },
  { name: "Turkey", code: "+90", iso: "TR", search: "turkiye istanbul" },
  { name: "Bangladesh", code: "+880", iso: "BD", search: "bd dhaka" },
  { name: "Afghanistan", code: "+93", iso: "AF", search: "afg kabul" },
  { name: "Iran", code: "+98", iso: "IR", search: "tehran" },
  { name: "Qatar", code: "+974", iso: "QA", search: "doha" },
  { name: "Oman", code: "+968", iso: "OM", search: "muscat" },
  { name: "Kuwait", code: "+965", iso: "KW" },
  { name: "Bahrain", code: "+973", iso: "BH" },
  { name: "Malaysia", code: "+60", iso: "MY", search: "kuala lumpur" },
  { name: "Indonesia", code: "+62", iso: "ID", search: "jakarta" },
  { name: "Singapore", code: "+65", iso: "SG" },
  { name: "Egypt", code: "+20", iso: "EG", search: "cairo" },
  { name: "Jordan", code: "+962", iso: "JO" },
  { name: "Morocco", code: "+212", iso: "MA" },
  { name: "Nigeria", code: "+234", iso: "NG", search: "lagos" },
  { name: "South Africa", code: "+27", iso: "ZA" },
  { name: "France", code: "+33", iso: "FR", search: "paris" },
  { name: "Italy", code: "+39", iso: "IT", search: "rome" },
  { name: "Spain", code: "+34", iso: "ES", search: "madrid" },
  { name: "Netherlands", code: "+31", iso: "NL", search: "holland amsterdam" },
  { name: "Switzerland", code: "+41", iso: "CH" },
  { name: "Sweden", code: "+46", iso: "SE" },
  { name: "Norway", code: "+47", iso: "NO" },
  { name: "Hungary", code: "+36", iso: "HU", search: "budapest" },
  { name: "Poland", code: "+48", iso: "PL" },
  { name: "Russia", code: "+7", iso: "RU" },
  { name: "China", code: "+86", iso: "CN", search: "beijing" },
  { name: "Japan", code: "+81", iso: "JP", search: "tokyo" },
  { name: "South Korea", code: "+82", iso: "KR", search: "seoul" },
  { name: "Philippines", code: "+63", iso: "PH", search: "manila" },
  { name: "Thailand", code: "+66", iso: "TH", search: "bangkok" },
  { name: "Brazil", code: "+55", iso: "BR" },
  { name: "Mexico", code: "+52", iso: "MX" },
  { name: "New Zealand", code: "+64", iso: "NZ" },
  { name: "Ireland", code: "+353", iso: "IE" },
];

export const ACCENTS = [
  { id: "orange", label: "Orbit Orange", hex: "#ea580c", hover: "#c2410c", soft: "#fff7ed" },
  { id: "teal", label: "Calm Teal", hex: "#0f766e", hover: "#115e59", soft: "#f0fdfa" },
  { id: "blue", label: "Cobalt", hex: "#2563eb", hover: "#1d4ed8", soft: "#eff6ff" },
  { id: "emerald", label: "Emerald", hex: "#059669", hover: "#047857", soft: "#ecfdf5" },
  { id: "indigo", label: "Indigo", hex: "#4f46e5", hover: "#4338ca", soft: "#eef2ff" },
  { id: "rose", label: "Rose", hex: "#e11d48", hover: "#be123c", soft: "#fff1f2" },
  { id: "amber", label: "Amber", hex: "#d97706", hover: "#b45309", soft: "#fffbeb" },
  { id: "slate", label: "Graphite", hex: "#334155", hover: "#1e293b", soft: "#f1f5f9" },
];

export const BUBBLE_PALETTES = [
  { id: "orbit", label: "Orbit Orange", outBg: "#ea580c", outText: "#ffffff" },
  { id: "teal", label: "Deep Teal", outBg: "#0f766e", outText: "#ffffff" },
  { id: "sky", label: "Sky Blue", outBg: "#0284c7", outText: "#ffffff" },
  { id: "emerald", label: "Fresh Mint", outBg: "#059669", outText: "#ffffff" },
  { id: "rose", label: "Rose Gold", outBg: "#be123c", outText: "#ffffff" },
  { id: "indigo", label: "Night Violet", outBg: "#4338ca", outText: "#ffffff" },
  { id: "slate", label: "Obsidian", outBg: "#1e293b", outText: "#ffffff" },
  { id: "amber", label: "Warm Amber", outBg: "#b45309", outText: "#ffffff" },
];

export const WALLPAPERS = [
  { id: "dawn", label: "Warm Dawn", light: "radial-gradient(at 15% 15%, rgba(251,146,60,0.12), transparent 55%), radial-gradient(at 85% 85%, rgba(15,118,110,0.10), transparent 55%), #f8f6f4", dark: "radial-gradient(at 15% 15%, rgba(234,88,12,0.12), transparent 50%), radial-gradient(at 85% 85%, rgba(15,118,110,0.12), transparent 50%), #0e131b" },
  { id: "clean", label: "Clean Paper", light: "#f4f5f7", dark: "#0f141c" },
  { id: "mint", label: "Fresh Mint", light: "linear-gradient(135deg, #ecfdf5 0%, #f0fdfa 100%)", dark: "linear-gradient(135deg, #0b1f1a 0%, #0d191e 100%)" },
  { id: "ocean", label: "Calm Ocean", light: "linear-gradient(135deg, #eff6ff 0%, #ecfeff 100%)", dark: "linear-gradient(135deg, #0c1624 0%, #0b1b22 100%)" },
  { id: "peach", label: "Soft Peach", light: "linear-gradient(135deg, #fff7ed 0%, #fef2f2 100%)", dark: "linear-gradient(135deg, #1e1310 0%, #1a1114 100%)" },
  { id: "blush", label: "Rose Blush", light: "linear-gradient(135deg, #fff1f2 0%, #fdf2f8 100%)", dark: "linear-gradient(135deg, #1f1116 0%, #1a1019 100%)" },
  { id: "coffee", label: "Coffee Cream", light: "linear-gradient(135deg, #faf6f1 0%, #efe7dc 100%)", dark: "linear-gradient(135deg, #181410 0%, #120f0c 100%)" },
  { id: "midnight", label: "Royal Velvet", light: "linear-gradient(135deg, #eef2ff 0%, #f5f3ff 100%)", dark: "linear-gradient(135deg, #111322 0%, #161026 100%)" },
];

export const STORY_BACKGROUNDS = [
  "linear-gradient(135deg, #ea580c 0%, #c2410c 100%)",
  "linear-gradient(135deg, #0f766e 0%, #0d9488 100%)",
  "linear-gradient(135deg, #1e293b 0%, #0f172a 100%)",
  "linear-gradient(135deg, #2563eb 0%, #1d4ed8 100%)",
  "linear-gradient(135deg, #be123c 0%, #e11d48 100%)",
  "linear-gradient(135deg, #4338ca 0%, #6366f1 100%)",
];

export const MESSAGE_INTENTS: { id: MessageIntent; label: string; badge: string }[] = [
  { id: "normal", label: "Normal", badge: "" },
  { id: "question", label: "Question", badge: "Question" },
  { id: "decision", label: "Decision", badge: "Decision" },
  { id: "urgent", label: "Urgent", badge: "Urgent" },
];

export const QUICK_EMOJIS = ["👍", "❤️", "😂", "😮", "😢", "🙏", "🔥", "👏", "🎉", "✅", "😍", "🤝"];

export const CHAT_LIST_TAGS = ["Work", "Family", "Friends", "Important", "Clients"];

export const RTDB_RULES_SNIPPET = `{
  "rules": {
    "orbit_health": {
      ".read": true,
      ".write": false
    },
    "orbit": {
      ".read": true,
      ".write": true,
      "users": {
        ".indexOn": ["phone", "createdAt"]
      },
      "usersByPhone": {
        ".indexOn": ["name", "country"]
      },
      "feedback": {
        ".indexOn": ["createdAt", "type", "status"]
      },
      "channels": {
        ".indexOn": ["createdAt"]
      },
      "adminLog": {
        ".indexOn": ["t"]
      }
    }
  }
}`;

export const FIRESTORE_RULES_SNIPPET = `rules_version = '2';
service cloud.firestore {
  match /databases/{database}/documents {
    match /orbit_health/{docId} {
      allow read: if true;
      allow write: if false;
    }
    match /feedback/{docId} {
      allow read, create, update, delete: if true;
    }
    match /users/{docId} {
      allow read, write: if true;
    }
    match /announcements/{docId} {
      allow read, write: if true;
    }
  }
}`;
