"use client";

import { useParams } from "next/navigation";
import { doc, getDoc } from "firebase/firestore";
import { useEffect, useState } from "react";
import { PhotoGrid } from "@/components/photo-grid";
import { Button, Card } from "@/components/ui";
import { ensureFirebase, getDb } from "@/lib/firebase";
import { categoryLabel, riskLabel, severityLabel } from "@/lib/labels";
import type { Inspection } from "@/lib/types";

export default function ReportPage() {
  const params = useParams<{ id: string }>();
  const [inspection, setInspection] = useState<Inspection | null>(null);

  useEffect(() => {
    ensureFirebase();
    getDoc(doc(getDb(), "inspections", params.id)).then((snap) => {
      setInspection(snap.exists() ? ({ id: snap.id, ...snap.data() } as Inspection) : null);
    });
  }, [params.id]);

  if (!inspection?.result) {
    return <p className="text-muted">Энэ шалгалтын тайлан хараахан бэлэн болоогүй байна.</p>;
  }

  return (
    <div className="space-y-4">
      <div className="no-print flex justify-end">
        <Button type="button" onClick={() => window.print()}>
          Хэвлэх
        </Button>
      </div>
      <Card>
        <p className="text-sm text-accent">SafeWork-ийн тайлан</p>
        <h1 className="mt-2 text-3xl font-semibold">{inspection.title}</h1>
        <p className="mt-2 text-sm text-muted">
          {inspection.userName} · {inspection.location || "Байршил заагаагүй"} · {inspection.publishedAt?.slice(0, 10)}
        </p>
        <p className="mt-6 text-5xl font-semibold">{inspection.result.score}</p>
        <p className="mt-2 text-sm">Эрсдэл: {riskLabel[inspection.result.riskLevel]}</p>
        <p className="mt-4 leading-7">{inspection.result.summary}</p>
        <div className="mt-4 grid gap-2 text-sm">
          {Object.entries(categoryLabel).map(([key, label]) => (
            <div key={key} className="flex justify-between">
              <span>{label}</span>
              <span>{inspection.result?.categoryScores[key as keyof typeof categoryLabel]}</span>
            </div>
          ))}
        </div>
      </Card>
      <PhotoGrid photos={inspection.photos} />
      <Card>
        <h2 className="font-semibold">Өгсөн зөвлөгөө</h2>
        <ol className="mt-4 space-y-3">
          {inspection.result.advice.map((advice) => (
            <li key={advice.id}>
              <p className="font-semibold">
                {advice.title} · {severityLabel[advice.severity]}
              </p>
              <p className="text-sm text-muted">{advice.detail}</p>
            </li>
          ))}
        </ol>
        <p className="mt-6 text-xs text-muted">
          Энэ тайлан зөвлөмж бөгөөд мэргэжлийн хяналтын дүгнэлтийг орлохгүй.
        </p>
      </Card>
    </div>
  );
}
