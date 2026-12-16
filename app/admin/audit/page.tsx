"use client";

import { collection, onSnapshot } from "firebase/firestore";
import { useEffect, useState } from "react";
import { Card } from "@/components/ui";
import { ensureFirebase, getDb } from "@/lib/firebase";
import type { AuditEntry } from "@/lib/types";

export default function AuditPage() {
  const [items, setItems] = useState<AuditEntry[]>([]);

  useEffect(() => {
    ensureFirebase();
    return onSnapshot(collection(getDb(), "audit"), (snap) => {
      setItems(
        snap.docs
          .map((docSnap) => ({ id: docSnap.id, ...docSnap.data() }) as AuditEntry)
          .sort((a, b) => b.createdAt.localeCompare(a.createdAt)),
      );
    });
  }, []);

  return (
    <div>
      <h1 className="text-3xl font-semibold">Хяналтын бүртгэл</h1>
      <div className="mt-6 space-y-3">
        {items.map((item) => (
          <Card key={item.id}>
            <p className="font-semibold">{item.action}</p>
            <p className="mt-1 text-sm text-muted">
              {item.createdAt.slice(0, 19).replace("T", " ")} · {item.actorId} · {item.inspectionId || "—"}
            </p>
            <p className="mt-2 text-sm">{item.detail}</p>
          </Card>
        ))}
      </div>
    </div>
  );
}
