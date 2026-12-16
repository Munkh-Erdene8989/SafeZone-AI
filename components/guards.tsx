"use client";

import { usePathname, useRouter } from "next/navigation";
import { useEffect } from "react";
import { isProfileComplete } from "@/lib/types";
import { useAuth } from "./auth-provider";

export function RequireAuth({
  children,
  admin = false,
}: {
  children: React.ReactNode;
  admin?: boolean;
}) {
  const { ready, configured, user, profile, role } = useAuth();
  const router = useRouter();
  const pathname = usePathname();

  useEffect(() => {
    if (!ready) return;
    if (!configured || !user) {
      router.replace(admin ? "/login/admin" : "/login");
      return;
    }
    if (admin && role !== "admin") {
      router.replace("/app");
      return;
    }
    if (!admin && profile && !isProfileComplete(profile) && pathname !== "/app/profile") {
      router.replace("/app/profile");
    }
  }, [admin, configured, pathname, profile, ready, role, router, user]);

  const blocked = !ready || !user || (admin && role !== "admin");

  return (
    <>
      {blocked && <div className="grid min-h-screen place-items-center text-muted">Түр хүлээнэ үү...</div>}
      <div className={blocked ? "hidden" : undefined}>{children}</div>
    </>
  );
}
