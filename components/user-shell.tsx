"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { organizationName } from "@/lib/types";
import { useAuth } from "./auth-provider";
import { Logo } from "./ui";

const links = [
  { href: "/app", label: "Нүүр" },
  { href: "/app/new", label: "Илгээх" },
  { href: "/app/history", label: "Түүх" },
  { href: "/app/profile", label: "Миний" },
];

export function UserShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const { profile, role, logout } = useAuth();

  return (
    <div className="mx-auto flex min-h-screen w-full max-w-3xl flex-col px-4 pb-36 pt-5">
      <header className="mb-6 flex items-center justify-between gap-3">
        <Logo />
        <div className="flex items-center gap-2">
          {role === "admin" && (
            <Link href="/admin" className="rounded-full border border-line px-3 py-2 text-xs text-muted">
              Админ
            </Link>
          )}
          <button
            className="rounded-full border border-line px-3 py-2 text-xs text-muted"
            onClick={async () => {
              await logout();
              router.replace("/login");
            }}
          >
            Гарах
          </button>
        </div>
      </header>
      <p className="mb-4 text-sm text-muted">{profile?.name ? `${profile.name} · ${organizationName(profile) || "Байгууллага заагаагүй"}` : "Миний мэдээлэл"}</p>
      <main className="flex-1">{children}</main>
      <nav className="no-print fixed inset-x-0 bottom-0 border-t border-line bg-bg/90 px-4 py-3 backdrop-blur-xl">
        <div className="mx-auto grid max-w-3xl grid-cols-4 gap-2">
          {links.map((link) => {
            const active = pathname === link.href;
            return (
              <Link
                key={link.href}
                href={link.href}
                className={`rounded-2xl px-2 py-3 text-center text-sm font-semibold transition ${active ? "bg-accent text-accent-ink" : "bg-elevated text-muted hover:text-ink"}`}
              >
                {link.label}
              </Link>
            );
          })}
        </div>
      </nav>
    </div>
  );
}
