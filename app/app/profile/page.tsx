"use client";

import { useRouter } from "next/navigation";
import { FormEvent, useState } from "react";
import { useAuth } from "@/components/auth-provider";
import { Button, Card, Field } from "@/components/ui";
import { apiPost, ApiError } from "@/lib/api";
import { isProfileComplete, organizationName } from "@/lib/types";

export default function ProfilePage() {
  const { profile, role } = useAuth();
  const router = useRouter();
  const [draft, setDraft] = useState<{ name: string; email: string; jobTitle: string; organization: string } | null>(null);
  const [error, setError] = useState("");
  const [saved, setSaved] = useState(false);
  const [loading, setLoading] = useState(false);
  const name = draft?.name ?? profile?.name ?? "";
  const email = draft?.email ?? profile?.email ?? (profile?.contact?.includes("@") ? profile.contact : "");
  const jobTitle = draft?.jobTitle ?? profile?.jobTitle ?? "";
  const organization = draft?.organization ?? organizationName(profile);

  function updateDraft(patch: Partial<{ name: string; email: string; jobTitle: string; organization: string }>) {
    setDraft({ name, email, jobTitle, organization, ...patch });
  }

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    setLoading(true);
    setError("");
    setSaved(false);
    try {
      await apiPost("/profile", { name, email, jobTitle, organization });
      setSaved(true);
      if (!isProfileComplete(profile)) {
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
      <p className="mt-2 text-sm text-muted">Нэр, имэйл, албан тушаал, байгууллагын нэрээ бөглөөрэй.</p>
      <form className="mt-6 space-y-4" onSubmit={onSubmit}>
        <Field label="Нэр" value={name} onChange={(event) => updateDraft({ name: event.target.value })} required />
        <Field
          label="Имэйл"
          type="email"
          value={email}
          onChange={(event) => updateDraft({ email: event.target.value })}
          autoComplete="email"
          required
        />
        <Field
          label="Албан тушаал"
          value={jobTitle}
          onChange={(event) => updateDraft({ jobTitle: event.target.value })}
          required
        />
        <Field
          label="Байгууллагын нэр"
          value={organization}
          onChange={(event) => updateDraft({ organization: event.target.value })}
          required
        />
        <p className="text-sm text-muted">Нэвтэрч орсон утас: {profile?.contact}</p>
        {error && <p className="text-sm text-danger">{error}</p>}
        {saved && <p className="text-sm text-ok">Мэдээлэл хадгалагдлаа.</p>}
        <Button className="w-full" disabled={loading}>
          {loading ? "Хадгалж байна..." : "Хадгалах"}
        </Button>
      </form>
    </Card>
  );
}
