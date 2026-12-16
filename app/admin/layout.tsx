"use client";

import { Suspense } from "react";
import { AdminShell } from "@/components/admin-shell";
import { RequireAuth } from "@/components/guards";

export default function AdminLayout({ children }: { children: React.ReactNode }) {
  return (
    <Suspense fallback={<div className="grid min-h-screen place-items-center text-muted">Түр хүлээнэ үү...</div>}>
      <RequireAuth admin>
        <AdminShell>{children}</AdminShell>
      </RequireAuth>
    </Suspense>
  );
}
