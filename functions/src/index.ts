import { createHash, randomBytes, timingSafeEqual } from "crypto";
import { getApps, initializeApp } from "firebase-admin/app";
import { getAuth } from "firebase-admin/auth";
import { getFirestore } from "firebase-admin/firestore";
import { getStorage } from "firebase-admin/storage";
import { defineSecret } from "firebase-functions/params";
import { onRequest } from "firebase-functions/v2/https";
import { analyzePhotos } from "./claude";
import { hashPin, isValidPin, verifyPinHash } from "./pin";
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

function normalizePhone(raw: string) {
  const digits = raw.replace(/\D/g, "");
  const phone = digits.startsWith("976") && digits.length === 11 ? digits.slice(3) : digits;
  if (!/^\d{8}$/.test(phone)) {
    throw new HttpError(400, "invalid_contact", "Утасны дугаар 8 оронтой байх ёстой.");
  }
  return phone;
}

function normalizeEmail(raw: string) {
  const email = raw.trim().toLowerCase();
  if (!email.includes("@") || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    throw new HttpError(400, "invalid_email", "Имэйл хаягт @ тэмдэг орсон байх ёстой.");
  }
  return email;
}

function normalizeContact(raw: string): { contact: string; channel: "sms" | "email" } {
  const value = raw.trim();
  if (value.includes("@")) {
    return { contact: normalizeEmail(value), channel: "email" };
  }
  return { contact: normalizePhone(value), channel: "sms" };
}

function organizationOf(profile: UserProfile) {
  return String(profile.organization || profile.workplace || "").trim();
}

function profileIsComplete(profile: UserProfile) {
  const email = String(profile.email || "").trim();
  return (
    String(profile.name || "").trim().length >= 2 &&
    /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) &&
    String(profile.jobTitle || "").trim().length >= 2 &&
    organizationOf(profile).length >= 2
  );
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
  if (contact.includes("@")) {
    return `u_${createHash("sha256").update(contact).digest("hex").slice(0, 40)}`;
  }
  return `u_${Buffer.from(contact).toString("hex").slice(0, 40)}`;
}

function adminUsername() {
  return (process.env.ADMIN_USERNAME || "safeworkadmin").trim().toLowerCase();
}

function adminPassword() {
  return process.env.ADMIN_PASSWORD || "1234";
}

function secretsEqual(left: string, right: string) {
  const a = createHash("sha256").update(left).digest();
  const b = createHash("sha256").update(right).digest();
  return timingSafeEqual(a, b);
}

async function readBody(req: { body?: unknown; rawBody?: Buffer }) {
  if (req.body && typeof req.body === "object") return req.body as Record<string, unknown>;
  if (req.rawBody) {
    try {
      return JSON.parse(req.rawBody.toString("utf8")) as Record<string, unknown>;
    } catch {
      throw new HttpError(400, "invalid_json", "Илгээсэн мэдээлэл буруу байна. Дахин оролдоно уу.");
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
    throw new HttpError(401, "unauthenticated", "Нэвтрэлтийн хугацаа дууссан. Дахин нэвтэрнэ үү.");
  }
}

async function requireAdmin(req: { headers: { authorization?: string } }) {
  const decoded = await requireUser(req);
  if (decoded.admin !== true) {
    throw new HttpError(403, "forbidden", "Энэ хэсэгт хандах эрхгүй.");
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
      throw new HttpError(429, "rate_limited", "Хэт олон удаа оролдлоо. Түр хүлээгээд дахин оролдоно уу.");
    }
    tx.update(ref, { count: (current.count || 0) + 1 });
  });
}

async function loadProfile(uid: string): Promise<UserProfile> {
  const snap = await db.collection("users").doc(uid).get();
  if (!snap.exists) throw new HttpError(404, "not_found", "Хэрэглэгч олдсонгүй.");
  return snap.data() as UserProfile;
}

async function hasPin(uid: string) {
  const snap = await db.collection("userSecrets").doc(uid).get();
  return Boolean(snap.data()?.pinHash);
}

