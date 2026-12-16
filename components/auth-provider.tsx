"use client";

import { onAuthStateChanged, signInWithCustomToken, signOut, type User } from "firebase/auth";
import { doc, onSnapshot } from "firebase/firestore";
import { createContext, useContext, useEffect, useMemo, useState } from "react";
import { ensureFirebase, firebaseConfigured, getDb, getFirebaseAuth } from "@/lib/firebase";
import type { Role, UserProfile } from "@/lib/types";

interface AuthState {
  ready: boolean;
  configured: boolean;
  user: User | null;
  profile: UserProfile | null;
  role: Role | null;
  loginWithToken: (token: string) => Promise<Role>;
  logout: () => Promise<void>;
}

const AuthContext = createContext<AuthState | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const configured = firebaseConfigured();
  const [ready, setReady] = useState(!configured);
  const [user, setUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [role, setRole] = useState<Role | null>(null);

  useEffect(() => {
    if (!configured) return;

    ensureFirebase();
    const auth = getFirebaseAuth();
    return onAuthStateChanged(auth, async (nextUser) => {
      setUser(nextUser);
      if (!nextUser) {
        setProfile(null);
        setRole(null);
        setReady(true);
        return;
      }

      const token = await nextUser.getIdTokenResult();
      setRole(token.claims.admin === true ? "admin" : "user");
      setReady(true);
    });
  }, [configured]);

  useEffect(() => {
    if (!user) return;
    ensureFirebase();
    return onSnapshot(doc(getDb(), "users", user.uid), (snap) => {
      setProfile(snap.exists() ? (snap.data() as UserProfile) : null);
    });
  }, [user]);

  const value = useMemo<AuthState>(
    () => ({
      ready,
      configured,
      user,
      profile,
      role,
      async loginWithToken(token: string) {
        ensureFirebase();
        const credential = await signInWithCustomToken(getFirebaseAuth(), token);
        const result = await credential.user.getIdTokenResult(true);
        const nextRole: Role = result.claims.admin === true ? "admin" : "user";
        setRole(nextRole);
        return nextRole;
      },
      async logout() {
        ensureFirebase();
        await signOut(getFirebaseAuth());
      },
    }),
    [configured, profile, ready, role, user],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const value = useContext(AuthContext);
  if (!value) throw new Error("AuthProvider missing");
  return value;
}
