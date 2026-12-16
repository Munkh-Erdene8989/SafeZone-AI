"use client";

import { useRouter } from "next/navigation";
import { FormEvent, useState } from "react";
import { useAuth } from "@/components/auth-provider";
import { Button, Card, Field } from "@/components/ui";
import { apiPost, ApiError } from "@/lib/api";

export default function ProfilePage() {
  const { profile, role } = useAuth();
  const router = useRouter();
  const [draft, setDraft] = useState<{ name: string; jobTitle: string; workplace: string } | null>(null);
  const [error, setError] = useState("");
  const [saved, setSaved] = useState(false);
  const [loading, setLoading] = useState(false);
  const name = draft?.name ?? profile?.name ?? "";
  const jobTitle = draft?.jobTitle ?? profile?.jobTitle ?? "";
  const workplace = draft?.workplace ?? profile?.workplace ?? "";

  function updateDraft(patch: Partial<{ name: string; jobTitle: string; workplace: string }>) {
    setDraft({ name, jobTitle, workplace, ...patch });
  }

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    setLoading(true);
    setError("");
    setSaved(false);
    try {
      await apiPost("/profile", { name, jobTitle, workplace });
      setSaved(true);
      if (!profile?.profileComplete) {
        router.replace(role === "admin" ? "/admin" : "/app");
      }
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Хадгалж чадсангүй. Дахин оролдоно уу.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <Card>
      <h1 className="text-2xl font-semibold">Миний мэдээлэл</h1>
      <p className="mt-2 text-sm text-muted">Нэр, албан тушаал, ажлын байраа бөглөөрэй.</p>
      <form className="mt-6 space-y-4" onSubmit={onSubmit}>
        <Field label="Нэр" value={name} onChange={(event) => updateDraft({ name: event.target.value })} required />
        <Field label="Албан тушаал" value={jobTitle} onChange={(event) => updateDraft({ jobTitle: event.target.value })} />
        <Field label="Ажлын байр" value={workplace} onChange={(event) => updateDraft({ workplace: event.target.value })} />
        <p className="text-sm text-muted">Нэвтэрч орсон хаяг: {profile?.contact}</p>
        {error && <p className="text-sm text-danger">{error}</p>}
        {saved && <p className="text-sm text-ok">Мэдээлэл хадгалагдлаа.</p>}
        <Button className="w-full" disabled={loading}>
          {loading ? "Хадгалж байна..." : "Хадгалах"}
        </Button>
      </form>
    </Card>
  );
}