async function sendOtp(contact: string, channel: "sms" | "email") {
  await enforceRateLimit(`otp_${contact}`, 5, 10 * 60 * 1000);

  if (!wesendConfigured()) {
    if (process.env.FUNCTIONS_EMULATOR !== "true") {
      throw new HttpError(500, "missing_key", "Код илгээх тохиргоо дутуу байна.");
    }
    const verificationId = `local_${Date.now()}`;
    await db.collection("otpSessions").doc(verificationId).set({
      contact,
      channel,
      local: true,
      expiresAt: Date.now() + 5 * 60 * 1000,
      createdAt: nowIso(),
    });
    return {
      verificationId,
      channel,
      expiresAt: new Date(Date.now() + 5 * 60 * 1000).toISOString(),
      sandbox: true,
      localCode: "000000",
    };
  }

  const verification = await createVerification(contact);
  await db.collection("otpSessions").doc(verification.id).set({
    contact,
    channel: verification.channel,
    local: false,
    expiresAt: Date.parse(verification.expires_at),
    createdAt: nowIso(),
  });
  return {
    verificationId: verification.id,
    channel: verification.channel,
    expiresAt: verification.expires_at,
    sandbox: verification.sandbox,
  };
}

async function ensureUserAccount(contact: string) {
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
      channel: contact.includes("@") ? "email" : "sms",
      name: "",
      email: contact.includes("@") ? contact : "",
      jobTitle: "",
      workplace: "",
      organization: "",
      role,
      profileComplete: false,
      createdAt: nowIso(),
      updatedAt: nowIso(),
    };
    await userRef.set(profile);
  } else if (existing.data()?.role !== role) {
    await userRef.update({ role, updatedAt: nowIso() });
  }

  return { uid, isAdmin, role };
}

async function issueLogin(contact: string) {
  const { uid, isAdmin, role } = await ensureUserAccount(contact);
  const token = await getAuth().createCustomToken(uid, { admin: isAdmin, role });
  const profile = (await db.collection("users").doc(uid).get()).data() as UserProfile;
  return {
    token,
    role,
    profileComplete: profileIsComplete(profile),
  };
}

async function issueAdminLogin() {
  const uid = "admin_safework";
  const username = adminUsername();

  try {
    await getAuth().getUser(uid);
  } catch {
    await getAuth().createUser({
      uid,
      displayName: username,
    });
  }

  await getAuth().setCustomUserClaims(uid, { admin: true, role: "admin" });

  const userRef = db.collection("users").doc(uid);
  const existing = await userRef.get();
  const current = (existing.data() || {}) as Partial<UserProfile>;
  const profile: UserProfile = {
    uid,
    contact: username,
    channel: "sms",
    name: current.name || "Админ",
    email: current.email || "",
    jobTitle: current.jobTitle || "Админ",
    workplace: current.workplace || "SafeWork",
    organization: current.organization || current.workplace || "SafeWork",
    role: "admin",
    profileComplete: true,
    createdAt: current.createdAt || nowIso(),
    updatedAt: nowIso(),
  };
  await userRef.set(profile, { merge: true });

  const token = await getAuth().createCustomToken(uid, { admin: true, role: "admin" });
  return {
    token,
    role: "admin" as const,
    profileComplete: true,
  };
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
  if (!snap.exists) throw new HttpError(404, "not_found", "Шалгалт олдсонгүй.");
  const inspection = snap.data()!;
  const photos = (inspection.photos || []) as PhotoRef[];
  if (!photos.length) throw new HttpError(400, "no_photos", "Шалгах зураг алга.");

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
      photoQualityFlag: analysis.photoQuality.sufficient ? null : analysis.photoQuality.notes || "Зураг хангалтгүй байна",
      updatedAt: nowIso(),
    });
  } catch (error) {
    const rawMessage = error instanceof Error ? error.message : "Шалгалт амжилтгүй боллоо.";
    const message = /JSON|Unexpected|Expected ','|Unterminated/i.test(rawMessage)
      ? "Шалгалтын хариу уншигдсангүй. Дахин шалгана уу."
      : rawMessage;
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
  if (!Number.isFinite(number)) throw new HttpError(400, "invalid_score", "Оноог зөв оруулна уу.");
  return Math.max(0, Math.min(100, Math.round(number)));
}

function asRisk(value: unknown): RiskLevel {
  if (value === "low" || value === "medium" || value === "high" || value === "critical") return value;
  throw new HttpError(400, "invalid_risk", "Эрсдэлийн түвшинг зөв сонгоно уу.");
}

