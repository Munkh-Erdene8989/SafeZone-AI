"use client";

import { Suspense } from "react";
import { RequireAuth } from "@/components/guards";
import { UserShell } from "@/components/user-shell";

export default function AppLayout({ children }: { children: React.ReactNode }) {
  return (
    <Suspense fallback={<div className="grid min-h-screen place-items-center text-muted">Түр хүлээнэ үү...</div>}>
      <RequireAuth>
        <UserShell>{children}</UserShell>
      </RequireAuth>
    </Suspense>
  );
}
