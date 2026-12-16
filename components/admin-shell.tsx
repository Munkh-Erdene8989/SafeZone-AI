"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useAuth } from "./auth-provider";
import { Logo } from "./ui";

const links = [
  { href: "/admin", label: "Тойм" },
  { href: "/admin/queue", label: "Хяналт" },
  { href: "/admin/followups", label: "Гүйцэтгэл" },
  { href: "/admin/users", label: "Хэрэглэгчид" },
  { href: "/admin/history", label: "Түүх" },
  { href: "/admin/audit", label: "Бүртгэл" },
];

export function AdminShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const { profile, logout } = useAuth();

  return (
    <div className="min-h-screen lg:grid lg:grid-cols-[240px_1fr]">
      <aside className="no-print border-b border-line bg-elevated p-5 lg:min-h-screen lg:border-b-0 lg:border-r">
        <Logo />
        <p className="mt-4 text-sm text-muted">{profile?.name || "Админ"}</p>
        <nav className="mt-6 grid gap-2">
          {links.map((link) => {
            const active = pathname === link.href;
            return (
              <Link
                key={link.href}
                href={link.href}
                className={`rounded-2xl px-4 py-3 text-sm font-semibold ${active ? "bg-accent text-accent-ink" : "text-muted hover:bg-soft"}`}
              >
                {link.label}
              </Link>
            );
          })}
        </nav>
        <div className="mt-6 flex gap-2">
          <Link href="/app" className="rounded-full border border-line px-3 py-2 text-xs text-muted">
            Хэрэглэгч
          </Link>
          <button
            className="rounded-full border border-line px-3 py-2 text-xs text-muted"
            onClick={async () => {
              await logout();
              router.replace("/login/admin");
            }}
          >
            Гарах
          </button>
        </div>
      </aside>
      <main className="p-5 lg:p-8">{children}</main>
    </div>
  );
}
