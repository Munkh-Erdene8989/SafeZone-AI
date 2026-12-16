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

export interface AdviceItem {
  id: string;
  title: string;
  detail: string;
  severity: AdviceSeverity;
  photoId: string | null;
  source: "ai" | "admin";
}

export interface Finding {
  id: string;
  photoId: string | null;
  title: string;
  detail: string;
  severity: AdviceSeverity;
}

export interface AiAnalysis {
  score: number;
  riskLevel: RiskLevel;
  summary: string;
  categoryScores: CategoryScores;
  photoQuality: { sufficient: boolean; notes: string };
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
  email?: string;
  jobTitle: string;
  workplace: string;
  organization?: string;
  role: Role;
  profileComplete: boolean;
  createdAt: string;
  updatedAt: string;
}

export function organizationName(profile: Pick<UserProfile, "organization" | "workplace"> | null | undefined) {
  return (profile?.organization || profile?.workplace || "").trim();
}

export function isProfileComplete(profile: UserProfile | null | undefined) {
  if (!profile) return false;
  const email = (profile.email || "").trim();
  return (
    profile.name.trim().length >= 2 &&
    /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) &&
    profile.jobTitle.trim().length >= 2 &&
    organizationName(profile).length >= 2
  );
}

export interface Inspection {
  id: string;
  userId: string;
  userName: string;
  userContact: string;
  title: string;
  location: string;
  note: string;
  photos: PhotoRef[];
  status: InspectionStatus;
  retakeReason: string | null;
  photoQualityFlag: string | null;
  aiRiskHint: RiskLevel | null;
  result: PublishedResult | null;
  progress: Record<string, ProgressEntry>;
  followUpStatus: FollowUpStatus;
  nextCheckAt: string | null;
  createdAt: string;
  updatedAt: string;
  publishedAt: string | null;
}

export interface InspectionPrivate {
  ai: AiAnalysis | null;
  analysisError: string | null;
  internalNote: string;
  reviewedBy: string | null;
  reviewedAt: string | null;
}

export interface AuditEntry {
  id: string;
  action: string;
  actorId: string;
  inspectionId: string | null;
  detail: string;
  createdAt: string;
}
