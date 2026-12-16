import { initializeApp, getApps, type FirebaseApp } from "firebase/app";
import { connectAuthEmulator, getAuth, type Auth } from "firebase/auth";
import { connectFirestoreEmulator, getFirestore, type Firestore } from "firebase/firestore";
import { connectStorageEmulator, getStorage, type FirebaseStorage } from "firebase/storage";

const config = {
  apiKey: process.env.NEXT_PUBLIC_FIREBASE_API_KEY,
  authDomain: process.env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN,
  projectId: process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID,
  storageBucket: process.env.NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET,
  appId: process.env.NEXT_PUBLIC_FIREBASE_APP_ID,
  messagingSenderId: process.env.NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID,
};

export function firebaseConfigured() {
  return Boolean(config.apiKey && config.projectId && config.appId);
}

let app: FirebaseApp | undefined;
let auth: Auth | undefined;
let db: Firestore | undefined;
let storage: FirebaseStorage | undefined;
let emulatorsConnected = false;

function getFirebaseApp() {
  if (!firebaseConfigured()) {
    throw new Error("Firebase тохиргоо дутуу байна.");
  }
  if (!app) {
    app = getApps()[0] || initializeApp(config);
  }
  return app;
}

function connectEmulators() {
  if (emulatorsConnected || process.env.NEXT_PUBLIC_USE_EMULATORS !== "true") return;
  if (typeof window === "undefined") return;
  connectAuthEmulator(getFirebaseAuth(), "http://127.0.0.1:9099", { disableWarnings: true });
  connectFirestoreEmulator(getDb(), "127.0.0.1", 8080);
  connectStorageEmulator(getFirebaseStorage(), "127.0.0.1", 9199);
  emulatorsConnected = true;
}

export function getFirebaseAuth() {
  if (!auth) auth = getAuth(getFirebaseApp());
  return auth;
}

export function getDb() {
  if (!db) db = getFirestore(getFirebaseApp());
  return db;
}

export function getFirebaseStorage() {
  if (!storage) storage = getStorage(getFirebaseApp());
  return storage;
}

export function ensureFirebase() {
  getFirebaseAuth();
  getDb();
  getFirebaseStorage();
  connectEmulators();
}
