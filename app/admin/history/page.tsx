"use client";

import { collection, onSnapshot } from "firebase/firestore";
import { useEffect, useState } from "react";
import { InspectionTable } from "@/components/inspection-table";
import { ensureFirebase, getDb } from "@/lib/firebase";
import type { Inspection } from "@/lib/types";

export default function AdminHistoryPage() {
  const [items, setItems] = useState<Inspection[]>([]);

  useEffect(() => {
    ensureFirebase();
    return onSnapshot(collection(getDb(), "inspections"), (snap) => {
      setItems(
        snap.docs
          .map((docSnap) => ({ id: docSnap.id, ...docSnap.data() }) as Inspection)
          .filter((item) => item.status === "published")
          .sort((a, b) => (b.publishedAt || "").localeCompare(a.publishedAt || "")),
      );
    });
  }, []);

  return (
    <div>
      <h1 className="text-3xl font-semibold">Илгээсэн хариу</h1>
      <p className="mt-2 mb-6 text-sm text-muted">Хэрэглэгчид хүрсэн үр дүн энд харагдана.</p>
      <InspectionTable items={items} empty="Одоогоор илгээсэн шалгалт алга." />
    </div>
  );
}
