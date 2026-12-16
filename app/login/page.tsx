"use client";

import { useRouter } from "next/navigation";
import { FormEvent, useState } from "react";
import { Button, Card, Field, Logo } from "@/components/ui";
import { apiPost, ApiError } from "@/lib/api";

export default function LoginPage() {
  const router = useRouter();
  const [to, setTo] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    setError("");
    setLoading(true);
    try {
      const result = await apiPost<{
        verificationId: string;
        channel: "sms" | "email";
        sandbox?: boolean;
        localCode?: string;
      }>("/auth/otp", { to }, false);
      sessionStorage.setItem(
        "safework.otp",
        JSON.stringify({ to, verificationId: result.verificationId, channel: result.channel, localCode: result.localCode }),
      );
      router.push("/login/verify");
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Код илгээж чадсангүй. Дахин оролдоно уу.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="mx-auto flex min-h-screen w-full max-w-md flex-col justify-center px-5">
      <Logo />
      <Card className="mt-8">
        <h1 className="text-2xl font-semibold">Нэвтрэх</h1>
        <p className="mt-2 text-sm text-muted">Утасны дугаар эсвэл имэйлээ оруулаарай. Нэг удаагийн код илгээнэ.</p>
        <form className="mt-6 space-y-4" onSubmit={onSubmit}>
          <Field
            label="Утас эсвэл имэйл"
            value={to}
            onChange={(event) => setTo(event.target.value)}
            placeholder="99112233 эсвэл name@company.mn"
            autoComplete="username"
            required
          />
          {error && <p className="text-sm text-danger">{error}</p>}
          <Button className="w-full" disabled={loading}>
            {loading ? "Код илгээж байна..." : "Код авах"}
          </Button>
        </form>
      </Card>
    </div>
  );
}
