export type Role = "user" | "admin";

export type InspectionStatus =
  | "draft"
  | "analyzing"
  | "pending_review"
  | "needs_retake"
  | "published"
  | "failed";

export type PhotoKind = "equipment" | "environment" | "ppe";

export type RiskLevel = "low" | "medium" | "high" | "critical";

export type AdviceSeverity = "urgent" | "attention" | "recommendation";

export type FollowUpStatus = "none" | "in_progress" | "submitted" | "closed";

export interface PhotoRef {
  id: string;
  path: string;
  kind: PhotoKind;
}

export interface CategoryScores {
  ppe: number;
  equipment: number;
  environment: number;
  housekeeping: number;
  fireElectrical: number;
}

export interface Finding {
  id: string;
  photoId: string | null;
  title: string;
  detail: string;
  severity: AdviceSeverity;
}

export interface AdviceItem {
  id: string;
  title: string;
  detail: string;
  severity: AdviceSeverity;
  photoId: string | null;
  source: "ai" | "admin";
}

export interface AiAnalysis {
  score: number;
  riskLevel: RiskLevel;
  summary: string;
  categoryScores: CategoryScores;
  photoQuality: {
    sufficient: boolean;
    notes: string;
  };
  findings: Finding[];
  advice: AdviceItem[];
  model: string;
  analyzedAt: string;
}

export interface PublishedResult {
  score: number;
  riskLevel: RiskLevel;
  summary: string;
  categoryScores: CategoryScores;
  advice: AdviceItem[];
}

export interface ProgressEntry {
  done: boolean;
  doneAt: string | null;
  photoPath: string | null;
}

export interface UserProfile {
  uid: string;
  contact: string;
  channel: "sms" | "email";
  name: string;
  email: string;
  jobTitle: string;
  workplace: string;
  organization: string;
  role: Role;
  profileComplete: boolean;
  createdAt: string;
  updatedAt: string;
}
