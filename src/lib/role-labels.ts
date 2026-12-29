// Konstanta role murni (aman untuk client component).
export const ROLES = ["SUPERADMIN", "ADMIN_PROYEK", "KEUANGAN", "QS", "DIREKSI", "PROJECT_MANAGER"] as const;
export type Role = (typeof ROLES)[number];

export const ROLE_LABELS: Record<Role, string> = {
  SUPERADMIN: "Superadmin",
  ADMIN_PROYEK: "Admin Proyek",
  KEUANGAN: "Keuangan",
  QS: "QS",
  DIREKSI: "Direksi",
  PROJECT_MANAGER: "Project Manager",
};

export const ROLE_HOME: Record<Role, string> = {
  SUPERADMIN: "/master",
  ADMIN_PROYEK: "/daftar",
  KEUANGAN: "/daftar?status=MENUNGGU_KEUANGAN",
  QS: "/qs",
  DIREKSI: "/daftar",
  PROJECT_MANAGER: "/pm",
};
