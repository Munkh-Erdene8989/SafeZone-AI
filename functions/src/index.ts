import { getApps, initializeApp } from "firebase-admin/app";
import { getAuth } from "firebase-admin/auth";
import { getFirestore } from "firebase-admin/firestore";
import { getStorage } from "firebase-admin/storage";
import { defineSecret } from "firebase-functions/params";
import { onRequest } from "firebase-functions/v2/https";
import { analyzePhotos } from "./claude";
import type {
  AdviceItem,
  AiAnalysis,
  FollowUpStatus,
  InspectionStatus,
  PhotoKind,
  PhotoRef,
  ProgressEntry,
  PublishedResult,
  RiskLevel,
  Role,
  UserProfile,
} from "./types";
import { checkVerification, createVerification, sendNotice, WeSendError, wesendConfigured } from "./wesend";

if (!getApps().length) {
  initializeApp();
}

const db = getFirestore();
const wesendApiKey = defineSecret("WESEND_API_KEY");
const anthropicApiKey = defineSecret("ANTHROPIC_API_KEY");

const PHOTO_KINDS: PhotoKind[] = ["equipment", "environment", "ppe"];

class HttpError extends Error {
  status: number;
  code: string;

  constructor(status: number, code: string, message: string) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

function nowIso() {
  return new Date().toISOString();
}

function normalizeContact(raw: string): { contact: string; channel: "sms" | "email" } {
  const value = raw.trim();
  if (value.includes("@")) {
    const email = value.toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      throw new HttpError(400, "invalid_contact", "Имэйл хаяг буруу байна.");
    }
    return { contact: email, channel: "email" };
  }

  const digits = value.replace(/\D/g, "");
  const phone = digits.startsWith("976") && digits.length === 11 ? digits.slice(3) : digits;
  if (!/^\d{8}$/.test(phone)) {
    throw new HttpError(400, "invalid_contact", "Утасны дугаар 8 оронтой байна.");
  }
  return { contact: phone, channel: "sms" };
}

function adminContacts(): Set<string> {
  return new Set(
    (process.env.ADMIN_CONTACTS || "")
      .split(",")
      .map((item) => item.trim().toLowerCase())
      .filter(Boolean)
      .map((item) => (item.includes("@") ? item : item.replace(/\D/g, "").replace(/^976/, ""))),
  );
}

function uidFor(contact: string) {
  return `u_${Buffer.from(contact).toString("hex").slice(0, 40)}`;
}

async function readBody(req: { body?: unknown; rawBody?: Buffer }) {
  if (req.body && typeof req.body === "object") return req.body as Record<string, unknown>;
  if (req.rawBody) {
    try {
      return JSON.parse(req.rawBody.toString("utf8")) as Record<string, unknown>;
    } catch {
      throw new HttpError(400, "invalid_json", "Хүсэлтийн өгөгдөл буруу байна.");
    }
  }
  return {};
}

async function requireUser(req: { headers: { authorization?: string } }) {
  const header = req.headers.authorization || "";
  const token = header.startsWith("Bearer ") ? header.slice(7) : "";
  if (!token) throw new HttpError(401, "unauthenticated", "Нэвтэрч орно уу.");
  try {
    return await getAuth().verifyIdToken(token);
  } catch {
    throw new HttpError(401, "unauthenticated", "Нэвтрэлт хүчингүй байна.");
  }
}

async function requireAdmin(req: { headers: { authorization?: string } }) {
  const decoded = await requireUser(req);
  if (decoded.admin !== true) {
    throw new HttpError(403, "forbidden", "Админ эрх шаардлагатай.");
  }
  return decoded;
}

async function writeAudit(action: string, actorId: string, inspectionId: string | null, detail: string) {
  await db.collection("audit").add({
    action,
    actorId,
    inspectionId,
    detail,
    createdAt: nowIso(),
  });
}

