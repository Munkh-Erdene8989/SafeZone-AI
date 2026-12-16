"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { Badge, Card, riskTone, statusTone } from "@/components/ui";
import { riskLabel, statusLabel } from "@/lib/labels";
import type { Inspection, InspectionStatus, RiskLevel } from "@/lib/types";

export function InspectionTable({
  items,
  empty,
}: {
  items: Inspection[];
  empty: string;
}) {
  const [queryText, setQueryText] = useState("");
  const [status, setStatus] = useState<InspectionStatus | "all">("all");
  const [risk, setRisk] = useState<RiskLevel | "all">("all");

  const filtered = useMemo(() => {
    return items.filter((item) => {
      const haystack = `${item.title} ${item.userName} ${item.userContact} ${item.location}`.toLowerCase();
      if (queryText && !haystack.includes(queryText.toLowerCase())) return false;
      if (status !== "all" && item.status !== status) return false;
      const itemRisk = item.result?.riskLevel || item.aiRiskHint;
      if (risk !== "all" && itemRisk !== risk) return false;
      return true;
    });
  }, [items, queryText, risk, status]);

  return (
    <div className="space-y-4">
      <Card className="grid gap-3 md:grid-cols-3">
        <input
          className="min-h-12 rounded-2xl border border-line bg-bg px-4"
          placeholder="Нэр, утас, шалгалтын нэрээр хайх"
          value={queryText}
          onChange={(event) => setQueryText(event.target.value)}
        />
        <select className="min-h-12 rounded-2xl border border-line bg-bg px-4" value={status} onChange={(event) => setStatus(event.target.value as InspectionStatus | "all")}>
          <option value="all">Бүх төлөв</option>
          {Object.entries(statusLabel).map(([value, label]) => (
            <option key={value} value={value}>
              {label}
            </option>
          ))}
        </select>
        <select className="min-h-12 rounded-2xl border border-line bg-bg px-4" value={risk} onChange={(event) => setRisk(event.target.value as RiskLevel | "all")}>
          <option value="all">Бүх эрсдэл</option>
          {Object.entries(riskLabel).map(([value, label]) => (
            <option key={value} value={value}>
              {label}
            </option>
          ))}
        </select>
      </Card>

      {filtered.length === 0 ? (
        <Card>
          <p className="text-sm text-muted">{empty}</p>
        </Card>
      ) : (
        <div className="space-y-3">
          {filtered.map((item) => (
            <Link key={item.id} href={`/admin/inspections/${item.id}`}>
              <Card className="mb-3 flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
                <div>
                  <h2 className="font-semibold">{item.title}</h2>
                  <p className="text-sm text-muted">
                    {item.userName || "Нэр оруулаагүй"} · {item.userContact} · {item.createdAt.slice(0, 16).replace("T", " ")}
                  </p>
                </div>
                <div className="flex flex-wrap gap-2">
                  <Badge tone={statusTone(item.status)}>{statusLabel[item.status]}</Badge>
                  {(item.result?.riskLevel || item.aiRiskHint) && (
                    <Badge tone={riskTone(item.result?.riskLevel || item.aiRiskHint)}>
                      {riskLabel[(item.result?.riskLevel || item.aiRiskHint)!]}
                    </Badge>
                  )}
                </div>
              </Card>
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}
