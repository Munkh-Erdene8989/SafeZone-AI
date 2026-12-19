"use client";

import { collection, onSnapshot } from "firebase/firestore";
import { useEffect, useMemo, useState } from "react";
import { ScoreStars } from "@/components/score-stars";
import { Card } from "@/components/ui";
import { ensureFirebase, getDb } from "@/lib/firebase";
import type { Inspection } from "@/lib/types";

export default function AdminHomePage() {
  const [items, setItems] = useState<Inspection[]>([]);

  useEffect(() => {
    ensureFirebase();
    return onSnapshot(collection(getDb(), "inspections"), (snap) => {
      setItems(snap.docs.map((docSnap) => ({ id: docSnap.id, ...docSnap.data() }) as Inspection));
    });
  }, []);

  const stats = useMemo(() => {
    const today = new Date().toISOString().slice(0, 10);
    const published = items.filter((item) => item.status === "published");
    const scores = published.map((item) => item.result?.score || 0);
    return {
      pending: items.filter((item) => item.status === "pending_review" || item.status === "failed").length,
      retake: items.filter((item) => item.status === "needs_retake").length,
      publishedToday: published.filter((item) => item.publishedAt?.startsWith(today)).length,
      average: scores.length ? Math.round(scores.reduce((sum, score) => sum + score, 0) / scores.length) : 0,
      highRisk: published.filter((item) => item.result?.riskLevel === "high" || item.result?.riskLevel === "critical").length,
    };
  }, [items]);

  const cards = [
    ["Хүлээгдэж буй", stats.pending],
    ["Дахин зураг", stats.retake],
    ["Өнөөдөр илгээсэн", stats.publishedToday],
    ["Дундаж оноо", stats.average],
    ["Өндөр эрсдэл", stats.highRisk],
  ] as const;

  return (
    <div>
      <h1 className="text-3xl font-semibold">Ерөнхий тойм</h1>
      <p className="mt-2 text-sm text-muted">Хянах шалгалт, илгээсэн хариу, эрсдэлийн товч байдал.</p>
      <div className="mt-6 grid gap-4 md:grid-cols-2 xl:grid-cols-5">
        {cards.map(([label, value]) => (
          <Card key={label}>
            <p className="text-sm text-muted">{label}</p>
            {label === "Дундаж оноо" ? (
              <div className="mt-3">
                <ScoreStars score={Number(value)} size="sm" animate={false} />
              </div>
            ) : (
              <p className="mt-3 text-3xl font-semibold">{value}</p>
            )}
          </Card>
        ))}
      </div>
    </div>
  );
}