async function enforceRateLimit(key: string, limit: number, windowMs: number) {
  const ref = db.collection("rateLimits").doc(key);
  await db.runTransaction(async (tx) => {
    const snap = await tx.get(ref);
    const current = snap.data() as { count?: number; resetAt?: number } | undefined;
    const now = Date.now();
    if (!current || !current.resetAt || current.resetAt < now) {
      tx.set(ref, { count: 1, resetAt: now + windowMs });
      return;
    }
    if ((current.count || 0) >= limit) {
      throw new HttpError(429, "rate_limited", "Хэт олон оролдлого хийлээ. Түр хүлээнэ үү.");
    }
    tx.update(ref, { count: (current.count || 0) + 1 });
  });
}

async function loadProfile(uid: string): Promise<UserProfile> {
  const snap = await db.collection("users").doc(uid).get();
  if (!snap.exists) throw new HttpError(404, "not_found", "Хэрэглэгч олдсонгүй.");
  return snap.data() as UserProfile;
}

function publicInspection(id: string, data: FirebaseFirestore.DocumentData) {
  return { id, ...data };
}

async function downloadPhoto(path: string) {
  const file = getStorage().bucket().file(path);
  const [buffer] = await file.download();
  const [metadata] = await file.getMetadata();
  const contentType = metadata.contentType || "image/jpeg";
  const mediaType =
    contentType === "image/png" || contentType === "image/webp" || contentType === "image/gif"
      ? contentType
      : "image/jpeg";
  return { buffer, mediaType: mediaType as "image/jpeg" | "image/png" | "image/webp" | "image/gif" };
}

