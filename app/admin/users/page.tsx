"use client";

import { collection, onSnapshot } from "firebase/firestore";
import { useEffect, useState } from "react";
import { Badge, Card } from "@/components/ui";
import { ensureFirebase, getDb } from "@/lib/firebase";
import type { UserProfile } from "@/lib/types";

export default function UsersPage() {
  const [users, setUsers] = useState<UserProfile[]>([]);

  useEffect(() => {
    ensureFirebase();
    return onSnapshot(collection(getDb(), "users"), (snap) => {
      setUsers(snap.docs.map((docSnap) => docSnap.data() as UserProfile));
    });
  }, []);

  return (
    <div>
      <h1 className="text-3xl font-semibold">Хэрэглэгчид</h1>
      <div className="mt-6 space-y-3">
        {users.map((user) => (
          <Card key={user.uid} className="flex items-center justify-between gap-3">
            <div>
              <h2 className="font-semibold">{user.name || "Профайл дутуу"}</h2>
              <p className="text-sm text-muted">
                {user.contact} · {user.jobTitle || "Албан тушаалгүй"} · {user.workplace || "Ажлын байргүй"}
              </p>
            </div>
            <Badge tone={user.role === "admin" ? "accent" : "neutral"}>{user.role === "admin" ? "Админ" : "Хэрэглэгч"}</Badge>
          </Card>
        ))}
      </div>
    </div>
  );
}
