const WESEND_BASE = "https://api.wesend.mn/v1";

export class WeSendError extends Error {
  status: number;
  code: string;

  constructor(status: number, code: string, message: string) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

function apiKey(): string {
  return process.env.WESEND_API_KEY || "";
}

export function wesendConfigured(): boolean {
  return apiKey().length > 0;
}

async function wesendFetch(path: string, body?: unknown, method = "POST") {
  const key = apiKey();
  if (!key) {
    throw new WeSendError(500, "missing_key", "Код илгээх тохиргоо дутуу байна.");
  }

  const response = await fetch(`${WESEND_BASE}${path}`, {
    method,
    headers: {
      Authorization: `Bearer ${key}`,
      "Content-Type": "application/json",
    },
    body: body ? JSON.stringify(body) : undefined,
  });

  const payload = (await response.json().catch(() => ({}))) as {
    error?: string;
    message?: string;
    attempts_remaining?: number;
  };

  if (!response.ok) {
    throw new WeSendError(
      response.status,
      payload.error || "wesend_error",
      payload.message || "Код илгээж чадсангүй. Дахин оролдоно уу.",
    );
  }

  return payload;
}

export async function createVerification(to: string) {
  return wesendFetch("/verify", {
    to,
    locale: "mn",
    brand: "SafeWork",
    code_length: 6,
    code_type: "digits",
    ttl: 300,
  }) as Promise<{
    id: string;
    status: string;
    channel: "sms" | "email";
    to: string;
    sandbox: boolean;
    expires_at: string;
  }>;
}

export async function checkVerification(id: string, code: string) {
  return wesendFetch(`/verify/${id}/check`, { code }) as Promise<{
    id: string;
    status: string;
    channel: "sms" | "email";
    to: string;
  }>;
}

export async function sendNotice(contact: string, channel: "sms" | "email", text: string) {
  if (!wesendConfigured()) {
    console.warn("WeSend key missing, notice skipped");
    return;
  }

  if (channel === "email") {
    await wesendFetch("/email", {
      to: contact,
      subject: "SafeWork-ийн мэдэгдэл",
      text,
      html: `<p>${text}</p>`,
      from_name: "SafeWork",
    });
    return;
  }

  await wesendFetch("/sms", {
    to: contact,
    text,
  });
}
