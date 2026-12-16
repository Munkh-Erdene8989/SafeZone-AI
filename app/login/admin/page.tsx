"use client";

import { useRouter } from "next/navigation";
import { FormEvent, useState } from "react";
import { useAuth } from "@/components/auth-provider";
import { Button, Card, Field, Logo } from "@/components/ui";
import { apiPost, ApiError } from "@/lib/api";

export default function AdminLoginPage() {
  const router = useRouter();
  const { loginWithToken } = useAuth();
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    setError("");
    setLoading(true);
    try {
      const result = await apiPost<{ token: string; role: "admin"; profileComplete: boolean }>(
        "/auth/admin",
        { username, password },
        false,
      );
      await loginWithToken(result.token);
      router.replace("/admin");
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
        <h1 className="text-2xl font-semibold">Админ нэвтрэх</h1>
        <p className="mt-2 text-sm text-muted">Админ нэвтрэх нэр болон нууц үгээ оруулаарай.</p>
        <form className="mt-6 space-y-4" onSubmit={onSubmit}>
          <Field
            label="Нэвтрэх нэр"
            value={username}
            onChange={(event) => setUsername(event.target.value)}
            autoComplete="username"
            required
          />
          <Field
            label="Нууц үг"
            type="password"
            value={password}
            onChange={(event) => setPassword(event.target.value)}
            autoComplete="current-password"
            required
          />
          {error && <p className="text-sm text-danger">{error}</p>}
          <Button className="w-full" disabled={loading}>
            {loading ? "Нэвтэрч байна..." : "Нэвтрэх"}
          </Button>
        </form>
      </Card>
    </div>
  );
}
