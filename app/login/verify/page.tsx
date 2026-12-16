"use client";

import { useRouter } from "next/navigation";
import { FormEvent, useState, useSyncExternalStore } from "react";
import { useAuth } from "@/components/auth-provider";
import { Button, Card, Field, Logo } from "@/components/ui";
import { apiPost, ApiError } from "@/lib/api";

interface OtpState {
  to: string;
  verificationId: string;
  channel: "sms" | "email";
  localCode?: string;
}

export default function VerifyPage() {
  const router = useRouter();
  const { loginWithToken } = useAuth();
  const [code, setCode] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const rawOtp = useSyncExternalStore(
    () => () => {},
    () => sessionStorage.getItem("safework.otp"),
    () => null,
  );
  const otp = rawOtp ? (JSON.parse(rawOtp) as OtpState) : null;

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    if (!otp) return;
    setLoading(true);
    setError("");
    try {
      const result = await apiPost<{ token: string; role: "user" | "admin"; profileComplete: boolean }>(
        "/auth/verify",
        { verificationId: otp.verificationId, code },
        false,
      );
      const role = await loginWithToken(result.token);
      sessionStorage.removeItem("safework.otp");
      if (!result.profileComplete) router.replace("/app/profile");
      else router.replace(role === "admin" ? "/admin" : "/app");
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Код шалгаж чадсангүй. Дахин оролдоно уу.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="mx-auto flex min-h-screen w-full max-w-md flex-col justify-center px-5">
      <Logo />
      <Card className="mt-8">
        <h1 className="text-2xl font-semibold">Ирсэн кодоо оруулаарай</h1>
        <p className="mt-2 text-sm text-muted">
          {otp ? `${otp.to} руу 6 оронтой код илгээлээ.` : "Эхлээд нэвтрэх хуудас руу орж код авна уу."}
        </p>
        {otp?.localCode && (
          <p className="mt-3 rounded-2xl bg-accent/10 px-3 py-2 text-sm text-accent">
            Локал туршилтын код: {otp.localCode}
          </p>
        )}
        <form className="mt-6 space-y-4" onSubmit={onSubmit}>
          <Field
            label="6 оронтой код"
            value={code}
            onChange={(event) => setCode(event.target.value)}
            inputMode="numeric"
            autoComplete="one-time-code"
            required
          />
          {error && <p className="text-sm text-danger">{error}</p>}
          <Button className="w-full" disabled={loading || !otp}>
            {loading ? "Код шалгаж байна..." : "Нэвтрэх"}
          </Button>
        </form>
      </Card>
    </div>
  );
}
