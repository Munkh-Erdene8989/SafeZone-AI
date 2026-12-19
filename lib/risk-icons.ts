import data from "./signs.json";
import type { RiskLevel } from "./types";

export type SignType = "warning" | "prohibition" | "mandatory" | "fire" | "safe";

export interface SafetySign {
  id: string;
  type: SignType;
  name_mn: string;
  app_category: string;
  keywords: string[];
  default_level: string | null;
  svg: string;
  png: string;
}

export interface RiskLevelSign {
  id: RiskLevel;
  name_mn: string;
  color: string;
  svg: string;
}

export const SIGNS = data.signs as SafetySign[];
export const LEVELS = data.levels as RiskLevelSign[];

function tokensOf(text: string) {
  return text.split(/[^\p{L}\p{N}]+/u).filter(Boolean);
}

function keywordScore(text: string, keyword: string) {
  const needle = keyword.toLowerCase().trim();
  if (!needle) return 0;
  if (needle.includes(" ")) return text.includes(needle) ? needle.length : 0;
  if (needle.length <= 4) {
    return tokensOf(text).includes(needle) ? needle.length : 0;
  }
  return text.includes(needle) ? needle.length : 0;
}

export function pickSigns(title = "", description = "", max = 2) {
  const text = `${title} ${description}`.toLowerCase();
  const scored = SIGNS.filter((sign) => sign.id !== "general-warning")
    .map((sign) => ({
      sign,
      score: sign.keywords.reduce((sum, keyword) => sum + keywordScore(text, keyword), 0),
    }))
    .filter((item) => item.score > 0)
    .sort((a, b) => b.score - a.score)
    .map((item) => item.sign);

  if (scored.length) return scored.slice(0, max);
  return SIGNS.filter((sign) => sign.id === "general-warning");
}

export function signSrc(sign: SafetySign) {
  return `/signs/${sign.svg}`;
}

export function levelBadge(level: RiskLevel | string | null | undefined) {
  return LEVELS.find((item) => item.id === level) || LEVELS[1];
}

export function levelSrc(level: RiskLevel | string | null | undefined) {
  return `/signs/${levelBadge(level).svg}`;
}
