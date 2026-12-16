"use client";

import { collection, onSnapshot } from "firebase/firestore";
import { useEffect, useState } from "react";
import { InspectionTable } from "@/components/inspection-table";
import { ensureFirebase, getDb } from "@/lib/firebase";
import type { Inspection } from "@/lib/types";

export default function QueuePage() {
  const [items, setItems] = useState<Inspection[]>([]);

  useEffect(() => {
    ensureFirebase();
    return onSnapshot(collection(getDb(), "inspections"), (snap) => {
      setItems(
        snap.docs
          .map((docSnap) => ({ id: docSnap.id, ...docSnap.data() }) as Inspection)
          .filter((item) => ["pending_review", "failed", "analyzing", "needs_retake"].includes(item.status))
          .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)),
      );
    });
  }, []);

  return (
    <div>
      <h1 className="text-3xl font-semibold">Хянах шалгалтууд</h1>
      <p className="mt-2 mb-6 text-sm text-muted">Хэрэглэгчид хариу илгээхээс өмнө эндээс нягтална.</p>
      <InspectionTable items={items} empty="Одоогоор хянах шалгалт алга." />
    </div>
  );
}
