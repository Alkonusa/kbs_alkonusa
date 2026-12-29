import type { Metadata } from "next";
import { headers } from "next/headers";
import { Lexend, Source_Sans_3 } from "next/font/google";
import Link from "next/link";
import { getAccount, ROLE_LABELS, type Role } from "@/lib/role";
import { logoutAction } from "./login/actions";
import "./globals.css";

const lexend = Lexend({ subsets: ["latin"], variable: "--font-display", weight: ["500", "600", "700"] });
const sourceSans = Source_Sans_3({ subsets: ["latin"], variable: "--font-body", weight: ["400", "500", "600", "700"] });

export const metadata: Metadata = {
  title: "KBS — Kas Proyek Mingguan",
  description: "Modul Kas Proyek Mingguan: pengajuan Admin Proyek, periksa Keuangan & QS, approve Direksi, rekap CSV.",
};

const NAV: Record<Role, { href: string; label: string }[]> = {
  SUPERADMIN: [
    { href: "/master", label: "Master Proyek" },
    { href: "/master/akun", label: "Akun" },
    { href: "/rekap", label: "Rekap" },
  ],
  ADMIN_PROYEK: [
    { href: "/baru", label: "Pengajuan Baru" },
    { href: "/daftar", label: "Daftar Pengajuan" },
  ],
  KEUANGAN: [
    { href: "/daftar?status=MENUNGGU_KEUANGAN", label: "Antrean Keuangan" },
    { href: "/daftar", label: "Semua Pengajuan" },
  ],
  QS: [
    { href: "/qs", label: "Pemeriksaan QS" },
    { href: "/daftar", label: "Daftar Pengajuan" },
  ],
  DIREKSI: [
    { href: "/daftar", label: "Daftar Pengajuan" },
    { href: "/rekap", label: "Rekap & Export" },
  ],
  PROJECT_MANAGER: [
    { href: "/pm", label: "Pemeriksaan PM" },
    { href: "/daftar", label: "Daftar Pengajuan" },
  ],
};

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const account = await getAccount();
  const pathname = (await headers()).get("x-pathname") ?? "";

  // Belum login: middleware mengalihkan ke /login; layout dirender polos di sana.
  if (!account) {
    return (
      <html lang="id" className={`${lexend.variable} ${sourceSans.variable}`}>
        <body>{children}</body>
      </html>
    );
  }

  const role = account.role as Role;
  const nav = [...(NAV[role] ?? NAV.ADMIN_PROYEK), { href: "/realisasi", label: "Realisasi" }];

  return (
    <html lang="id" className={`${lexend.variable} ${sourceSans.variable}`}>
      <body>
        <header>
          <div className="brand">
            <span className="brand-badge" aria-hidden="true">K</span>
            <div>
              <h1>Kas Proyek Mingguan (KBS)</h1>
              <div className="sub">Admin Proyek → PM → Keuangan → QS → Direksi → Rekap</div>
            </div>
          </div>
          <div className="userbar">
            <span className="user-chip">
              <strong>{account.name}</strong>
              <span className="badge st-role">{ROLE_LABELS[role]}</span>
            </span>
            <form action={logoutAction}>
              <button type="submit" className="ghost">Keluar</button>
            </form>
          </div>
        </header>
        <nav aria-label="Navigasi utama">
          {nav.map((n) => {
            const active = pathname === n.href.split("?")[0] && !n.href.includes("?");
            return (
              <Link key={n.href + n.label} href={n.href} aria-current={active ? "page" : undefined} className={active ? "nav-active" : undefined}>
                {n.label}
              </Link>
            );
          })}
        </nav>
        <main>{children}</main>
      </body>
    </html>
  );
}
