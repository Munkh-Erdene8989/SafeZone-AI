"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { FormEvent, Suspense, useMemo, useState } from "react";
import { ref, uploadBytes } from "firebase/storage";
import { useAuth } from "@/components/auth-provider";
import { Button, Card, Field, TextArea } from "@/components/ui";
import { apiPost, ApiError } from "@/lib/api";
import { ensureFirebase, getFirebaseStorage } from "@/lib/firebase";
import { prepareImage } from "@/lib/image";
import { kindLabel, photoGuide } from "@/lib/labels";
import type { PhotoKind } from "@/lib/types";

interface DraftPhoto {
  id: string;
  kind: PhotoKind;
  previewUrl: string;
  blob: Blob;
  warning: string | null;
}

function NewInspectionForm() {
  const router = useRouter();
  const params = useSearchParams();
  const existingId = params.get("id");
  const { user } = useAuth();
  const [title, setTitle] = useState("");
  const [location, setLocation] = useState("");
  const [note, setNote] = useState("");
  const [kind, setKind] = useState<PhotoKind>("environment");
  const [photos, setPhotos] = useState<DraftPhoto[]>([]);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  const warnings = useMemo(() => photos.map((photo) => photo.warning).filter(Boolean), [photos]);

  async function onFiles(files: FileList | null) {
    if (!files) return;
    const next: DraftPhoto[] = [];
    for (const file of Array.from(files).slice(0, 8 - photos.length)) {
      const prepared = await prepareImage(file);
      next.push({
        id: `p${Date.now()}_${next.length}`,
        kind,
        previewUrl: prepared.previewUrl,
        blob: prepared.blob,
        warning: prepared.warning,
      });
    }
    setPhotos((current) => [...current, ...next].slice(0, 8));
  }

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    if (!user) return;
    if (!photos.length) {
      setError("Дор хаяж нэг зураг нэмээрэй.");
      return;
    }
    setLoading(true);
    setError("");
    try {
      ensureFirebase();
      const inspectionId = existingId || (await apiPost<{ id: string }>("/inspections", { title, location, note })).id;
      const uploaded = [];
      for (const photo of photos) {
        const path = `inspections/${user.uid}/${inspectionId}/${photo.id}.jpg`;
        await uploadBytes(ref(getFirebaseStorage(), path), photo.blob, { contentType: "image/jpeg" });
        uploaded.push({ id: photo.id, path, kind: photo.kind });
      }
      await apiPost(`/inspections/${inspectionId}/submit`, { photos: uploaded });
      router.replace(`/app/inspections/${inspectionId}`);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Илгээхэд алдаа гарлаа. Дахин оролдоно уу.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <form className="space-y-4" onSubmit={onSubmit}>
      <Card>
        <h1 className="text-2xl font-semibold">{existingId ? "Дахин зураг илгээх" : "Шинэ шалгалт"}</h1>
        <p className="mt-2 text-sm text-muted">Зургаа илгээсний дараа шалгалт эхэлнэ. Хариу ирэхээс өмнө мэргэжилтэн хянана.</p>
        <ul className="mt-4 space-y-2 text-sm text-muted">
          {photoGuide.map((item) => (
            <li key={item}>• {item}</li>
          ))}
        </ul>
      </Card>

      {!existingId && (
        <Card className="space-y-4">
          <Field label="Шалгалтын нэр" value={title} onChange={(event) => setTitle(event.target.value)} placeholder="Жишээ: 2-р цехийн өглөөний шалгалт" required />
          <Field label="Байршил" value={location} onChange={(event) => setLocation(event.target.value)} placeholder="Цех, давхар, талбай" />
          <TextArea label="Тэмдэглэл" value={note} onChange={(event) => setNote(event.target.value)} placeholder="Нэмэлт тайлбар байвал бичээрэй" />
        </Card>
      )}

      <Card className="space-y-4">
        <label className="block space-y-2">
          <span className="text-sm font-medium">Зургийн төрөл</span>
          <select
            className="min-h-12 w-full rounded-2xl border border-line bg-bg px-4"
            value={kind}
            onChange={(event) => setKind(event.target.value as PhotoKind)}
          >
            {Object.entries(kindLabel).map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </select>
        </label>
        <label className="flex min-h-28 cursor-pointer flex-col items-center justify-center rounded-3xl border border-dashed border-line bg-bg px-4 text-center">
          <span className="font-semibold">Зураг авах эсвэл сонгох</span>
          <span className="mt-1 text-sm text-muted">1-ээс 8 зураг илгээж болно</span>
          <input
            className="hidden"
            type="file"
            accept="image/*"
            multiple
            onChange={(event) => onFiles(event.target.files)}
          />
        </label>
        <div className="grid grid-cols-2 gap-3">
          {photos.map((photo) => (
            <figure key={photo.id} className="overflow-hidden rounded-2xl border border-line">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={photo.previewUrl} alt={kindLabel[photo.kind]} className="h-32 w-full object-cover" />
              <figcaption className="flex items-center justify-between px-3 py-2 text-xs text-muted">
                {kindLabel[photo.kind]}
                <button type="button" onClick={() => setPhotos((current) => current.filter((item) => item.id !== photo.id))}>
                  Хасах
                </button>
              </figcaption>
            </figure>
          ))}
        </div>
        {warnings.map((warning) => (
          <p key={warning} className="text-sm text-warn">
            {warning}
          </p>
        ))}
      </Card>

      {error && <p className="text-sm text-danger">{error}</p>}
      <Button className="w-full" disabled={loading}>
        {loading ? "Илгээж байна..." : "Илгээх"}
      </Button>
    </form>
  );
}

export default function NewInspectionPage() {
  return (
    <Suspense fallback={<p className="text-muted">Түр хүлээнэ үү...</p>}>
      <NewInspectionForm />
    </Suspense>
  );
}
