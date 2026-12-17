import Anthropic from "@anthropic-ai/sdk";
import type { AdviceItem, AiAnalysis, Finding, PhotoRef, RiskLevel } from "./types";

const MODEL = "claude-sonnet-5-5";
const MAX_TOKENS = 12000;

const ANALYSIS_SCHEMA = {
  type: "object",
  additionalProperties: false,
  required: ["score", "riskLevel", "summary", "categoryScores", "photoQuality", "findings", "advice"],
  properties: {
    score: { type: "integer", description: "0-100" },
    riskLevel: { type: "string", enum: ["low", "medium", "high", "critical"] },
    summary: { type: "string" },
    categoryScores: {
      type: "object",
      additionalProperties: false,
      required: ["ppe", "equipment", "environment", "housekeeping", "fireElectrical"],
      properties: {
        ppe: { type: "integer", description: "0-100" },
        equipment: { type: "integer", description: "0-100" },
        environment: { type: "integer", description: "0-100" },
        housekeeping: { type: "integer", description: "0-100" },
        fireElectrical: { type: "integer", description: "0-100" },
      },
    },
    photoQuality: {
      type: "object",
      additionalProperties: false,
      required: ["sufficient", "notes"],
      properties: {
        sufficient: { type: "boolean" },
        notes: { type: "string" },
      },
    },
    findings: {
      type: "array",
      items: {
        type: "object",
        additionalProperties: false,
        required: ["id", "photoId", "title", "detail", "severity"],
        properties: {
          id: { type: "string" },
          photoId: { type: "string" },
          title: { type: "string" },
          detail: { type: "string" },
          severity: { type: "string", enum: ["urgent", "attention", "recommendation"] },
        },
      },
    },
    advice: {
      type: "array",
      items: {
        type: "object",
        additionalProperties: false,
        required: ["id", "photoId", "title", "detail", "severity"],
        properties: {
          id: { type: "string" },
          photoId: { type: "string" },
          title: { type: "string" },
          detail: { type: "string" },
          severity: { type: "string", enum: ["urgent", "attention", "recommendation"] },
        },
      },
    },
  },
};

function clampScore(value: unknown): number {
  const number = typeof value === "number" ? value : Number(value);
  if (!Number.isFinite(number)) return 0;
  return Math.max(0, Math.min(100, Math.round(number)));
}

function asRisk(value: unknown): RiskLevel {
  if (value === "low" || value === "medium" || value === "high" || value === "critical") {
    return value;
  }
  return "medium";
}

function asSeverity(value: unknown): AdviceItem["severity"] {
  if (value === "urgent" || value === "attention" || value === "recommendation") {
    return value;
  }
  return "attention";
}

function stripTrailingCommas(text: string): string {
  let result = "";
  let inString = false;
  let escaped = false;

  for (let index = 0; index < text.length; index += 1) {
    const char = text[index];
    if (inString) {
      result += char;
      if (escaped) escaped = false;
      else if (char === "\\") escaped = true;
      else if (char === "\"") inString = false;
      continue;
    }
    if (char === "\"") {
      inString = true;
      result += char;
      continue;
    }
    if (char === ",") {
      let next = index + 1;
      while (next < text.length && /\s/.test(text[next])) next += 1;
      if (text[next] === "}" || text[next] === "]") continue;
    }
    result += char;
  }

  return result;
}

function extractBalancedObjects(text: string): string[] {
  const objects: string[] = [];
  for (let start = 0; start < text.length; start += 1) {
    if (text[start] !== "{") continue;
    let depth = 0;
    let inString = false;
    let escaped = false;
    for (let index = start; index < text.length; index += 1) {
      const char = text[index];
      if (inString) {
        if (escaped) escaped = false;
        else if (char === "\\") escaped = true;
        else if (char === "\"") inString = false;
        continue;
      }
      if (char === "\"") {
        inString = true;
        continue;
      }
      if (char === "{") depth += 1;
      if (char === "}") {
        depth -= 1;
        if (depth === 0) {
          objects.push(text.slice(start, index + 1));
          break;
        }
      }
    }
  }
  return objects;
}

function tryParseJson(text: string): unknown | null {
  const candidates = [text, stripTrailingCommas(text)];
  for (const candidate of candidates) {
    try {
      return JSON.parse(candidate);
    } catch {
      // Try the next cleaned candidate.
    }
  }
  return null;
}

function asAnalysisObject(value: unknown): Record<string, unknown> | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const data = value as Record<string, unknown>;
  if ("score" in data || "advice" in data || "findings" in data || "summary" in data) return data;
  return null;
}

