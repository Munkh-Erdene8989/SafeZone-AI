"use client";

import Link from "next/link";
import { collection, onSnapshot } from "firebase/firestore";
import { useEffect, useState } from "react";
import { Badge, Card } from "@/components/ui";
import { apiPost } from "@/lib/api";
import { ensureFirebase, getDb } from "@/lib/firebase";
import { followUpLabel } from "@/lib/labels";
import type { Inspection } from "@/lib/types";

export default function FollowupsPage() {
  const [items, setItems] = useState<Inspection[]>([]);

  useEffect(() => {
    ensureFirebase();
    return onSnapshot(collection(getDb(), "inspections"), (snap) => {
      setItems(
        snap.docs
          .map((docSnap) => ({ id: docSnap.id, ...docSnap.data() }) as Inspection)
          .filter((item) => item.status === "published" && item.followUpStatus !== "none")
          .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)),
      );
    });
  }, []);

  return (
    <div>
      <h1 className="text-3xl font-semibold">Гүйцэтгэл</h1>
      <p className="mt-2 mb-6 text-sm text-muted">Хэрэглэгч зөвлөгөөг хэрхэн хийсэн, ямар зураг хавсаргасныг харна.</p>
      <div className="space-y-3">
        {items.length === 0 && (
          <Card>
            <p className="text-sm text-muted">Одоогоор хийсэн зөвлөгөө алга.</p>
          </Card>
        )}
        {items.map((item) => {
          const doneCount = item.result?.advice.filter((advice) => item.progress?.[advice.id]?.done).length || 0;
          return (
            <Card key={item.id}>
              <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
                <div>
                  <Link href={`/admin/inspections/${item.id}`} className="font-semibold">
                    {item.title}
                  </Link>
                  <p className="text-sm text-muted">
                    {item.userName} · {doneCount}/{item.result?.advice.length || 0} зөвлөгөө
                  </p>
                </div>
                <div className="flex flex-wrap gap-2">
                  <Badge>{followUpLabel[item.followUpStatus]}</Badge>
                  <button
                    className="rounded-2xl border border-line px-3 py-2 text-sm"
                    onClick={() => apiPost("/admin/reopen", { inspectionId: item.id })}
                  >
                    Дахин шалгалт нээх
                  </button>
                  <button
                    className="rounded-2xl border border-line px-3 py-2 text-sm"
                    onClick={() => apiPost(`/admin/inspections/${item.id}/close-followup`)}
                  >
                    Дуусгах
                  </button>
                </div>
              </div>
            </Card>
          );
        })}
      </div>
    </div>
  );
}
