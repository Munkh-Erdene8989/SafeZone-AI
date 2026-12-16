"use client";

import { collection, onSnapshot } from "firebase/firestore";
import { useEffect, useState } from "react";
import { Badge, Card } from "@/components/ui";
import { ensureFirebase, getDb } from "@/lib/firebase";
import { organizationName, type UserProfile } from "@/lib/types";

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
      <p className="mt-2 text-sm text-muted">Системд нэвтэрсэн хүмүүсийн мэдээлэл.</p>
      <div className="mt-6 space-y-3">
        {users.length === 0 && (
          <Card>
            <p className="text-sm text-muted">Одоогоор хэрэглэгч алга.</p>
          </Card>
        )}
        {users.map((user) => (
          <Card key={user.uid} className="flex items-center justify-between gap-3">
            <div>
              <h2 className="font-semibold">{user.name || "Мэдээлэл дутуу"}</h2>
              <p className="text-sm text-muted">
                {user.contact}
                {user.email ? ` · ${user.email}` : ""} · {user.jobTitle || "Албан тушаал заагаагүй"} ·{" "}
                {organizationName(user) || "Байгууллага заагаагүй"}
              </p>
            </div>
            <Badge tone={user.role === "admin" ? "accent" : "neutral"}>{user.role === "admin" ? "Админ" : "Хэрэглэгч"}</Badge>
          </Card>
        ))}
      </div>
    </div>
  );
}
