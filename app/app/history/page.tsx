"use client";

import Link from "next/link";
import { collection, onSnapshot, query, where } from "firebase/firestore";
import { useEffect, useMemo, useState } from "react";
import { useAuth } from "@/components/auth-provider";
import { RiskBadge } from "@/components/risk-badge";
import { ScoreStars } from "@/components/score-stars";
import { Card, EmptyState } from "@/components/ui";
import { ensureFirebase, getDb } from "@/lib/firebase";
import type { Inspection } from "@/lib/types";

export default function HistoryPage() {
  const { user } = useAuth();
  const [items, setItems] = useState<Inspection[]>([]);

  useEffect(() => {
    if (!user) return;
    ensureFirebase();
    const q = query(collection(getDb(), "inspections"), where("userId", "==", user.uid));
    return onSnapshot(q, (snap) => {
      setItems(
        snap.docs
          .map((docSnap) => ({ id: docSnap.id, ...docSnap.data() }) as Inspection)
          .filter((item) => item.status === "published")
          .sort((a, b) => (b.publishedAt || "").localeCompare(a.publishedAt || "")),
      );
    });
  }, [user]);

  const trend = useMemo(() => items.map((item) => item.result?.score || 0), [items]);

  return (
    <div className="space-y-4">
      <Card>
        <h1 className="text-2xl font-semibold">Түүх</h1>
        <p className="mt-2 text-sm text-muted">Баталсан оноо хэрхэн өөрчлөгдсөнийг эндээс харна.</p>
        <div className="mt-4 flex h-24 items-end gap-2">
          {trend.length === 0 && <p className="text-sm text-muted">Одоогоор харуулах оноо алга.</p>}
          {trend
            .slice()
            .reverse()
            .map((score, index) => (
              <div key={`${score}-${index}`} className="flex-1 rounded-t-xl bg-accent" style={{ height: `${Math.max(score, 8)}%` }} title={`${score}`} />
            ))}
        </div>
      </Card>

      {items.length === 0 ? (
        <EmptyState title="Одоогоор түүх алга" text="Мэргэжилтэн баталсан үр дүн энд харагдана." />
      ) : (
        items.map((item) => (
          <Link key={item.id} href={`/app/inspections/${item.id}`}>
            <Card className="mb-3 space-y-3">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <h2 className="font-semibold">{item.title}</h2>
                  <p className="text-sm text-muted">{item.publishedAt?.slice(0, 10)}</p>
                </div>
                {item.result && <RiskBadge level={item.result.riskLevel} />}
              </div>
              {item.result && <ScoreStars score={item.result.score} size="sm" animate={false} />}
            </Card>
          </Link>
        ))
      )}
    </div>
  );
}