function extractJson(text: string): unknown {
  const trimmed = text.trim();
  const direct = asAnalysisObject(tryParseJson(trimmed));
  if (direct) return direct;

  const fenced = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/);
  if (fenced) {
    const parsedFence = asAnalysisObject(tryParseJson(fenced[1].trim()));
    if (parsedFence) return parsedFence;
  }

  const objects = extractBalancedObjects(trimmed)
    .map((item) => asAnalysisObject(tryParseJson(item)))
    .filter((item): item is Record<string, unknown> => Boolean(item));

  if (objects.length) return objects[objects.length - 1];

  throw new Error("Шалгалтын хариу уншигдсангүй. Дахин шалгана уу.");
}

function normalizeAnalysis(raw: unknown, photos: PhotoRef[]): AiAnalysis {
  const data = (raw || {}) as Record<string, unknown>;
  const photoIds = new Set(photos.map((photo) => photo.id));
  const category = (data.categoryScores || {}) as Record<string, unknown>;

  const findings: Finding[] = Array.isArray(data.findings)
    ? data.findings.slice(0, 12).map((item, index) => {
        const finding = (item || {}) as Record<string, unknown>;
        const photoId = typeof finding.photoId === "string" && photoIds.has(finding.photoId)
          ? finding.photoId
          : photos[0]?.id || null;
        return {
          id: typeof finding.id === "string" ? finding.id : `f${index + 1}`,
          photoId,
          title: String(finding.title || "Олсон эрсдэл"),
          detail: String(finding.detail || ""),
          severity: asSeverity(finding.severity),
        };
      })
    : [];

  const advice: AdviceItem[] = Array.isArray(data.advice)
    ? data.advice.slice(0, 12).map((item, index) => {
        const adviceItem = (item || {}) as Record<string, unknown>;
        const photoId = typeof adviceItem.photoId === "string" && photoIds.has(adviceItem.photoId)
          ? adviceItem.photoId
          : photos[0]?.id || null;
        return {
          id: typeof adviceItem.id === "string" ? adviceItem.id : `a${index + 1}`,
          title: String(adviceItem.title || "Зөвлөгөө"),
          detail: String(adviceItem.detail || ""),
          severity: asSeverity(adviceItem.severity),
          photoId,
          source: "ai" as const,
        };
      })
    : [];

  const quality = (data.photoQuality || {}) as Record<string, unknown>;

  return {
    score: clampScore(data.score),
    riskLevel: asRisk(data.riskLevel),
    summary: String(data.summary || "Дүгнэлт хараахан гараагүй."),
    categoryScores: {
      ppe: clampScore(category.ppe),
      equipment: clampScore(category.equipment),
      environment: clampScore(category.environment),
      housekeeping: clampScore(category.housekeeping),
      fireElectrical: clampScore(category.fireElectrical),
    },
    photoQuality: {
      sufficient: quality.sufficient !== false,
      notes: String(quality.notes || ""),
    },
    findings,
    advice,
    model: MODEL,
    analyzedAt: new Date().toISOString(),
  };
}

export function demoAnalysis(photos: PhotoRef[]): AiAnalysis {
  const photoId = photos[0]?.id || null;
  return {
    score: 68,
    riskLevel: "medium",
    summary:
      "Зураг дээр ажлын орчны эмх цэгц дунд зэрэг, зарим хамгаалалт дутуу харагдаж байна. Энэ бол туршилтын дүгнэлт.",
    categoryScores: {
      ppe: 62,
      equipment: 70,
      environment: 66,
      housekeeping: 74,
      fireElectrical: 60,
    },
    photoQuality: {
      sufficient: true,
      notes: "Туршилтын орчинд жишээ шалгалт ашиглав.",
    },
    findings: [
      {
        id: "f1",
        photoId,
        title: "Хамгаалалтын хэрэгсэл дутуу",
        detail: "Ажлын бүсэд хамгаалалтын малгай, бээлий тод харагдахгүй байна.",
        severity: "attention",
      },
    ],
    advice: [
      {
        id: "a1",
        title: "Хамгаалах хэрэгслээ бүрэн өмсөх",
        detail: "Ажил эхлэхийн өмнө малгай, бээлий, хамгаалалтын гутлаа шалгаж өмсөнө.",
        severity: "urgent",
        photoId,
        source: "ai",
      },
      {
        id: "a2",
        title: "Гарц, орчныг чөлөөлөх",
        detail: "Явган зам, гарцын орчимд байгаа зүйлсийг зайлуулж, гулгах эрсдэлийг бууруулна.",
        severity: "attention",
        photoId,
        source: "ai",
      },
      {
        id: "a3",
        title: "Гал унтраагуурын хүртээмжийг шалгах",
        detail: "Гал унтраагуур харагдахуйц, хаалтгүй байрлалд байгаа эсэхийг шалгана.",
        severity: "recommendation",
        photoId,
        source: "ai",
      },
    ],
    model: "local-demo",
    analyzedAt: new Date().toISOString(),
  };
}

