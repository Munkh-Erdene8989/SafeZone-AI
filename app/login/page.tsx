"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { FormEvent, useState } from "react";
import { DigitBoxes } from "@/components/digit-boxes";
import { PageMotion } from "@/components/motion";
import { Button, Card, Field, Logo } from "@/components/ui";
import { apiPost, ApiError } from "@/lib/api";

type LoginTab = "phone" | "email";

function isValidEmail(value: string) {
  const email = value.trim();
  return email.includes("@") && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
}

export default function LoginPage() {
  const router = useRouter();
  const [tab, setTab] = useState<LoginTab>("phone");
  const [phone, setPhone] = useState("");
  const [email, setEmail] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    setError("");

    const to = tab === "phone" ? phone : email.trim();
    if (tab === "phone" && !/^\d{8}$/.test(phone)) {
      setError("Утасны дугаар 8 оронтой байх ёстой.");
      return;
    }
    if (tab === "email" && !email.includes("@")) {
      setError("Имэйл хаягт @ тэмдэг орсон байх ёстой.");
      return;
    }
    if (tab === "email" && !isValidEmail(email)) {
      setError("Имэйл хаягаа шалгана уу.");
      return;
    }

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
      setError(err instanceof ApiError ? err.message : "Нэвтэрч чадсангүй. Дугаараа шалгаад дахин оролдоно уу.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <PageMotion className="mx-auto flex min-h-screen w-full max-w-md flex-col justify-center px-5 py-8">
      <div data-animate="rise">
        <Logo />
      </div>
      <Card className="mt-8">
      <div data-animate="card">
        <h1 className="text-2xl font-semibold">Нэвтрэх</h1>
        <p className="mt-2 text-sm text-muted">
          Утас эсвэл имэйлээ сонгоод үргэлжлүүлнэ. Анх удаа бол баталгаажуулах код илгээнэ, дараа нь 4 оронтой PIN-ээр нэвтэрнэ.
        </p>
        <div className="mt-5 grid grid-cols-2 gap-2 rounded-2xl bg-soft p-1">
          <button
            type="button"
            className={`rounded-xl px-3 py-2 text-sm font-semibold ${tab === "phone" ? "bg-accent text-accent-ink" : "text-muted"}`}
            onClick={() => {
              setTab("phone");
              setError("");
            }}
          >
            Утас
          </button>
          <button
            type="button"
            className={`rounded-xl px-3 py-2 text-sm font-semibold ${tab === "email" ? "bg-accent text-accent-ink" : "text-muted"}`}
            onClick={() => {
              setTab("email");
              setError("");
            }}
          >
            Имэйл
          </button>
        </div>
        <form className="mt-6 space-y-4" noValidate onSubmit={onSubmit}>
          {tab === "phone" ? (
            <DigitBoxes
              length={8}
              value={phone}
              onChange={setPhone}
              label="Утасны дугаар"
              autoComplete="tel-national"
              prefix="+976"
              stripCountryCode
            />
          ) : (
            <Field
              label="Имэйл"
              type="email"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              placeholder="name@company.mn"
              autoComplete="email"
              required
            />
          )}
          {error && <p className="text-sm text-danger">{error}</p>}
          <Button className="w-full" disabled={loading}>
            {loading ? "Шалгаж байна..." : "Үргэлжлүүлэх"}
          </Button>
        </form>
        <Link href="/login/admin" className="mt-4 block text-center text-sm font-semibold text-accent">
          Админ нэвтрэх
        </Link>
      </div>
      </Card>
    </PageMotion>
  );
}
