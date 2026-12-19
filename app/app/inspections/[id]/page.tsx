"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { doc, onSnapshot } from "firebase/firestore";
import { ref, uploadBytes } from "firebase/storage";
import { useEffect, useState } from "react";
import { HazardSigns } from "@/components/hazard-icon";
import { PhotoGrid } from "@/components/photo-grid";
import { RiskBadge } from "@/components/risk-badge";
import { ScoreStars } from "@/components/score-stars";
import { Badge, Button, Card, statusTone } from "@/components/ui";
import { apiPost, ApiError } from "@/lib/api";
import { ensureFirebase, getDb, getFirebaseStorage } from "@/lib/firebase";
import { categoryLabel, followUpLabel, severityLabel, statusLabel } from "@/lib/labels";
import { prepareImage } from "@/lib/image";
import type { Inspection } from "@/lib/types";

export default function InspectionDetailPage() {
  const params = useParams<{ id: string }>();
  const [inspection, setInspection] = useState<Inspection | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    ensureFirebase();
    return onSnapshot(doc(getDb(), "inspections", params.id), (snap) => {
      setInspection(snap.exists() ? ({ id: snap.id, ...snap.data() } as Inspection) : null);
    });
  }, [params.id]);

  async function markDone(adviceId: string, file?: File) {
    if (!inspection) return;
    setError("");
    try {
      let photoPath: string | undefined;
      if (file) {
        const prepared = await prepareImage(file);
        photoPath = `inspections/${inspection.userId}/${inspection.id}/done_${adviceId}.jpg`;
        await uploadBytes(ref(getFirebaseStorage(), photoPath), prepared.blob, { contentType: "image/jpeg" });
      }
      await apiPost(`/inspections/${inspection.id}/progress`, { adviceId, done: true, photoPath });
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Тэмдэглэхэд алдаа гарлаа. Дахин оролдоно уу.");
    }
  }

  if (!inspection) return <p className="text-muted">Шалгалтыг ачаалж байна...</p>;

  const waiting = inspection.status !== "published";

  return (
    <div className="space-y-4">
      <Card>
        <div className="flex items-start justify-between gap-3">
          <div>
            <h1 className="text-2xl font-semibold">{inspection.title}</h1>
            <p className="mt-1 text-sm text-muted">{inspection.location || "Байршил заагаагүй"}</p>
          </div>
          <Badge tone={statusTone(inspection.status)}>{statusLabel[inspection.status]}</Badge>
        </div>
        {inspection.note && <p className="mt-3 text-sm text-muted">{inspection.note}</p>}
      </Card>

      <PhotoGrid photos={inspection.photos || []} />

      {inspection.status === "needs_retake" && (
        <Card>
          <h2 className="font-semibold">Дахин зураг хэрэгтэй</h2>
          <p className="mt-2 text-sm text-muted">{inspection.retakeReason || "Зургаа дахин илгээнэ үү."}</p>
          <Link href={`/app/new?id=${inspection.id}`} className="mt-4 inline-flex rounded-2xl bg-accent px-4 py-3 text-sm font-semibold text-accent-ink">
            Зураг дахин илгээх
          </Link>
        </Card>
      )}

      {waiting && inspection.status !== "needs_retake" && (
        <Card>
          <h2 className="font-semibold">Хариу хүлээгдэж байна</h2>
          <p className="mt-2 text-sm text-muted">
            Мэргэжилтэн шалгаж дууссаны дараа оноо болон зөвлөгөө энд харагдана.
          </p>
        </Card>
      )}

      {inspection.status === "published" && inspection.result && (
        <>
          <Card>
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="text-sm text-muted">Таны оноо</p>
                <div className="mt-2">
                  <ScoreStars score={inspection.result.score} />
                </div>
              </div>
              <RiskBadge level={inspection.result.riskLevel} />
            </div>
            <p className="mt-4 text-sm leading-6">{inspection.result.summary}</p>
            <div className="mt-4 grid gap-2">
              {Object.entries(categoryLabel).map(([key, label]) => (
                <div key={key} className="space-y-1">
                  <div className="flex items-center justify-between text-sm">
                    <span className="text-muted">{label}</span>
                    <span>{inspection.result?.categoryScores[key as keyof typeof categoryLabel]} / 100</span>
                  </div>
                  <div className="h-2 overflow-hidden rounded-full bg-soft">
                    <div
                      className="h-full rounded-full bg-accent"
                      style={{ width: `${inspection.result?.categoryScores[key as keyof typeof categoryLabel] || 0}%` }}
                    />
                  </div>
                </div>
              ))}
            </div>
            {inspection.nextCheckAt && (
              <p className="mt-4 text-sm text-muted">Дараагийн шалгалт: {inspection.nextCheckAt}</p>
            )}
            <p className="mt-4 text-xs text-muted">
              Энэ үр дүн зөвлөмж бөгөөд мэргэжлийн хяналтын дүгнэлтийг орлохгүй.
            </p>
            <Link href={`/app/inspections/${inspection.id}/report`} className="mt-4 inline-flex text-sm font-semibold text-accent">
              Тайлан харах
            </Link>
          </Card>

          <Card>
            <div className="flex items-center justify-between">
              <h2 className="font-semibold">Зөвлөгөө</h2>
              <Badge>{followUpLabel[inspection.followUpStatus]}</Badge>
            </div>
            <div className="mt-4 space-y-4">
              {inspection.result.advice.map((advice) => {
                const progress = inspection.progress?.[advice.id];
                return (
                  <article key={advice.id} className="rounded-2xl border border-line p-4">
                    <div className="flex items-start gap-3">
                      <HazardSigns title={advice.title} detail={advice.detail} />
                      <div className="min-w-0 flex-1">
                        <div className="flex items-start justify-between gap-2">
                          <h3 className="font-semibold">{advice.title}</h3>
                          <Badge tone={advice.severity === "urgent" ? "danger" : advice.severity === "attention" ? "warn" : "accent"}>
                            {severityLabel[advice.severity]}
                          </Badge>
                        </div>
                        <p className="mt-2 text-sm leading-6 text-muted">{advice.detail}</p>
                      </div>
                    </div>
                    {progress?.done ? (
                      <p className="mt-3 text-sm text-ok">Хийгдсэн</p>
                    ) : (
                      <div className="mt-3 flex flex-wrap gap-2">
                        <Button type="button" onClick={() => markDone(advice.id)}>
                          Хийсэн гэж тэмдэглэх
                        </Button>
                        <label className="inline-flex min-h-12 cursor-pointer items-center rounded-2xl border border-line px-4 text-sm">
                          Зураг хавсаргах
                          <input
                            className="hidden"
                            type="file"
                            accept="image/*"
                            onChange={(event) => {
                              const file = event.target.files?.[0];
                              if (file) markDone(advice.id, file);
                            }}
                          />
                        </label>
                      </div>
                    )}
                  </article>
                );
              })}
            </div>
          </Card>
        </>
      )}

      {error && <p className="text-sm text-danger">{error}</p>}
    </div>
  );
}
