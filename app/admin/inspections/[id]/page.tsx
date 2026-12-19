"use client";

import { useParams } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { useAuth } from "@/components/auth-provider";
import { HazardSigns } from "@/components/hazard-icon";
import { PhotoGrid } from "@/components/photo-grid";
import { RiskBadge } from "@/components/risk-badge";
import { ScoreStars } from "@/components/score-stars";
import { Badge, Button, Card, Field, TextArea, statusTone } from "@/components/ui";
import { apiGet, apiPost, ApiError } from "@/lib/api";
import { categoryLabel, riskLabel, severityLabel, statusLabel } from "@/lib/labels";
import type { AdviceItem, CategoryScores, Inspection, InspectionPrivate, RiskLevel } from "@/lib/types";

const emptyScores: CategoryScores = {
  ppe: 0,
  equipment: 0,
  environment: 0,
  housekeeping: 0,
  fireElectrical: 0,
};

export default function AdminInspectionPage() {
  const params = useParams<{ id: string }>();
  const { ready, user } = useAuth();
  const [inspection, setInspection] = useState<Inspection | null>(null);
  const [priv, setPriv] = useState<InspectionPrivate | null>(null);
  const [selected, setSelected] = useState<Record<string, AdviceItem>>({});
  const [extraTitle, setExtraTitle] = useState("");
  const [extraDetail, setExtraDetail] = useState("");
  const [extras, setExtras] = useState<AdviceItem[]>([]);
  const [score, setScore] = useState(0);
  const [risk, setRisk] = useState<RiskLevel>("medium");
  const [summary, setSummary] = useState("");
  const [scores, setScores] = useState<CategoryScores>(emptyScores);
  const [internalNote, setInternalNote] = useState("");
  const [nextCheckAt, setNextCheckAt] = useState("");
  const [retakeReason, setRetakeReason] = useState("");
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [loading, setLoading] = useState(false);

  async function load() {
    const data = await apiGet<{ inspection: Inspection; private: InspectionPrivate | null }>(
      `/admin/inspections/${params.id}`,
    );
    setInspection(data.inspection);
    setPriv(data.private);
    const ai = data.private?.ai;
    if (ai) {
      setScore(data.inspection.result?.score ?? ai.score);
      setRisk(data.inspection.result?.riskLevel ?? ai.riskLevel);
      setSummary(data.inspection.result?.summary ?? ai.summary);
      setScores(data.inspection.result?.categoryScores ?? ai.categoryScores);
      const initial: Record<string, AdviceItem> = {};
      (data.inspection.result?.advice.filter((item) => item.source === "ai") || ai.advice).forEach((item) => {
        initial[item.id] = item;
      });
      setSelected(initial);
      setExtras(data.inspection.result?.advice.filter((item) => item.source === "admin") || []);
    }
    setInternalNote(data.private?.internalNote || "");
    setNextCheckAt(data.inspection.nextCheckAt || "");
  }

  useEffect(() => {
    if (!ready || !user) return;
    let active = true;
    apiGet<{ inspection: Inspection; private: InspectionPrivate | null }>(`/admin/inspections/${params.id}`)
      .then((data) => {
        if (!active) return;
        setInspection(data.inspection);
        setPriv(data.private);
        const ai = data.private?.ai;
        if (ai) {
          setScore(data.inspection.result?.score ?? ai.score);
          setRisk(data.inspection.result?.riskLevel ?? ai.riskLevel);
          setSummary(data.inspection.result?.summary ?? ai.summary);
          setScores(data.inspection.result?.categoryScores ?? ai.categoryScores);
          const initial: Record<string, AdviceItem> = {};
          (data.inspection.result?.advice.filter((item) => item.source === "ai") || ai.advice).forEach((item) => {
            initial[item.id] = item;
          });
          setSelected(initial);
          setExtras(data.inspection.result?.advice.filter((item) => item.source === "admin") || []);
        }
        setInternalNote(data.private?.internalNote || "");
        setNextCheckAt(data.inspection.nextCheckAt || "");
      })
      .catch((err) => {
        if (active) setError(err instanceof Error ? err.message : "Шалгалтыг ачаалж чадсангүй. Дахин оролдоно уу.");
      });
    return () => {
      active = false;
    };
  }, [params.id, ready, user]);

  const aiAdvice = priv?.ai?.advice || [];
  const selectedList = useMemo(() => Object.values(selected), [selected]);

  function toggleAdvice(item: AdviceItem) {
    setSelected((current) => {
      const next = { ...current };
      if (next[item.id]) delete next[item.id];
      else next[item.id] = item;
      return next;
    });
  }

  async function publish() {
    setLoading(true);
    setError("");
    setMessage("");
    try {
      await apiPost(`/admin/inspections/${params.id}/publish`, {
        score,
        riskLevel: risk,
        summary,
        categoryScores: scores,
        advice: selectedList,
        extraAdvice: extras,
        internalNote,
        nextCheckAt: nextCheckAt || null,
      });
      setMessage("Хэрэглэгчид хариу илгээлээ.");
      await load();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Хариу илгээж чадсангүй. Дахин оролдоно уу.");
    } finally {
      setLoading(false);
    }
  }

  async function requestRetake() {
    setLoading(true);
    setError("");
    try {
      await apiPost(`/admin/inspections/${params.id}/retake`, { reason: retakeReason, internalNote });
      setMessage("Хэрэглэгчээс дахин зураг хүслээ.");
      await load();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Дахин зураг хүсэж чадсангүй. Дахин оролдоно уу.");
    } finally {
      setLoading(false);
    }
  }

  async function reanalyze() {
    setLoading(true);
    setError("");
    try {
      await apiPost(`/admin/inspections/${params.id}/reanalyze`);
      setMessage("Шалгалтыг дахин хийлээ.");
      await load();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Дахин шалгаж чадсангүй. Дахин оролдоно уу.");
    } finally {
      setLoading(false);
    }
  }

  if (!inspection) return <p className="text-muted">{error || "Шалгалтыг ачаалж байна..."}</p>;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-3xl font-semibold">{inspection.title}</h1>
          <p className="mt-2 text-sm text-muted">
            {inspection.userName} · {inspection.userContact} · {inspection.location || "Байршил заагаагүй"}
          </p>
        </div>
        <div className="flex gap-2">
          <Badge tone={statusTone(inspection.status)}>{statusLabel[inspection.status]}</Badge>
          {priv?.ai && <RiskBadge level={priv.ai.riskLevel} />}
        </div>
      </div>

      {inspection.note && <Card><p className="text-sm text-muted">{inspection.note}</p></Card>}
      <PhotoGrid photos={inspection.photos || []} />

      {inspection.photoQualityFlag && (
        <Card>
          <p className="text-sm text-warn">Зургийн чанар хангалтгүй: {inspection.photoQualityFlag}</p>
        </Card>
      )}

      {priv?.analysisError && (
        <Card>
          <p className="text-sm text-danger">{priv.analysisError}</p>
        </Card>
      )}

      {priv?.ai && (
        <>
          <Card className="grid gap-4 md:grid-cols-2">
            <div className="md:col-span-2">
              <ScoreStars score={score} size="md" />
            </div>
            <Field label="Илгээх оноо" type="number" min={0} max={100} value={score} onChange={(event) => setScore(Number(event.target.value))} />
            <label className="block space-y-2">
              <span className="text-sm font-medium">Эрсдэл</span>
              <select className="min-h-12 w-full rounded-2xl border border-line bg-bg px-4" value={risk} onChange={(event) => setRisk(event.target.value as RiskLevel)}>
                {Object.entries(riskLabel).map(([value, label]) => (
                  <option key={value} value={value}>
                    {label}
                  </option>
                ))}
              </select>
            </label>
            <div className="md:col-span-2">
              <TextArea label="Дүгнэлт" value={summary} onChange={(event) => setSummary(event.target.value)} />
            </div>
            {Object.entries(categoryLabel).map(([key, label]) => (
              <Field
                key={key}
                label={label}
                type="number"
                min={0}
                max={100}
                value={scores[key as keyof CategoryScores]}
                onChange={(event) =>
                  setScores((current) => ({ ...current, [key]: Number(event.target.value) }))
                }
              />
            ))}
          </Card>

          <Card>
            <h2 className="font-semibold">Системийн олсон эрсдэл</h2>
            <div className="mt-3 space-y-3">
              {priv.ai.findings.map((finding) => (
                <article key={finding.id} className="flex items-start gap-3 rounded-2xl border border-line p-4">
                  <HazardSigns title={finding.title} detail={finding.detail} size={44} />
                  <div>
                    <p className="font-semibold">{finding.title}</p>
                    <p className="mt-1 text-sm text-muted">{finding.detail}</p>
                  </div>
                </article>
              ))}
            </div>
          </Card>

          <Card>
            <h2 className="font-semibold">Хэрэглэгчид өгөх зөвлөгөө</h2>
            <p className="mt-1 text-sm text-muted">Хэрэгтэйг нь сонгоод үгийг нь засаж болно.</p>
            <div className="mt-4 space-y-3">
              {aiAdvice.map((item) => {
                const current = selected[item.id];
                return (
                  <article key={item.id} className="rounded-2xl border border-line p-4">
                    <label className="flex items-start gap-3">
                      <input type="checkbox" className="mt-1" checked={Boolean(current)} onChange={() => toggleAdvice(item)} />
                      <span className="flex-1">
                        <span className="flex items-center justify-between gap-2">
                          <span className="flex items-center gap-2 font-semibold">
                            <HazardSigns title={current?.title || item.title} detail={current?.detail || item.detail} size={36} />
                            {item.title}
                          </span>
                          <Badge>{severityLabel[item.severity]}</Badge>
                        </span>
                      </span>
                    </label>
                    {current && (
                      <div className="mt-3 space-y-3">
                        <Field
                          label="Гарчиг"
                          value={current.title}
                          onChange={(event) =>
                            setSelected((prev) => ({ ...prev, [item.id]: { ...current, title: event.target.value } }))
                          }
                        />
                        <TextArea
                          label="Зөвлөгөө"
                          value={current.detail}
                          onChange={(event) =>
                            setSelected((prev) => ({ ...prev, [item.id]: { ...current, detail: event.target.value } }))
                          }
                        />
                      </div>
                    )}
                  </article>
                );
              })}
            </div>
          </Card>
        </>
      )}

      <Card className="space-y-3">
        <h2 className="font-semibold">Нэмэлт зөвлөгөө</h2>
        <Field label="Гарчиг" value={extraTitle} onChange={(event) => setExtraTitle(event.target.value)} />
        <TextArea label="Зөвлөгөө" value={extraDetail} onChange={(event) => setExtraDetail(event.target.value)} />
        <Button
          type="button"
          variant="ghost"
          onClick={() => {
            if (!extraTitle.trim() || !extraDetail.trim()) return;
            setExtras((current) => [
              ...current,
              {
                id: `extra_${Date.now()}`,
                title: extraTitle.trim(),
                detail: extraDetail.trim(),
                severity: "attention",
                photoId: null,
                source: "admin",
              },
            ]);
            setExtraTitle("");
            setExtraDetail("");
          }}
        >
          Нэмэх
        </Button>
        {extras.map((item) => (
          <div key={item.id} className="flex items-start justify-between gap-3 rounded-2xl border border-line p-3">
            <div className="flex items-start gap-3">
              <HazardSigns title={item.title} detail={item.detail} size={36} />
              <div>
                <p className="font-semibold">{item.title}</p>
                <p className="text-sm text-muted">{item.detail}</p>
              </div>
            </div>
            <button type="button" className="text-sm text-danger" onClick={() => setExtras((current) => current.filter((advice) => advice.id !== item.id))}>
              Хасах
            </button>
          </div>
        ))}
      </Card>

      <Card className="space-y-3">
        <TextArea label="Дотоод тэмдэглэл" value={internalNote} onChange={(event) => setInternalNote(event.target.value)} />
        <Field label="Дараагийн шалгалтын огноо" type="date" value={nextCheckAt} onChange={(event) => setNextCheckAt(event.target.value)} />
        <TextArea label="Дахин зураг хүсэх шалтгаан" value={retakeReason} onChange={(event) => setRetakeReason(event.target.value)} />
      </Card>

      {inspection.status === "published" && inspection.result && (
        <Card>
          <h2 className="font-semibold">Гүйцэтгэл</h2>
          <div className="mt-3 space-y-2 text-sm">
            {inspection.result.advice.map((advice) => (
              <p key={advice.id}>
                {advice.title}: {inspection.progress?.[advice.id]?.done ? "хийсэн" : "хүлээгдэж байна"}
              </p>
            ))}
          </div>
        </Card>
      )}

      {error && <p className="text-sm text-danger">{error}</p>}
      {message && <p className="text-sm text-ok">{message}</p>}

      <div className="flex flex-wrap gap-3">
        <Button type="button" disabled={loading} onClick={publish}>
          Хэрэглэгчид илгээх
        </Button>
        <Button type="button" variant="ghost" disabled={loading} onClick={reanalyze}>
          Дахин шалгах
        </Button>
        <Button type="button" variant="danger" disabled={loading} onClick={requestRetake}>
          Дахин зураг хүсэх
        </Button>
      </div>
    </div>
  );
}
