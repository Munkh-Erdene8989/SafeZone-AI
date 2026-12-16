"use client";

import { useRouter } from "next/navigation";
import { FormEvent, useState, useSyncExternalStore } from "react";
import { useAuth } from "@/components/auth-provider";
import { Button, Card, Field, Logo } from "@/components/ui";
import { apiPost, ApiError } from "@/lib/api";

interface LoginState {
  phone: string;
}

export default function PinLoginPage() {
  const router = useRouter();
  const { loginWithToken } = useAuth();
  const [pin, setPin] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [resetting, setResetting] = useState(false);
  const rawLogin = useSyncExternalStore(
    () => () => {},
    () => sessionStorage.getItem("safework.login"),
    () => null,
  );
  const login = rawLogin ? (JSON.parse(rawLogin) as LoginState) : null;

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    if (!login) return;
    setLoading(true);
    setError("");
    try {
      const result = await apiPost<{ token: string; role: "user" | "admin"; profileComplete: boolean }>(
        "/auth/login",
        { to: login.phone, pin },
        false,
      );
      const role = await loginWithToken(result.token);
      sessionStorage.removeItem("safework.login");
      if (!result.profileComplete) router.replace("/app/profile");
      else router.replace(role === "admin" ? "/admin" : "/app");
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Нэвтэрч чадсангүй. Дахин оролдоно уу.");
    } finally {
      setLoading(false);
    }
  }

  async function resetPin() {
    if (!login) return;
    setResetting(true);
    setError("");
    try {
      const result = await apiPost<{
        verificationId: string;
        localCode?: string;
        phone: string;
      }>("/auth/otp", { to: login.phone }, false);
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
      setError(err instanceof ApiError ? err.message : "Код илгээж чадсангүй. Дахин оролдоно уу.");
    } finally {
      setResetting(false);
    }
  }

  return (
    <div className="mx-auto flex min-h-screen w-full max-w-md flex-col justify-center px-5">
      <Logo />
      <Card className="mt-8">
        <h1 className="text-2xl font-semibold">PIN кодоо оруулаарай</h1>
        <p className="mt-2 text-sm text-muted">
          {login ? `${login.phone} хаягийн 4 оронтой PIN.` : "Эхлээд нэвтрэх хуудас руу орж утас эсвэл имэйлээ оруулна уу."}
        </p>
        <form className="mt-6 space-y-4" onSubmit={onSubmit}>
          <Field
            label="4 оронтой PIN"
            value={pin}
            onChange={(event) => setPin(event.target.value.replace(/\D/g, "").slice(0, 4))}
            inputMode="numeric"
            autoComplete="current-password"
            type="password"
            maxLength={4}
            required
          />
          {error && <p className="text-sm text-danger">{error}</p>}
          <Button className="w-full" disabled={loading || !login}>
            {loading ? "Нэвтэрч байна..." : "Нэвтрэх"}
          </Button>
        </form>
        <button
          type="button"
          className="mt-4 w-full text-sm font-semibold text-accent disabled:opacity-50"
          disabled={!login || resetting}
          onClick={resetPin}
        >
          {resetting ? "Код илгээж байна..." : "PIN мартсан"}
        </button>
      </Card>
    </div>
  );
}