async function runAnalysis(inspectionId: string) {
  const ref = db.collection("inspections").doc(inspectionId);
  const snap = await ref.get();
  if (!snap.exists) throw new HttpError(404, "not_found", "Хүсэлт олдсонгүй.");
  const inspection = snap.data()!;
  const photos = (inspection.photos || []) as PhotoRef[];
  if (!photos.length) throw new HttpError(400, "no_photos", "Зураг байхгүй байна.");

  await ref.update({ status: "analyzing" satisfies InspectionStatus, updatedAt: nowIso() });

  try {
    const prepared = [];
    for (const photo of photos) {
      const downloaded = await downloadPhoto(photo.path);
      prepared.push({
        ...photo,
        mediaType: downloaded.mediaType,
        base64: downloaded.buffer.toString("base64"),
      });
    }

    const analysis = await analyzePhotos({
      photos: prepared,
      title: String(inspection.title || ""),
      location: String(inspection.location || ""),
      note: String(inspection.note || ""),
    });

    await db.collection("inspectionPrivate").doc(inspectionId).set(
      {
        ai: analysis,
        analysisError: null,
        updatedAt: nowIso(),
      },
      { merge: true },
    );

    await ref.update({
      status: "pending_review" satisfies InspectionStatus,
      aiRiskHint: analysis.riskLevel,
      photoQualityFlag: analysis.photoQuality.sufficient ? null : analysis.photoQuality.notes || "Зураг хангалтгүй",
      updatedAt: nowIso(),
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Шинжилгээ амжилтгүй.";
    await db.collection("inspectionPrivate").doc(inspectionId).set(
      { analysisError: message, updatedAt: nowIso() },
      { merge: true },
    );
    await ref.update({
      status: "failed" satisfies InspectionStatus,
      updatedAt: nowIso(),
    });
    throw error;
  }
}

async function notifyUser(userId: string, smsText: string, emailText: string) {
  try {
    const profile = await loadProfile(userId);
    await sendNotice(profile.contact, profile.channel, profile.channel === "email" ? emailText : smsText);
  } catch (error) {
    console.error("notify failed", error);
  }
}

function sanitizeAdvice(items: unknown, sourceFallback: AdviceItem["source"]): AdviceItem[] {
  if (!Array.isArray(items)) return [];
  return items.slice(0, 20).map((item, index) => {
    const advice = (item || {}) as Record<string, unknown>;
    const severity = advice.severity;
    return {
      id: typeof advice.id === "string" ? advice.id : `pub_${index + 1}`,
      title: String(advice.title || "").slice(0, 160),
      detail: String(advice.detail || "").slice(0, 1200),
      severity: (severity === "urgent" || severity === "attention" || severity === "recommendation" ? severity : "attention") as AdviceItem["severity"],
      photoId: typeof advice.photoId === "string" ? advice.photoId : null,
      source: (advice.source === "admin" || sourceFallback === "admin" ? "admin" : "ai") as AdviceItem["source"],
    };
  }).filter((item) => item.title && item.detail);
}

function clampScore(value: unknown) {
  const number = typeof value === "number" ? value : Number(value);
  if (!Number.isFinite(number)) throw new HttpError(400, "invalid_score", "Оноо буруу байна.");
  return Math.max(0, Math.min(100, Math.round(number)));
}

function asRisk(value: unknown): RiskLevel {
  if (value === "low" || value === "medium" || value === "high" || value === "critical") return value;
  throw new HttpError(400, "invalid_risk", "Эрсдэлийн түвшин буруу байна.");
}

export const api = onRequest(
  {
    cors: true,
    timeoutSeconds: 180,
    memory: "1GiB",
    secrets: process.env.FUNCTIONS_EMULATOR === "true" ? [] : [wesendApiKey, anthropicApiKey],
    invoker: "public",
  },
  async (req, res) => {
    try {
      if (req.method === "OPTIONS") {
        res.status(204).send("");
        return;
      }

      const url = new URL(req.url, "http://localhost");
      const apiIndex = url.pathname.lastIndexOf("/api");
      const path = (apiIndex >= 0 ? url.pathname.slice(apiIndex + 4) : url.pathname) || "/";
      const body = req.method === "GET" ? {} : await readBody(req);

      if (req.method === "POST" && path === "/auth/otp") {
        const { contact, channel } = normalizeContact(String(body.to || ""));
        await enforceRateLimit(`otp_${contact}`, 5, 10 * 60 * 1000);

        if (!wesendConfigured()) {
          if (process.env.FUNCTIONS_EMULATOR !== "true") {
            throw new HttpError(500, "missing_key", "WeSend түлхүүр тохируулаагүй байна.");
          }
          const verificationId = `local_${Date.now()}`;
          await db.collection("otpSessions").doc(verificationId).set({
            contact,
            channel,
            local: true,
            expiresAt: Date.now() + 5 * 60 * 1000,
            createdAt: nowIso(),
          });
          res.json({
            verificationId,
            channel,
            expiresAt: new Date(Date.now() + 5 * 60 * 1000).toISOString(),
            sandbox: true,
            localCode: "000000",
          });
          return;
        }

        const verification = await createVerification(contact);
        await db.collection("otpSessions").doc(verification.id).set({
          contact,
          channel: verification.channel,
          local: false,
          expiresAt: Date.parse(verification.expires_at),
          createdAt: nowIso(),
        });
        res.json({
          verificationId: verification.id,
          channel: verification.channel,
          expiresAt: verification.expires_at,
          sandbox: verification.sandbox,
        });
        return;
      }

      if (req.method === "POST" && path === "/auth/verify") {
        const verificationId = String(body.verificationId || "");
        const code = String(body.code || "").trim();
        if (!verificationId || !code) {
          throw new HttpError(400, "invalid_request", "Код болон баталгаажуулалтын дугаар хэрэгтэй.");
        }

        const sessionRef = db.collection("otpSessions").doc(verificationId);
        const sessionSnap = await sessionRef.get();
        if (!sessionSnap.exists) throw new HttpError(404, "not_found", "Баталгаажуулалт олдсонгүй.");
        const session = sessionSnap.data()!;
        if (session.consumed) throw new HttpError(400, "already_used", "Энэ код аль хэдийн ашиглагдсан.");
        if (Number(session.expiresAt) < Date.now()) {
          throw new HttpError(410, "expired", "Кодын хугацаа дууссан.");
        }

        if (session.local) {
          if (process.env.FUNCTIONS_EMULATOR !== "true" || code !== "000000") {
            throw new HttpError(422, "invalid_code", "Код буруу байна.");
          }
        } else {
          const checked = await checkVerification(verificationId, code);
          if (checked.status !== "approved") {
            throw new HttpError(422, "invalid_code", "Код буруу байна.");
          }
        }

        const contact = String(session.contact);
        const channel = session.channel === "email" ? "email" : "sms";
        const uid = uidFor(contact);
        const isAdmin = adminContacts().has(contact.toLowerCase());
        const role: Role = isAdmin ? "admin" : "user";

        try {
          await getAuth().getUser(uid);
        } catch {
          await getAuth().createUser({
            uid,
            displayName: contact,
          });
        }

        await getAuth().setCustomUserClaims(uid, { admin: isAdmin, role });

        const userRef = db.collection("users").doc(uid);
        const existing = await userRef.get();
        if (!existing.exists) {
          const profile: UserProfile = {
            uid,
            contact,
            channel,
            name: "",
            jobTitle: "",
            workplace: "",
            role,
            profileComplete: false,
            createdAt: nowIso(),
            updatedAt: nowIso(),
          };
          await userRef.set(profile);
        } else if (existing.data()?.role !== role) {
          await userRef.update({ role, updatedAt: nowIso() });
        }

        await sessionRef.update({ consumed: true });
        const token = await getAuth().createCustomToken(uid, { admin: isAdmin, role });
        const profile = (await userRef.get()).data() as UserProfile;
        res.json({
          token,
          role,
          profileComplete: Boolean(profile.profileComplete),
        });
        return;
      }

      if (req.method === "POST" && path === "/profile") {
        const user = await requireUser(req);
        const name = String(body.name || "").trim().slice(0, 80);
        const jobTitle = String(body.jobTitle || "").trim().slice(0, 80);
        const workplace = String(body.workplace || "").trim().slice(0, 120);
        if (name.length < 2) throw new HttpError(400, "invalid_profile", "Нэрээ оруулна уу.");
        await db.collection("users").doc(user.uid).update({
          name,
          jobTitle,
          workplace,
          profileComplete: true,
          updatedAt: nowIso(),
        });
        res.json({ ok: true });
        return;
      }

      if (req.method === "POST" && path === "/inspections") {
        const user = await requireUser(req);
        const profile = await loadProfile(user.uid);
        if (!profile.profileComplete) {
          throw new HttpError(400, "profile_required", "Эхлээд профайлаа бөглөнө үү.");
        }
        await enforceRateLimit(`inspect_${user.uid}`, 20, 24 * 60 * 60 * 1000);

        const title = String(body.title || "").trim().slice(0, 120);
        const location = String(body.location || "").trim().slice(0, 120);
        const note = String(body.note || "").trim().slice(0, 800);
        if (!title) throw new HttpError(400, "invalid_title", "Шалгалтын нэр оруулна уу.");

        const ref = db.collection("inspections").doc();
        await ref.set({
          userId: user.uid,
          userName: profile.name,
          userContact: profile.contact,
          title,
          location,
          note,
          photos: [],
          status: "draft" satisfies InspectionStatus,
          retakeReason: null,
          photoQualityFlag: null,
          aiRiskHint: null,
          result: null,
          progress: {},
          followUpStatus: "none" satisfies FollowUpStatus,
          nextCheckAt: null,
          createdAt: nowIso(),
          updatedAt: nowIso(),
          publishedAt: null,
        });
        await db.collection("inspectionPrivate").doc(ref.id).set({
          ai: null,
          analysisError: null,
          internalNote: "",
          reviewedBy: null,
          reviewedAt: null,
          createdAt: nowIso(),
        });
        res.json({ id: ref.id });
        return;
      }

      const inspectionMatch = path.match(/^\/inspections\/([^/]+)(?:\/(submit|progress|followup))?$/);
      if (inspectionMatch && req.method === "POST") {
        const user = await requireUser(req);
        const inspectionId = inspectionMatch[1];
        const action = inspectionMatch[2];
        const ref = db.collection("inspections").doc(inspectionId);
        const snap = await ref.get();
        if (!snap.exists) throw new HttpError(404, "not_found", "Хүсэлт олдсонгүй.");
        const inspection = snap.data()!;
        if (inspection.userId !== user.uid && user.admin !== true) {
          throw new HttpError(403, "forbidden", "Энэ хүсэлтэд хандах эрхгүй.");
        }

        if (action === "submit") {
          if (inspection.userId !== user.uid) {
            throw new HttpError(403, "forbidden", "Зөвхөн эзэмшигч илгээнэ.");
          }
          if (!["draft", "needs_retake", "failed"].includes(inspection.status)) {
            throw new HttpError(400, "invalid_status", "Энэ хүсэлтийг дахин илгээх боломжгүй.");
          }
          const photosRaw = Array.isArray(body.photos) ? body.photos : [];
          if (photosRaw.length < 1 || photosRaw.length > 8) {
            throw new HttpError(400, "invalid_photos", "1-ээс 8 зураг илгээнэ үү.");
          }
          const photos: PhotoRef[] = photosRaw.map((item, index) => {
            const photo = (item || {}) as Record<string, unknown>;
            const kind = photo.kind;
            const photoPath = String(photo.path || "");
            const prefix = `inspections/${user.uid}/${inspectionId}/`;
            if (!photoPath.startsWith(prefix) || photoPath.includes("..")) {
              throw new HttpError(400, "invalid_path", "Зургийн зам буруу байна.");
            }
            if (!PHOTO_KINDS.includes(kind as PhotoKind)) {
              throw new HttpError(400, "invalid_kind", "Зургийн төрөл буруу байна.");
            }
            return {
              id: typeof photo.id === "string" ? photo.id : `p${index + 1}`,
              path: photoPath,
              kind: kind as PhotoKind,
            };
          });

          await ref.update({
            photos,
            status: "analyzing" satisfies InspectionStatus,
            retakeReason: null,
            updatedAt: nowIso(),
          });

          try {
            await runAnalysis(inspectionId);
          } catch (error) {
            console.error(error);
          }

          const updated = await ref.get();
          res.json(publicInspection(inspectionId, updated.data()!));
          return;
        }

        if (action === "progress") {
          if (inspection.status !== "published") {
            throw new HttpError(400, "invalid_status", "Нийтлэгдсэн зөвлөгөөг л тэмдэглэнэ.");
          }
          const adviceId = String(body.adviceId || "");
          const advice = ((inspection.result as PublishedResult | null)?.advice || []) as AdviceItem[];
          if (!advice.some((item) => item.id === adviceId)) {
            throw new HttpError(400, "invalid_advice", "Зөвлөгөө олдсонгүй.");
          }
          const photoPath = body.photoPath ? String(body.photoPath) : null;
          if (photoPath) {
            const prefix = `inspections/${inspection.userId}/${inspectionId}/`;
            if (!photoPath.startsWith(prefix)) {
              throw new HttpError(400, "invalid_path", "Зургийн зам буруу байна.");
            }
          }
          const progress = { ...(inspection.progress || {}) } as Record<string, ProgressEntry>;
          const done = body.done !== false;
          progress[adviceId] = {
            done,
            doneAt: done ? nowIso() : null,
            photoPath: photoPath || progress[adviceId]?.photoPath || null,
          };
          const allDone = advice.every((item) => progress[item.id]?.done);
          await ref.update({
            progress,
            followUpStatus: (allDone ? "submitted" : "in_progress") satisfies FollowUpStatus,
            updatedAt: nowIso(),
          });
          res.json({ ok: true, followUpStatus: allDone ? "submitted" : "in_progress" });
          return;
        }
      }

      if (req.method === "GET" && path.startsWith("/admin/inspections/")) {
        await requireAdmin(req);
        const inspectionId = path.split("/")[3];
        const [inspectionSnap, privateSnap] = await Promise.all([
          db.collection("inspections").doc(inspectionId).get(),
          db.collection("inspectionPrivate").doc(inspectionId).get(),
        ]);
        if (!inspectionSnap.exists) throw new HttpError(404, "not_found", "Хүсэлт олдсонгүй.");
        res.json({
          inspection: publicInspection(inspectionId, inspectionSnap.data()!),
          private: privateSnap.data() || null,
        });
        return;
      }

      const adminMatch = path.match(/^\/admin\/inspections\/([^/]+)\/(publish|retake|reanalyze|close-followup)$/);
      if (adminMatch && req.method === "POST") {
        const admin = await requireAdmin(req);
        const inspectionId = adminMatch[1];
        const action = adminMatch[2];
        const ref = db.collection("inspections").doc(inspectionId);
        const snap = await ref.get();
        if (!snap.exists) throw new HttpError(404, "not_found", "Хүсэлт олдсонгүй.");
        const inspection = snap.data()!;

        if (action === "reanalyze") {
          if (!["failed", "pending_review", "analyzing"].includes(inspection.status)) {
            throw new HttpError(400, "invalid_status", "Энэ хүсэлтийг дахин шинжлэх боломжгүй.");
          }
          try {
            await runAnalysis(inspectionId);
          } catch (error) {
            console.error(error);
          }
          await writeAudit("reanalyze", admin.uid, inspectionId, "Дахин шинжилгээ");
          const updated = await ref.get();
          res.json(publicInspection(inspectionId, updated.data()!));
          return;
        }

        if (action === "retake") {
          const reason = String(body.reason || "").trim().slice(0, 400);
          if (reason.length < 4) throw new HttpError(400, "invalid_reason", "Дахин авах шалтгаан бичнэ үү.");
          await ref.update({
            status: "needs_retake" satisfies InspectionStatus,
            retakeReason: reason,
            updatedAt: nowIso(),
          });
          await db.collection("inspectionPrivate").doc(inspectionId).set(
            { internalNote: String(body.internalNote || "").slice(0, 800), updatedAt: nowIso() },
            { merge: true },
          );
          await writeAudit("retake", admin.uid, inspectionId, reason);
          await notifyUser(
            inspection.userId,
            "SafeWork: Zurag hureltssengui. App ruu orj dahin ilgeene uu.",
            "SafeWork: Зураг хангалтгүй байна. Апп руу орж дахин илгээнэ үү.",
          );
          res.json({ ok: true });
          return;
        }

        if (action === "publish") {
          if (!["pending_review", "failed"].includes(inspection.status) && inspection.status !== "published") {
            throw new HttpError(400, "invalid_status", "Энэ хүсэлтийг нийтлэх боломжгүй.");
          }
          const privateSnap = await db.collection("inspectionPrivate").doc(inspectionId).get();
          const ai = (privateSnap.data()?.ai || null) as AiAnalysis | null;
          const selected = sanitizeAdvice(body.advice, "ai");
          const extra = sanitizeAdvice(body.extraAdvice, "admin").map((item, index) => ({
            ...item,
            id: item.id.startsWith("extra_") ? item.id : `extra_${index + 1}`,
            source: "admin" as const,
          }));
          const advice = [...selected, ...extra];
          if (!advice.length) throw new HttpError(400, "advice_required", "Дор хаяж нэг зөвлөгөө сонгоно уу.");

          const categoryScores = (body.categoryScores || ai?.categoryScores || {
            ppe: 0,
            equipment: 0,
            environment: 0,
            housekeeping: 0,
            fireElectrical: 0,
          }) as PublishedResult["categoryScores"];

          const result: PublishedResult = {
            score: clampScore(body.score ?? ai?.score),
            riskLevel: asRisk(body.riskLevel ?? ai?.riskLevel),
            summary: String(body.summary || ai?.summary || "").slice(0, 1200),
            categoryScores: {
              ppe: clampScore(categoryScores.ppe),
              equipment: clampScore(categoryScores.equipment),
              environment: clampScore(categoryScores.environment),
              housekeeping: clampScore(categoryScores.housekeeping),
              fireElectrical: clampScore(categoryScores.fireElectrical),
            },
            advice,
          };

          const nextCheckAt = body.nextCheckAt ? String(body.nextCheckAt) : null;
          await ref.update({
            status: "published" satisfies InspectionStatus,
            result,
            nextCheckAt,
            publishedAt: nowIso(),
            followUpStatus: "none" satisfies FollowUpStatus,
            progress: {},
            updatedAt: nowIso(),
          });
          await db.collection("inspectionPrivate").doc(inspectionId).set(
            {
              internalNote: String(body.internalNote || "").slice(0, 800),
              reviewedBy: admin.uid,
              reviewedAt: nowIso(),
              selectedAdviceIds: selected.map((item) => item.id),
              updatedAt: nowIso(),
            },
            { merge: true },
          );
          await writeAudit("publish", admin.uid, inspectionId, `Оноо ${result.score}, зөвлөгөө ${advice.length}`);
          await notifyUser(
            inspection.userId,
            "SafeWork: Shalgaltiin ur dun belen bolloo. App ruu orj uzne uu.",
            "SafeWork: Шалгалтын үр дүн бэлэн боллоо. Апп руу орж үзнэ үү.",
          );
          res.json({ ok: true });
          return;
        }

        if (action === "close-followup") {
          await ref.update({
            followUpStatus: "closed" satisfies FollowUpStatus,
            updatedAt: nowIso(),
          });
          await writeAudit("close_followup", admin.uid, inspectionId, "Биелүүлэлтийг хаалаа");
          res.json({ ok: true });
          return;
        }
      }

      if (req.method === "POST" && path === "/admin/reopen") {
        const admin = await requireAdmin(req);
        const sourceId = String(body.inspectionId || "");
        const source = await db.collection("inspections").doc(sourceId).get();
        if (!source.exists) throw new HttpError(404, "not_found", "Хүсэлт олдсонгүй.");
        const data = source.data()!;
        const ref = db.collection("inspections").doc();
        await ref.set({
          userId: data.userId,
          userName: data.userName,
          userContact: data.userContact,
          title: `${data.title} — дахин шалгалт`,
          location: data.location || "",
          note: "Админ дахин шалгалт нээсэн.",
          photos: [],
          status: "needs_retake" satisfies InspectionStatus,
          retakeReason: "Өмнөх зөвлөгөөний дараа дахин зураг илгээнэ үү.",
          photoQualityFlag: null,
          aiRiskHint: null,
          result: null,
          progress: {},
          followUpStatus: "none" satisfies FollowUpStatus,
          nextCheckAt: null,
          parentInspectionId: sourceId,
          createdAt: nowIso(),
          updatedAt: nowIso(),
          publishedAt: null,
        });
        await db.collection("inspectionPrivate").doc(ref.id).set({
          ai: null,
          analysisError: null,
          internalNote: "",
          reviewedBy: null,
          reviewedAt: null,
          createdAt: nowIso(),
        });
        await source.ref.update({ followUpStatus: "closed", updatedAt: nowIso() });
        await writeAudit("reopen", admin.uid, ref.id, `Эх хүсэлт ${sourceId}`);
        await notifyUser(
          data.userId,
          "SafeWork: Dahin shalgalt neegdlee. App ruu orj zurag ilgeene uu.",
          "SafeWork: Дахин шалгалт нээгдлээ. Апп руу орж зураг илгээнэ үү.",
        );
        res.json({ id: ref.id });
        return;
      }

      throw new HttpError(404, "not_found", "Хаяг олдсонгүй.");
    } catch (error) {
      if (error instanceof HttpError) {
        res.status(error.status).json({ error: error.message, code: error.code });
        return;
      }
      if (error instanceof WeSendError) {
        const message =
          error.code === "invalid_code"
            ? "Код буруу байна."
            : error.code === "verification_expired"
              ? "Кодын хугацаа дууссан."
              : error.code === "max_attempts_reached"
                ? "Оролдлого хэтэрсэн. Шинэ код авна уу."
                : "Баталгаажуулалт амжилтгүй боллоо.";
        res.status(error.status >= 400 && error.status < 600 ? error.status : 400).json({
          error: message,
          code: error.code,
        });
        return;
      }
      console.error(error);
      res.status(500).json({ error: "Серверийн алдаа гарлаа.", code: "internal" });
    }
  },
);

