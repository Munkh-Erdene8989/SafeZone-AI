"use client";

import { useRouter } from "next/navigation";
import { FormEvent, useState, useSyncExternalStore } from "react";
import { useAuth } from "@/components/auth-provider";
import { Button, Card, Field, Logo } from "@/components/ui";
import { apiPost, ApiError } from "@/lib/api";

interface PinSetupState {
  pinSetupId: string;
  phone: string;
  hasPin?: boolean;
}

export default function PinSetupPage() {
  const router = useRouter();
  const { loginWithToken } = useAuth();
  const [pin, setPin] = useState("");
  const [pinConfirm, setPinConfirm] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const rawSetup = useSyncExternalStore(
    () => () => {},
    () => sessionStorage.getItem("safework.pinSetup"),
    () => null,
  );
  const setup = rawSetup ? (JSON.parse(rawSetup) as PinSetupState) : null;

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    if (!setup) return;
    if (!/^\d{4}$/.test(pin)) {
      setError("PIN код 4 оронтой тоо байна.");
      return;
    }
    if (pin !== pinConfirm) {
      setError("PIN код таарахгүй байна. Дахин оруулна уу.");
      return;
    }
    setLoading(true);
    setError("");
    try {
      const result = await apiPost<{ token: string; role: "user" | "admin"; profileComplete: boolean }>(
        "/auth/pin-setup",
        { pinSetupId: setup.pinSetupId, pin, pinConfirm },
        false,
      );
      const role = await loginWithToken(result.token);
      sessionStorage.removeItem("safework.pinSetup");
      sessionStorage.removeItem("safework.login");
      if (!result.profileComplete) router.replace("/app/profile");
      else router.replace(role === "admin" ? "/admin" : "/app");
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "PIN хадгалж чадсангүй. Дахин оролдоно уу.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="mx-auto flex min-h-screen w-full max-w-md flex-col justify-center px-5">
      <Logo />
      <Card className="mt-8">
        <h1 className="text-2xl font-semibold">{setup?.hasPin ? "Шинэ PIN үүсгэх" : "4 оронтой PIN үүсгэх"}</h1>
        <p className="mt-2 text-sm text-muted">
          {setup
            ? `${setup.phone} дугаар баталгаажлаа. Дараагийн удаа энэ PIN-ээр нэвтэрнэ.`
            : "Эхлээд утасны дугаараа баталгаажуулна уу."}
        </p>
        <form className="mt-6 space-y-4" onSubmit={onSubmit}>
          <Field
            label="PIN код"
            value={pin}
            onChange={(event) => setPin(event.target.value.replace(/\D/g, "").slice(0, 4))}
            inputMode="numeric"
            autoComplete="new-password"
            type="password"
            maxLength={4}
            required
          />
          <Field
            label="PIN кодоо давтана уу"
            value={pinConfirm}
            onChange={(event) => setPinConfirm(event.target.value.replace(/\D/g, "").slice(0, 4))}
            inputMode="numeric"
            autoComplete="new-password"
            type="password"
            maxLength={4}
            required
          />
          {error && <p className="text-sm text-danger">{error}</p>}
          <Button className="w-full" disabled={loading || !setup}>
            {loading ? "Хадгалж байна..." : "PIN үүсгээд нэвтрэх"}
          </Button>
        </form>
      </Card>
    </div>
  );
}
