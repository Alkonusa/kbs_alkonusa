"use server";
import { redirect } from "next/navigation";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { hashPassword } from "@/lib/password";
import { ROLES, requireRole, type Role } from "@/lib/role";
import { toErrorResponse, unprocessable } from "@/lib/errors";

function fail(err: unknown, back: string): never {
  if ((err as { digest?: string })?.digest?.startsWith("NEXT_REDIRECT")) throw err;
  const { message } = toErrorResponse(err);
  redirect(`${back}${back.includes("?") ? "&" : "?"}error=${encodeURIComponent(message)}`);
}
const ids = (fd: FormData, k: string) => fd.getAll(k).map(String).filter(Boolean);
const one = (fd: FormData, k: string) => String(fd.get(k) ?? "").trim();

async function syncAssignments(projectId: string, adminIds: string[], members: Partial<Record<string, string>>) {
  await prisma.$transaction(async (tx) => {
    await tx.cashFlowProjectAdmin.deleteMany({ where: { projectId } });
    if (adminIds.length) await tx.cashFlowProjectAdmin.createMany({ data: adminIds.map((accountId) => ({ projectId, accountId })), skipDuplicates: true });
    await tx.cashFlowProjectMember.deleteMany({ where: { projectId } });
    const rows = Object.entries(members).filter(([, v]) => v).map(([role, accountId]) => ({ projectId, accountId: accountId!, role: role as Role }));
    if (rows.length) await tx.cashFlowProjectMember.createMany({ data: rows, skipDuplicates: true });
  });
}
const memberInput = (fd: FormData) => ({ QS: one(fd, "memberQS"), KEUANGAN: one(fd, "memberKEUANGAN"), DIREKSI: one(fd, "memberDIREKSI") });

export async function createProject(fd: FormData) {
  try {
    await requireRole("SUPERADMIN");
    const name = z.string().trim().min(1, "Nama proyek wajib diisi.").max(120).parse(one(fd, "name"));
    if (await prisma.cashFlowProject.findUnique({ where: { name } })) throw unprocessable("Nama proyek sudah dipakai.");
    const companyName = one(fd, "company");
    const companyId = companyName ? (await prisma.cashFlowCompany.upsert({ where: { name: companyName }, create: { name: companyName }, update: {} })).id : null;
    const p = await prisma.cashFlowProject.create({ data: { name, companyId } });
    await syncAssignments(p.id, ids(fd, "adminIds"), memberInput(fd));
    redirect(`/master?msg=${encodeURIComponent(`Proyek "${name}" dibuat.`)}`);
  } catch (e) { fail(e, "/master"); }
}

export async function updateProject(fd: FormData) {
  const id = one(fd, "projectId"), back = `/master/${id}`;
  try {
    await requireRole("SUPERADMIN");
    const name = z.string().trim().min(1, "Nama proyek wajib diisi.").max(120).parse(one(fd, "name"));
    const dup = await prisma.cashFlowProject.findFirst({ where: { name, NOT: { id } } });
    if (dup) throw unprocessable("Nama proyek sudah dipakai.");
    const companyName2 = one(fd, "company");
    const companyId2 = companyName2 ? (await prisma.cashFlowCompany.upsert({ where: { name: companyName2 }, create: { name: companyName2 }, update: {} })).id : null;
    await prisma.cashFlowProject.update({ where: { id }, data: { name, companyId: companyId2 } });
    await syncAssignments(id, ids(fd, "adminIds"), memberInput(fd));
    redirect(`/master/${id}?msg=${encodeURIComponent("Proyek diperbarui.")}`);
  } catch (e) { fail(e, back); }
}

export async function deleteProject(fd: FormData) {
  try {
    await requireRole("SUPERADMIN");
    const id = one(fd, "projectId");
    const count = await prisma.cashFlowSubmission.count({ where: { projectId: id } });
    if (count) throw unprocessable("Proyek yang sudah punya pengajuan tidak bisa dihapus (isolasi & audit).");
    await prisma.cashFlowProject.delete({ where: { id } });
    redirect(`/master?msg=${encodeURIComponent("Proyek dihapus.")}`);
  } catch (e) { fail(e, `/master/${one(fd, "projectId")}`); }
}

export async function createAccount(fd: FormData) {
  let back = "/master/akun";
  try {
    await requireRole("SUPERADMIN");
    const name = one(fd, "name"), username = one(fd, "username").toLowerCase(), role = one(fd, "role") as Role;
    const password = String(fd.get("password") ?? "");
    if (!name || !username || password.length < 6) throw unprocessable("Nama, username, dan password (min. 6 karakter) wajib diisi.");
    if (!(ROLES as readonly string[]).includes(role)) throw unprocessable("Role tidak valid.");
    if (await prisma.cashFlowAccount.findFirst({ where: { OR: [{ username }, { name }] } })) throw unprocessable("Username atau nama sudah dipakai.");
    await prisma.cashFlowAccount.create({ data: { name, username, role, passwordHash: await hashPassword(password) } });
    redirect(`/master/akun?msg=${encodeURIComponent(`Akun ${name} dibuat.`)}`);
  } catch (e) { fail(e, back); }
}

export async function setAccountActive(fd: FormData) {
  const id = one(fd, "accountId");
  try {
    await requireRole("SUPERADMIN");
    const active = one(fd, "active") === "1";
    const acc = await prisma.cashFlowAccount.findUnique({ where: { id } });
    if (!acc) throw unprocessable("Akun tidak ditemukan.");
    if (!active && acc.role === "SUPERADMIN") throw unprocessable("Superadmin tidak boleh dinonaktifkan.");
    await prisma.$transaction(async (tx) => {
      await tx.cashFlowAccount.update({ where: { id }, data: { active } });
      if (!active) await tx.cashFlowSession.deleteMany({ where: { accountId: id } });
    });
    redirect(`/master/akun?msg=${encodeURIComponent(`Akun ${acc.name} ${active ? "diaktifkan" : "dinonaktifkan"}.`)}`);
  } catch (e) { fail(e, "/master/akun"); }
}

export async function resetPassword(fd: FormData) {
  try {
    await requireRole("SUPERADMIN");
    const id = one(fd, "accountId"), password = String(fd.get("password") ?? "");
    if (password.length < 6) throw unprocessable("Password baru minimal 6 karakter.");
    await prisma.cashFlowAccount.update({ where: { id }, data: { passwordHash: await hashPassword(password) } });
    await prisma.cashFlowSession.deleteMany({ where: { accountId: id } });
    redirect(`/master/akun?msg=${encodeURIComponent("Password direset; sesi lama dicabut.")}`);
  } catch (e) { fail(e, "/master/akun"); }
}
