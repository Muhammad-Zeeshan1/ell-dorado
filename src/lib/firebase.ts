import { initializeApp, getApps, getApp } from "firebase/app";
import { getDatabase, ref, get } from "firebase/database";
import { getFirestore, doc, getDoc } from "firebase/firestore";
import type { DbHealthState } from "../types/orbit";

/**
 * New Orbit Firebase project credentials (orbit-68435).
 * Both Cloud Firestore and Realtime Database (Singapore asia-southeast1) are enabled.
 */
export const firebaseConfig = {
  apiKey: "AIzaSyBztZTxd67ojmiKUPWOwLzkrcIdk5MRk8Y",
  authDomain: "orbit-68435.firebaseapp.com",
  databaseURL: "https://orbit-68435-default-rtdb.asia-southeast1.firebasedatabase.app",
  projectId: "orbit-68435",
  storageBucket: "orbit-68435.firebasestorage.app",
  messagingSenderId: "419319602951",
  appId: "1:419319602951:web:4c0e69f73f168e83d5efa2",
};

export const firebaseApp = getApps().length ? getApp() : initializeApp(firebaseConfig);
export const rtdb = getDatabase(firebaseApp);
export const firestore = getFirestore(firebaseApp);

export const RTDB_BASE_URL = firebaseConfig.databaseURL.replace(/\/+$/, "");

export function isPermissionError(err: unknown): boolean {
  const msg = String((err as { message?: string; code?: string })?.message || err || "").toLowerCase();
  const code = String((err as { code?: string })?.code || "").toLowerCase();
  return (
    code.includes("permission-denied") ||
    code.includes("permission_denied") ||
    msg.includes("permission denied") ||
    msg.includes("permission_denied") ||
    msg.includes("missing or insufficient permissions") ||
    msg.includes("unauthorized") ||
    msg.includes("401")
  );
}

export function formatDbError(err: unknown): string {
  if (isPermissionError(err)) {
    return "Database rules are locked (Permission denied). Update Firebase Realtime Database & Firestore rules for project orbit-68435.";
  }
  return String((err as { message?: string })?.message || "Database connection error.");
}

export async function runDatabaseHealthCheck(): Promise<DbHealthState> {
  let rtdbStatus: DbHealthState["rtdbStatus"] = "checking";
  let rtdbMessage = "";
  let firestoreStatus: DbHealthState["firestoreStatus"] = "checking";
  let firestoreMessage = "";

  // Test Realtime Database read
  try {
    await get(ref(rtdb, "orbit_health"));
    rtdbStatus = "ok";
    rtdbMessage = "Realtime Database connected and readable.";
  } catch (err) {
    if (isPermissionError(err)) {
      rtdbStatus = "permission_denied";
      rtdbMessage = "Locked: Realtime Database rules currently block read/write (.read: false, .write: false).";
    } else {
      rtdbStatus = "error";
      rtdbMessage = formatDbError(err);
    }
  }

  // Test Firestore read
  try {
    await getDoc(doc(firestore, "orbit_health", "ping"));
    firestoreStatus = "ok";
    firestoreMessage = "Cloud Firestore connected and readable.";
  } catch (err) {
    if (isPermissionError(err)) {
      firestoreStatus = "permission_denied";
      firestoreMessage = "Locked: Firestore rules currently block read/write (allow read, write: if false;).";
    } else {
      firestoreStatus = "error";
      firestoreMessage = formatDbError(err);
    }
  }

  return {
    rtdbStatus,
    rtdbMessage,
    firestoreStatus,
    firestoreMessage,
    checkedAt: Date.now(),
  };
}
