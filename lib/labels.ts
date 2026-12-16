import type {
  AdviceSeverity,
  FollowUpStatus,
  InspectionStatus,
  PhotoKind,
  RiskLevel,
} from "./types";

export const statusLabel: Record<InspectionStatus, string> = {
  draft: "Ноорог",
  analyzing: "Шинжилж байна",
  pending_review: "Хянагдаж байна",
  needs_retake: "Дахин зураг хэрэгтэй",
  published: "Үр дүн гарсан",
  failed: "Шинжилгээ амжилтгүй",
};

export const riskLabel: Record<RiskLevel, string> = {
  low: "Бага",
  medium: "Дунд",
  high: "Өндөр",
  critical: "Ноцтой",
};

export const severityLabel: Record<AdviceSeverity, string> = {
  urgent: "Яаралтай",
  attention: "Анхаарах",
  recommendation: "Зөвлөмж",
};

export const kindLabel: Record<PhotoKind, string> = {
  equipment: "Тоног төхөөрөмж",
  environment: "Орчин",
  ppe: "Хамгаалах хэрэгсэл",
};

export const followUpLabel: Record<FollowUpStatus, string> = {
  none: "Эхлээгүй",
  in_progress: "Хийгдэж байна",
  submitted: "Биелүүлсэн",
  closed: "Хаасан",
};

export const categoryLabel = {
  ppe: "Хамгаалах хэрэгсэл",
  equipment: "Тоног төхөөрөмж",
  environment: "Орчин",
  housekeeping: "Эмх цэгц",
  fireElectrical: "Гал, цахилгаан",
} as const;

export const photoGuide = [
  "Ажлын бүсийн ерөнхий байдал, гарц, явган зам",
  "Тоног төхөөрөмжийн хамгаалалт, унтраалга, кабель",
  "Хамгаалалтын малгай, бээлий, гутал, нүдний шил",
  "Гал унтраагуур, цахилгаан самбар, анхааруулах тэмдэг",
  "Шал, асгаралт, эмх цэгц, гэрэлтүүлэг",
];
