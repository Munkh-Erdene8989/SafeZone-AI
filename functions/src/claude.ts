import Anthropic from "@anthropic-ai/sdk";
import type { AdviceItem, AiAnalysis, Finding, PhotoRef, RiskLevel } from "./types";

const MODEL = "claude-sonnet-5-5";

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

function extractJson(text: string): unknown {
  const fenced = text.match(/```(?:json)?\s*([\s\S]*?)```/);
  const raw = fenced ? fenced[1] : text;
  const start = raw.indexOf("{");
  const end = raw.lastIndexOf("}");
  if (start === -1 || end === -1) {
    throw new Error("Claude JSON хариу өгсөнгүй.");
  }
  return JSON.parse(raw.slice(start, end + 1));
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
          title: String(finding.title || "Олдвор"),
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
    summary: String(data.summary || "Шинжилгээний дүгнэлт байхгүй."),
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
      "Зураг дээр ажлын орчны эмх цэгц дунд зэрэг, зарим хамгаалалт дутуу харагдаж байна. Энэ бол локал туршилтын дүгнэлт.",
    categoryScores: {
      ppe: 62,
      equipment: 70,
      environment: 66,
      housekeeping: 74,
      fireElectrical: 60,
    },
    photoQuality: {
      sufficient: true,
      notes: "Локал орчинд Claude түлхүүргүй тул жишээ шинжилгээ ашиглав.",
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
    throw new Error("ANTHROPIC_API_KEY тохируулаагүй байна.");
  }

  const client = new Anthropic({ apiKey });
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
    text: `Та хөдөлмөрийн аюулгүй байдал, эрүүл ахуйн мэргэжилтэн. Өгсөн зургуудыг хамтад нь шинжилж, зөвхөн JSON буцаа.

Хүсэлтийн мэдээлэл:
- Гарчиг: ${input.title || "байхгүй"}
- Байршил: ${input.location || "байхгүй"}
- Тэмдэглэл: ${input.note || "байхгүй"}

JSON бүтэц:
{
  "score": 0-100,
  "riskLevel": "low" | "medium" | "high" | "critical",
  "summary": "монгол дүгнэлт",
  "categoryScores": {
    "ppe": 0-100,
    "equipment": 0-100,
    "environment": 0-100,
    "housekeeping": 0-100,
    "fireElectrical": 0-100
  },
  "photoQuality": { "sufficient": true, "notes": "зураг хангалтгүй бол шалтгаан" },
  "findings": [{ "id": "f1", "photoId": "зургийн id", "title": "", "detail": "", "severity": "urgent" | "attention" | "recommendation" }],
  "advice": [{ "id": "a1", "photoId": "зургийн id", "title": "", "detail": "", "severity": "urgent" | "attention" | "recommendation" }]
}

Дүрэм:
- Бүх текст монгол хэлээр байна.
- Зөвхөн зурагт харагдаж буй зүйлд тулгуурла. Таамаглалыг тодорхой хэл.
- 3-8 зөвлөгөө өг. Зөвлөгөө бүр хэрэгжүүлэхүйц байна.
- Энэ нь мэргэжлийн хяналтын дүгнэлт биш, зөвлөмж гэдгийг summary-д бүү нуу.
- JSON-оос өөр текст битгий бич.`,
  });

  const message = await client.messages.create({
    model: MODEL,
    max_tokens: 2500,
    messages: [{ role: "user", content }],
  });

  const text = message.content
    .filter((block) => block.type === "text")
    .map((block) => block.text)
    .join("\n");

  return normalizeAnalysis(extractJson(text), input.photos);
}
