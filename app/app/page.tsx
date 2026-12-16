"use client";

import Link from "next/link";
import { collection, onSnapshot, query, where } from "firebase/firestore";
import { useEffect, useState } from "react";
import { useAuth } from "@/components/auth-provider";
import { Badge, Card, EmptyState, riskTone, statusTone } from "@/components/ui";
import { ensureFirebase, getDb } from "@/lib/firebase";
import { riskLabel, statusLabel } from "@/lib/labels";
import type { Inspection } from "@/lib/types";

export default function AppHomePage() {
  const { user } = useAuth();
  const [items, setItems] = useState<Inspection[]>([]);

  useEffect(() => {
    if (!user) return;
    ensureFirebase();
    const q = query(collection(getDb(), "inspections"), where("userId", "==", user.uid));
    return onSnapshot(q, (snap) => {
      const next = snap.docs
        .map((docSnap) => ({ id: docSnap.id, ...docSnap.data() }) as Inspection)
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
      setItems(next);
    });
  }, [user]);

  const latestScore = items.find((item) => item.status === "published")?.result?.score;

  return (
    <div className="space-y-4">
      <section className="rounded-3xl bg-accent p-5 text-accent-ink">
        <p className="text-sm font-semibold">Сүүлийн оноо</p>
        <p className="mt-2 text-4xl font-semibold">{latestScore ?? "—"}</p>
        <Link href="/app/new" className="mt-4 inline-flex rounded-2xl bg-[#1c1603] px-4 py-3 text-sm font-semibold text-[#f0c419]">
          Шинэ шалгалт эхлүүлэх
        </Link>
      </section>

      {items.length === 0 ? (
        <EmptyState title="Одоогоор шалгалт алга" text="Эхний зургаа илгээгээд эхлээрэй." />
      ) : (
        items.map((item) => (
          <Link key={item.id} href={`/app/inspections/${item.id}`}>
            <Card className="mb-3">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <h2 className="font-semibold">{item.title}</h2>
                  <p className="mt-1 text-sm text-muted">{item.location || "Байршил заагаагүй"}</p>
                </div>
                <Badge tone={statusTone(item.status)}>{statusLabel[item.status]}</Badge>
              </div>
              {item.status === "published" && item.result && (
                <div className="mt-3 flex items-center gap-2">
                  <Badge tone={riskTone(item.result.riskLevel)}>{riskLabel[item.result.riskLevel]}</Badge>
                  <span className="text-sm">Оноо {item.result.score}</span>
                </div>
              )}
            </Card>
          </Link>
        ))
      )}
    </div>
  );
}
