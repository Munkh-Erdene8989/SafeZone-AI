"use client";

import { useEffect, useState } from "react";
import { kindLabel } from "@/lib/labels";
import { photoUrl } from "@/lib/photos";
import type { PhotoRef } from "@/lib/types";

export function PhotoGrid({ photos }: { photos: PhotoRef[] }) {
  const [urls, setUrls] = useState<Record<string, string>>({});

  useEffect(() => {
    let active = true;
    Promise.all(
      photos.map(async (photo) => {
        try {
          return [photo.id, await photoUrl(photo.path)] as const;
        } catch {
          return [photo.id, ""] as const;
        }
      }),
    ).then((entries) => {
      if (active) setUrls(Object.fromEntries(entries));
    });
    return () => {
      active = false;
    };
  }, [photos]);

  if (!photos.length) {
    return <p className="text-sm text-muted">Одоогоор зураг алга.</p>;
  }

  return (
    <div className="grid grid-cols-2 gap-3 md:grid-cols-3">
      {photos.map((photo) => (
        <figure key={photo.id} className="overflow-hidden rounded-2xl border border-line bg-bg">
          {urls[photo.id] ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={urls[photo.id]} alt={kindLabel[photo.kind]} className="h-40 w-full object-cover" />
          ) : (
            <div className="grid h-40 place-items-center text-xs text-muted">Зураг ачаалж байна</div>
          )}
          <figcaption className="px-3 py-2 text-xs text-muted">{kindLabel[photo.kind]}</figcaption>
        </figure>
      ))}
    </div>
  );
}