function messageText(message: Anthropic.Messages.Message): string {
  return message.content
    .filter((block) => block.type === "text")
    .map((block) => block.text)
    .join("\n");
}

function buildPrompt(input: {
  photos: Array<PhotoRef & { mediaType: "image/jpeg" | "image/png" | "image/webp" | "image/gif"; base64: string }>;
  title: string;
  location: string;
  note: string;
}): Anthropic.Messages.ContentBlockParam[] {
  const content: Anthropic.Messages.ContentBlockParam[] = [];

  input.photos.forEach((photo, index) => {
    content.push({
      type: "text",
      text: `Зураг ${index + 1}. id=${photo.id}. төрөл=${photo.kind}.`,
    });
    content.push({
      type: "image",
      source: {
        type: "base64",
        media_type: photo.mediaType,
        data: photo.base64,
      },
    });
  });

  content.push({
    type: "text",
    text: `Та хөдөлмөрийн аюулгүй байдал, эрүүл ахуйн мэргэжилтэн. Өгсөн зургуудыг хамтад нь шинжил.

Хүсэлтийн мэдээлэл:
- Гарчиг: ${input.title || "байхгүй"}
- Байршил: ${input.location || "байхгүй"}
- Тэмдэглэл: ${input.note || "байхгүй"}

Хариуг өгсөн JSON бүтцээр буцаа. Жишээ:
{
  "score": 68,
  "riskLevel": "medium",
  "summary": "монгол дүгнэлт",
  "categoryScores": {
    "ppe": 62,
    "equipment": 70,
    "environment": 66,
    "housekeeping": 74,
    "fireElectrical": 60
  },
  "photoQuality": { "sufficient": true, "notes": "" },
  "findings": [{ "id": "f1", "photoId": "зургийн id", "title": "олсон эрсдэл", "detail": "тайлбар", "severity": "attention" }],
  "advice": [{ "id": "a1", "photoId": "зургийн id", "title": "зөвлөгөө", "detail": "хийх ажил", "severity": "urgent" }]
}

Дүрэм:
- Бүх текст монгол хэлээр байна.
- score болон categoryScores 0-100 хооронд байна.
- riskLevel нь low, medium, high, critical-ийн аль нэг.
- severity нь urgent, attention, recommendation-ийн аль нэг.
- photoId нь дээрх зургийн id байна.
- Зөвхөн зурагт харагдаж буй зүйлд тулгуурла. Таамаглалыг тодорхой хэл.
- 3-8 зөвлөгөө өг. Зөвлөгөө бүр хэрэгжүүлэхүйц байна.
- Энэ нь мэргэжлийн хяналтын дүгнэлт биш, зөвлөмж гэдгийг summary-д бүү нуу.
- Think the problem through before you answer.`,
  });

  return content;
}

async function requestAnalysis(
  client: Anthropic,
  content: Anthropic.Messages.ContentBlockParam[],
): Promise<unknown> {
  const message = await client.messages.create({
    model: MODEL,
    max_tokens: MAX_TOKENS,
    thinking: { type: "adaptive" },
    system: "Think the problem through before you answer.",
    output_config: {
      effort: "high",
      format: {
        type: "json_schema",
        schema: ANALYSIS_SCHEMA,
      },
    },
    messages: [{ role: "user", content }],
  });

  if (message.stop_reason === "max_tokens") {
    throw new Error("Шалгалтын хариу тасарсан. Дахин шалгана уу.");
  }

  return extractJson(messageText(message));
}

export async function analyzePhotos(input: {
  photos: Array<PhotoRef & { mediaType: "image/jpeg" | "image/png" | "image/webp" | "image/gif"; base64: string }>;
  title: string;
  location: string;
  note: string;
}): Promise<AiAnalysis> {
  const apiKey = process.env.ANTHROPIC_API_KEY || "";
  if (!apiKey) {
    if (process.env.FUNCTIONS_EMULATOR === "true") {
      return demoAnalysis(input.photos);
    }
    throw new Error("Шалгалтын тохиргоо дутуу байна.");
  }

  const client = new Anthropic({ apiKey });
  const content = buildPrompt(input);

  try {
    return normalizeAnalysis(await requestAnalysis(client, content), input.photos);
  } catch (error) {
    console.error("analysis attempt failed", error);
    return normalizeAnalysis(await requestAnalysis(client, content), input.photos);
  }
}