export const api = onRequest(
  {
    cors: true,
    timeoutSeconds: 300,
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

      if (req.method === "POST" && path === "/auth/admin") {
        const username = String(body.username || "").trim().toLowerCase();
        const password = String(body.password || "");
        if (!username || !password) {
          throw new HttpError(400, "invalid_request", "Нэвтрэх нэр болон нууц үгээ оруулна уу.");
        }

        await enforceRateLimit("admin_login", 8, 10 * 60 * 1000);

        const usernameOk = secretsEqual(username, adminUsername());
        const passwordOk = secretsEqual(password, adminPassword());
        if (!usernameOk || !passwordOk) {
          throw new HttpError(401, "invalid_credentials", "Нэвтрэх нэр эсвэл нууц үг буруу байна.");
        }

        res.json(await issueAdminLogin());
        return;
      }

      if (req.method === "POST" && path === "/auth/start") {
        const { contact, channel } = normalizeContact(String(body.to || ""));
        const uid = uidFor(contact);
        if (await hasPin(uid)) {
          res.json({ step: "pin", phone: contact, channel });
          return;
        }
        const otp = await sendOtp(contact, channel);
        res.json({ step: "otp", phone: contact, ...otp });
        return;
      }

      if (req.method === "POST" && path === "/auth/otp") {
        const { contact, channel } = normalizeContact(String(body.to || ""));
        const otp = await sendOtp(contact, channel);
        res.json({ step: "otp", phone: contact, ...otp });
        return;
      }

      if (req.method === "POST" && path === "/auth/verify") {
        const verificationId = String(body.verificationId || "");
        const code = String(body.code || "").trim();
        if (!verificationId || !code) {
          throw new HttpError(400, "invalid_request", "Кодоо дахин авна уу.");
        }

        const sessionRef = db.collection("otpSessions").doc(verificationId);
        const sessionSnap = await sessionRef.get();
        if (!sessionSnap.exists) throw new HttpError(404, "not_found", "Энэ код хүчингүй болсон. Шинэ код авна уу.");
        const session = sessionSnap.data()!;
        if (session.consumed) throw new HttpError(400, "already_used", "Энэ кодыг аль хэдийн ашигласан. Шинэ код авна уу.");
        if (Number(session.expiresAt) < Date.now()) {
          throw new HttpError(410, "expired", "Кодын хугацаа дууссан. Шинэ код авна уу.");
        }

        if (session.local) {
          if (process.env.FUNCTIONS_EMULATOR !== "true" || code !== "000000") {
            throw new HttpError(422, "invalid_code", "Код буруу байна. Дахин шалгана уу.");
          }
        } else {
          const checked = await checkVerification(verificationId, code);
          if (checked.status !== "approved") {
            throw new HttpError(422, "invalid_code", "Код буруу байна. Дахин шалгана уу.");
          }
        }

        const contact = String(session.contact);
        const { uid } = await ensureUserAccount(contact);
        await sessionRef.update({ consumed: true });

        const pinSetupId = `ps_${randomBytes(16).toString("hex")}`;
        await db.collection("pinSetupSessions").doc(pinSetupId).set({
          uid,
          contact,
          expiresAt: Date.now() + 10 * 60 * 1000,
          createdAt: nowIso(),
        });

        res.json({
          pinSetupId,
          phone: contact,
          hasPin: await hasPin(uid),
        });
        return;
      }

      if (req.method === "POST" && path === "/auth/pin-setup") {
        const pinSetupId = String(body.pinSetupId || "");
        const pin = String(body.pin || "").trim();
        const pinConfirm = String(body.pinConfirm || "").trim();
        if (!pinSetupId) throw new HttpError(400, "invalid_request", "Эхлээд утасны дугаараа баталгаажуулна уу.");
        if (!isValidPin(pin)) throw new HttpError(400, "invalid_pin", "PIN код 4 оронтой тоо байна.");
        if (pin !== pinConfirm) throw new HttpError(400, "pin_mismatch", "PIN код таарахгүй байна. Дахин оруулна уу.");

        await enforceRateLimit(`pinsetup_${pinSetupId}`, 8, 10 * 60 * 1000);

        const setupRef = db.collection("pinSetupSessions").doc(pinSetupId);
        const setupSnap = await setupRef.get();
        if (!setupSnap.exists) throw new HttpError(404, "not_found", "Баталгаажуулалт хүчингүй болсон. Дахин эхэлнэ үү.");
        const setup = setupSnap.data()!;
        if (setup.consumed) throw new HttpError(400, "already_used", "Энэ баталгаажуулалтыг аль хэдийн ашигласан.");
        if (Number(setup.expiresAt) < Date.now()) {
          throw new HttpError(410, "expired", "Баталгаажуулалтын хугацаа дууссан. Дахин эхэлнэ үү.");
        }

        const contact = String(setup.contact);
        const uid = String(setup.uid);
        await db.collection("userSecrets").doc(uid).set({
          pinHash: hashPin(pin),
          updatedAt: nowIso(),
        });
        await setupRef.update({ consumed: true });
        res.json(await issueLogin(contact));
        return;
      }

      if (req.method === "POST" && path === "/auth/login") {
        const { contact } = normalizeContact(String(body.to || body.phone || ""));
        const pin = String(body.pin || "").trim();
        if (!isValidPin(pin)) throw new HttpError(400, "invalid_pin", "PIN код 4 оронтой тоо байна.");

        await enforceRateLimit(`pinlogin_${contact}`, 5, 10 * 60 * 1000);

        const uid = uidFor(contact);
        const secretSnap = await db.collection("userSecrets").doc(uid).get();
        const pinHash = String(secretSnap.data()?.pinHash || "");
        if (!pinHash) {
          throw new HttpError(400, "pin_required", "Эхлээд нэвтрэх хаягаа баталгаажуулж PIN үүсгэнэ үү.");
        }
        if (!verifyPinHash(pin, pinHash)) {
          throw new HttpError(422, "invalid_pin", "Хаяг эсвэл PIN буруу байна.");
        }

        res.json(await issueLogin(contact));
        return;
      }

      if (req.method === "POST" && path === "/profile") {
        const user = await requireUser(req);
        const name = String(body.name || "").trim().slice(0, 80);
        const email = normalizeEmail(String(body.email || ""));
        const jobTitle = String(body.jobTitle || "").trim().slice(0, 80);
        const organization = String(body.organization || body.workplace || "").trim().slice(0, 120);
        if (name.length < 2) throw new HttpError(400, "invalid_profile", "Нэрээ бүтнээр нь оруулна уу.");
        if (jobTitle.length < 2) throw new HttpError(400, "invalid_profile", "Албан тушаалаа оруулна уу.");
        if (organization.length < 2) throw new HttpError(400, "invalid_profile", "Байгууллагын нэрээ оруулна уу.");
        await db.collection("users").doc(user.uid).update({
          name,
          email,
          jobTitle,
          organization,
          workplace: organization,
          profileComplete: true,
          updatedAt: nowIso(),
        });
        res.json({ ok: true });
        return;
      }

      if (req.method === "POST" && path === "/inspections") {
        const user = await requireUser(req);
        const profile = await loadProfile(user.uid);
        if (!profileIsComplete(profile)) {
          throw new HttpError(400, "profile_required", "Эхлээд хувийн мэдээллээ бөглөнө үү.");
        }
        await enforceRateLimit(`inspect_${user.uid}`, 20, 24 * 60 * 60 * 1000);

        const title = String(body.title || "").trim().slice(0, 120);
        const location = String(body.location || "").trim().slice(0, 120);
        const note = String(body.note || "").trim().slice(0, 800);
        if (!title) throw new HttpError(400, "invalid_title", "Шалгалтын нэрээ оруулна уу.");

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
        if (!snap.exists) throw new HttpError(404, "not_found", "Шалгалт олдсонгүй.");
        const inspection = snap.data()!;
        if (inspection.userId !== user.uid && user.admin !== true) {
          throw new HttpError(403, "forbidden", "Энэ шалгалтыг харах эрхгүй.");
        }

        if (action === "submit") {
          if (inspection.userId !== user.uid) {
            throw new HttpError(403, "forbidden", "Зөвхөн илгээсэн хүн дахин илгээж болно.");
          }
          if (!["draft", "needs_retake", "failed"].includes(inspection.status)) {
            throw new HttpError(400, "invalid_status", "Энэ шалгалтыг дахин илгээх боломжгүй.");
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
              throw new HttpError(400, "invalid_path", "Зургийг илгээхэд алдаа гарлаа. Дахин оролдоно уу.");
            }
            if (!PHOTO_KINDS.includes(kind as PhotoKind)) {
              throw new HttpError(400, "invalid_kind", "Зургийн төрлийг зөв сонгоно уу.");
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
            throw new HttpError(400, "invalid_status", "Зөвхөн ирсэн зөвлөгөөг тэмдэглэж болно.");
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
              throw new HttpError(400, "invalid_path", "Зургийг илгээхэд алдаа гарлаа. Дахин оролдоно уу.");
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
        if (!inspectionSnap.exists) throw new HttpError(404, "not_found", "Шалгалт олдсонгүй.");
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
        if (!snap.exists) throw new HttpError(404, "not_found", "Шалгалт олдсонгүй.");
        const inspection = snap.data()!;

        if (action === "reanalyze") {
          if (!["failed", "pending_review", "analyzing"].includes(inspection.status)) {
            throw new HttpError(400, "invalid_status", "Энэ шалгалтыг дахин шалгах боломжгүй.");
          }
          try {
            await runAnalysis(inspectionId);
          } catch (error) {
            console.error(error);
          }
          await writeAudit("reanalyze", admin.uid, inspectionId, "Шалгалтыг дахин хийсэн");
          const updated = await ref.get();
          res.json(publicInspection(inspectionId, updated.data()!));
          return;
        }

        if (action === "retake") {
          const reason = String(body.reason || "").trim().slice(0, 400);
          if (reason.length < 4) throw new HttpError(400, "invalid_reason", "Дахин авах шалтгаанаа бичнэ үү.");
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
            "SafeWork: Zurag hureltssengui baina. App ruu orj shine zurag ilgeene uu.",
            "SafeWork: Зураг хангалтгүй байна. Апп руу орж шинэ зураг илгээнэ үү.",
          );
          res.json({ ok: true });
          return;
        }

        if (action === "publish") {
          if (!["pending_review", "failed"].includes(inspection.status) && inspection.status !== "published") {
            throw new HttpError(400, "invalid_status", "Энэ шалгалтыг илгээх боломжгүй.");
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
          if (!advice.length) throw new HttpError(400, "advice_required", "Дор хаяж нэг зөвлөгөө сонгоорой.");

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
          await writeAudit("publish", admin.uid, inspectionId, `Оноо ${result.score}, зөвлөгөө ${advice.length} ширхэг`);
          await notifyUser(
            inspection.userId,
            "SafeWork: Shalgaltiin hariu belen bolloo. App ruu orj uzne uu.",
            "SafeWork: Шалгалтын хариу бэлэн боллоо. Апп руу орж үзнэ үү.",
          );
          res.json({ ok: true });
          return;
        }

        if (action === "close-followup") {
          await ref.update({
            followUpStatus: "closed" satisfies FollowUpStatus,
            updatedAt: nowIso(),
          });
          await writeAudit("close_followup", admin.uid, inspectionId, "Гүйцэтгэлийг дуусгасан");
          res.json({ ok: true });
          return;
        }
      }

      if (req.method === "POST" && path === "/admin/reopen") {
        const admin = await requireAdmin(req);
        const sourceId = String(body.inspectionId || "");
        const source = await db.collection("inspections").doc(sourceId).get();
        if (!source.exists) throw new HttpError(404, "not_found", "Шалгалт олдсонгүй.");
        const data = source.data()!;
        const ref = db.collection("inspections").doc();
        await ref.set({
          userId: data.userId,
          userName: data.userName,
          userContact: data.userContact,
          title: `${data.title} — дахин шалгалт`,
          location: data.location || "",
          note: "Дахин шалгалт нээгдлээ.",
          photos: [],
          status: "needs_retake" satisfies InspectionStatus,
          retakeReason: "Өмнөх зөвлөгөөг хийсний дараа дахин зураг илгээнэ үү.",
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
        await writeAudit("reopen", admin.uid, ref.id, `Өмнөх шалгалт ${sourceId}`);
        await notifyUser(
          data.userId,
          "SafeWork: Dahin shalgalt neegdlee. App ruu orj zurag ilgeene uu.",
          "SafeWork: Дахин шалгалт нээгдлээ. Апп руу орж зураг илгээнэ үү.",
        );
        res.json({ id: ref.id });
        return;
      }

      throw new HttpError(404, "not_found", "Энэ хуудас олдсонгүй.");
    } catch (error) {
      if (error instanceof HttpError) {
        res.status(error.status).json({ error: error.message, code: error.code });
        return;
      }
      if (error instanceof WeSendError) {
        const message =
          error.code === "invalid_code"
            ? "Код буруу байна. Дахин шалгана уу."
            : error.code === "verification_expired"
              ? "Кодын хугацаа дууссан. Шинэ код авна уу."
              : error.code === "max_attempts_reached"
                ? "Оролдлого хэтэрсэн. Шинэ код авна уу."
                : "Код шалгаж чадсангүй. Дахин оролдоно уу.";
        res.status(error.status >= 400 && error.status < 600 ? error.status : 400).json({
          error: message,
          code: error.code,
        });
        return;
      }
      console.error(error);
      res.status(500).json({ error: "Серверийн алдаа гарлаа. Түр хүлээгээд дахин оролдоно уу.", code: "internal" });
    }
  },
);

