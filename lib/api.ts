import { getFirebaseAuth } from "./firebase";

const PRODUCTION_API_URL = "https://us-central1-safework-4f2dc.cloudfunctions.net/api";
const LOCAL_API_URL = "http://127.0.0.1:5001/safework-4f2dc/us-central1/api";

function resolveBaseUrl() {
  const configured = (process.env.NEXT_PUBLIC_FUNCTIONS_BASE_URL || "").trim();
  if (configured) return configured.replace(/\/$/, "");
  if (process.env.NEXT_PUBLIC_USE_EMULATORS === "true") return LOCAL_API_URL;
  return PRODUCTION_API_URL;
}

const baseUrl = resolveBaseUrl();

export class ApiError extends Error {
  status: number;
  code: string;

  constructor(status: number, code: string, message: string) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

async function request<T>(path: string, init?: RequestInit, auth = true): Promise<T> {
  if (!baseUrl) {
    throw new ApiError(500, "missing_api", "Системийн тохиргоо дутуу байна.");
  }

  const headers = new Headers(init?.headers);
  headers.set("Content-Type", "application/json");

  if (auth) {
    const user = getFirebaseAuth().currentUser;
    if (!user) throw new ApiError(401, "unauthenticated", "Нэвтэрч орно уу.");
    headers.set("Authorization", `Bearer ${await user.getIdToken()}`);
  }

  let response: Response;
  try {
    response = await fetch(`${baseUrl}${path}`, {
      ...init,
      headers,
    });
  } catch {
    throw new ApiError(0, "network", "Сервертэй холбогдож чадсангүй. Интернэтээ шалгаад дахин оролдоно уу.");
  }

  const payload = (await response.json().catch(() => ({}))) as {
    error?: string;
    code?: string;
  };

  if (!response.ok) {
    throw new ApiError(response.status, payload.code || "request_failed", payload.error || "Алдаа гарлаа. Дахин оролдоно уу.");
  }

  return payload as T;
}

export function apiGet<T>(path: string) {
  return request<T>(path, { method: "GET" });
}

export function apiPost<T>(path: string, body?: unknown, auth = true) {
  return request<T>(path, { method: "POST", body: JSON.stringify(body || {}) }, auth);
}
