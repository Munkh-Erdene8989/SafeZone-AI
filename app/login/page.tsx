"use client";

import Link from "next/link";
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
        step: "pin" | "otp";
        phone: string;
        verificationId?: string;
        localCode?: string;
      }>("/auth/start", { to }, false);

      if (result.step === "pin") {
        sessionStorage.setItem("safework.login", JSON.stringify({ phone: result.phone }));
        router.push("/login/pin");
        return;
      }

      sessionStorage.setItem(
        "safework.otp",
        JSON.stringify({
          to: result.phone,
          verificationId: result.verificationId,
          localCode: result.localCode,
        }),
      );
      router.push("/login/verify");
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Нэвтэрч чадсангүй. Дахин оролдоно уу.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="mx-auto flex min-h-screen w-full max-w-md flex-col justify-center px-5">
      <Logo />
      <Card className="mt-8">
        <h1 className="text-2xl font-semibold">Нэвтрэх</h1>
        <p className="mt-2 text-sm text-muted">
          Утасны дугаараа оруулаарай. Анх удаа бол баталгаажуулах код илгээнэ, дараа нь 4 оронтой PIN-ээр нэвтэрнэ.
        </p>
        <form className="mt-6 space-y-4" onSubmit={onSubmit}>
          <Field
            label="Утасны дугаар"
            value={to}
            onChange={(event) => setTo(event.target.value)}
            placeholder="99112233"
            autoComplete="tel"
            inputMode="tel"
            required
          />
          {error && <p className="text-sm text-danger">{error}</p>}
          <Button className="w-full" disabled={loading}>
            {loading ? "Шалгаж байна..." : "Үргэлжлүүлэх"}
          </Button>
        </form>
        <Link href="/login/admin" className="mt-4 block text-center text-sm font-semibold text-accent">
          Админ нэвтрэх
        </Link>
      </Card>
    </div>
  );
}
