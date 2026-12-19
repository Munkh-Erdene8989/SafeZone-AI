import { levelBadge, levelSrc } from "@/lib/risk-icons";
import type { RiskLevel } from "@/lib/types";

export function RiskBadge({ level }: { level: RiskLevel | string | null | undefined }) {
  const badge = levelBadge(level);
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img src={levelSrc(level)} alt={`Эрсдэл: ${badge.name_mn}`} className="h-7 w-auto" />
  );
}
