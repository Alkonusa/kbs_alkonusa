import { redirect } from "next/navigation";
import { getCurrentAccount, type CurrentAccount } from "./auth";
import { prisma } from "./db";
import { forbidden } from "./errors";
import { ROLES, ROLE_LABELS, ROLE_HOME, type Role } from "./role-labels";

export { ROLES, ROLE_LABELS, ROLE_HOME, type Role };

export async function getAccount(): Promise<CurrentAccount | null> {
  return getCurrentAccount();
}

export async function getRole(): Promise<Role | null> {
  const account = await getCurrentAccount();
  return account && (ROLES as readonly string[]).includes(account.role) ? (account.role as Role) : null;
}

/** Wajib login dengan salah satu role; belum login → ke /login. */
export async function requireRole(...allowed: Role[]): Promise<Role> {
  const account = await getCurrentAccount();
  if (!account) redirect("/login");
  const role = account.role as Role;
  if (!allowed.includes(role)) {
    throw forbidden(`Aksi ini hanya untuk ${allowed.map((r) => ROLE_LABELS[r]).join(" / ")}.`);
  }
  return role;
}

/** Akun + role yang sudah login (untuk server actions yang butuh accountId). */
export async function requireAccount(...allowed: Role[]): Promise<{ account: CurrentAccount; role: Role }> {
  const role = await requireRole(...allowed);
  const account = (await getCurrentAccount())!;
  return { account, role };
}

/** ID proyek tempat akun menjadi Admin Proyek. */
export async function projectIdsForAdmin(accountId: string): Promise<string[]> {
  const rows = await prisma.cashFlowProjectAdmin.findMany({
    where: { accountId },
    select: { projectId: true },
  });
  return rows.map((r) => r.projectId);
}

/** ID proyek tempat akun terdaftar sebagai anggota dengan role tsb. */
export async function projectIdsForMember(accountId: string, role: Role): Promise<string[]> {
  const rows = await prisma.cashFlowProjectMember.findMany({
    where: { accountId, role },
    select: { projectId: true },
  });
  return rows.map((r) => r.projectId);
}

/**
 * Scope daftar untuk role: id proyek yang boleh dilihat.
 * Kosong = tidak dibatasi (SUPERADMIN, atau proyek belum punya anggota/admin terdaftar).
 */
export async function visibleProjectIds(account: CurrentAccount): Promise<string[] | null> {
  if (account.role === "SUPERADMIN") return null;
  if (account.role === "ADMIN_PROYEK") return projectIdsForAdmin(account.id);
  const ids = await projectIdsForMember(account.id, account.role as Role);
  return ids.length ? ids : null;
}

/** Guard aktor per proyek: admin harus terdaftar; anggota harus terdaftar bila slot proyek terisi. */
export async function assertProjectAccess(
  account: CurrentAccount,
  projectId: string,
): Promise<void> {
  if (account.role === "SUPERADMIN") return;
  if (account.role === "ADMIN_PROYEK") {
    const ok = await prisma.cashFlowProjectAdmin.findFirst({ where: { projectId, accountId: account.id } });
    if (!ok) throw forbidden("Anda bukan Admin Proyek untuk proyek ini.");
    return;
  }
  const slotFilled = await prisma.cashFlowProjectMember.findFirst({
    where: { projectId, role: account.role as Role },
  });
  if (!slotFilled) return; // proyek belum punya anggota role ini — role global tetap boleh
  const mine = await prisma.cashFlowProjectMember.findFirst({
    where: { projectId, accountId: account.id, role: account.role as Role },
  });
  if (!mine) throw forbidden("Anda bukan anggota tim proyek ini untuk peran tersebut.");
}
