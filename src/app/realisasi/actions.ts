"use server";
import { redirect } from "next/navigation";
import Decimal from "decimal.js";
import { prisma } from "@/lib/db";
import { assertProjectAccess, requireAccount } from "@/lib/role";
import { toErrorResponse, conflict, unprocessable, notFound } from "@/lib/errors";
import { realisasiPeriodeSchema, realisasiEntrySchema, koreksiEntrySchema, transferSchema, hitungSisaSaldo } from "@/core/engine/realisasi/realisasi";
import { getLatestPeriode, sisaFromPeriode } from "@/lib/realisasi";

function fail(err: unknown, back: string): never {
  if ((err as { digest?: string })?.digest?.startsWith("NEXT_REDIRECT")) throw err;
  const { message } = toErrorResponse(err);
  redirect(`${back}${back.includes("?") ? "&" : "?"}error=${encodeURIComponent(message)}`);
}
const one = (fd: FormData, k: string) => String(fd.get(k) ?? "").trim();

export async function createPeriode(fd: FormData) {
  const projectId = one(fd, "projectId");
  const back = `/realisasi?projectId=${projectId}`;
  try {
    const { account } = await requireAccount("KEUANGAN", "SUPERADMIN");
    const input = realisasiPeriodeSchema.parse({ projectId, name: one(fd, "name"), startDate: one(fd, "startDate"), endDate: one(fd, "endDate"), saldoAwal: one(fd, "saldoAwal") || "0" });
    await assertProjectAccess(account, projectId);
    const start = new Date(`${input.startDate}T00:00:00.000Z`); const end = new Date(`${input.endDate}T00:00:00.000Z`);
    const overlap = await prisma.cashFlowRealisasiPeriode.findFirst({ where: { projectId, startDate: { lte: end }, endDate: { gte: start } } });
    if (overlap) throw unprocessable("Periode tumpang tindih dengan periode lain proyek ini.");
    const prev = await getLatestPeriode(projectId);
    let saldoAwal = new Decimal(input.saldoAwal);
    let manual = false;
    if (prev) {
      // Saldo awal = sisa periode sebelumnya; boleh dikoreksi manual dari nilai itu.
      const prevFull = await prisma.cashFlowRealisasiPeriode.findUnique({ where: { id: prev.id }, include: { transfers: true, entries: true } });
      if (prevFull) {
        const sisa = sisaFromPeriode(prevFull).sisaSaldo;
        if (!one(fd, "saldoAwal")) saldoAwal = sisa;
        manual = !saldoAwal.equals(sisa);
      }
    } else manual = true;
    const p = await prisma.cashFlowRealisasiPeriode.create({ data: { projectId, name: input.name ?? "", startDate: start, endDate: end, saldoAwal: saldoAwal.toFixed(2), saldoAwalManual: manual, createdById: account.id } });
    redirect(`/realisasi/${projectId}/${p.id}?msg=${encodeURIComponent("Periode realisasi dibuat.")}`);
  } catch (e) { fail(e, back); }
}

export async function setSaldoAwalManual(fd: FormData) {
  const periodeId = one(fd, "periodeId"); const back = `/realisasi?periode=${periodeId}`;
  try {
    const { account } = await requireAccount("KEUANGAN", "SUPERADMIN");
    const p = await prisma.cashFlowRealisasiPeriode.findUnique({ where: { id: periodeId } });
    if (!p) throw notFound();
    await assertProjectAccess(account, p.projectId);
    if (p.locked) throw conflict("Periode sudah dikunci.");
    const v = new Decimal(one(fd, "saldoAwal") || "0");
    if (!v.isFinite() || v.lt(0)) throw unprocessable("Saldo awal tidak valid.");
    await prisma.cashFlowRealisasiPeriode.update({ where: { id: periodeId }, data: { saldoAwal: v.toFixed(2), saldoAwalManual: true } });
    redirect(`${back}&msg=${encodeURIComponent("Saldo awal diperbarui.")}`);
  } catch (e) { fail(e, back); }
}

export async function addRealisasiEntry(fd: FormData) {
  const periodeId = one(fd, "periodeId"); const back = `/realisasi?periode=${periodeId}`;
  try {
    const { account } = await requireAccount("ADMIN_PROYEK", "SUPERADMIN");
    const input = realisasiEntrySchema.parse({ periodeId, date: one(fd, "date"), accountCode: one(fd, "accountCode"), uraian: one(fd, "uraian"), nominal: one(fd, "nominal") });
    const p = await prisma.cashFlowRealisasiPeriode.findUnique({ where: { id: periodeId } });
    if (!p) throw notFound();
    await assertProjectAccess(account, p.projectId);
    if (p.locked) throw conflict("Periode sudah dikunci.");
    const count = await prisma.cashFlowRealisasiEntry.count({ where: { periodeId } });
    await prisma.cashFlowRealisasiEntry.create({ data: { periodeId, date: input.date ? new Date(`${input.date}T00:00:00.000Z`) : null, accountCode: input.accountCode, uraian: input.uraian, nominal: new Decimal(input.nominal).toFixed(2), createdById: account.id, urutan: count } });
    redirect(`${back}&msg=${encodeURIComponent("Baris realisasi ditambahkan.")}`);
  } catch (e) { fail(e, back); }
}

export async function koreksiRealisasiEntry(fd: FormData) {
  const periodeId = one(fd, "periodeId"); const back = `/realisasi?periode=${periodeId}`;
  try {
    const { account } = await requireAccount("KEUANGAN");
    const input = koreksiEntrySchema.parse({ entryId: one(fd, "entryId"), statusKoreksi: one(fd, "statusKoreksi"), nominalDisetujui: one(fd, "nominalDisetujui"), catatanKoreksi: one(fd, "catatanKoreksi") });
    const e = await prisma.cashFlowRealisasiEntry.findUnique({ where: { id: input.entryId }, include: { periode: true } });
    if (!e) throw notFound();
    await assertProjectAccess(account, e.periode.projectId);
    if (e.periode.locked) throw conflict("Periode sudah dikunci.");
    const disetujui = input.nominalDisetujui ? new Decimal(input.nominalDisetujui) : null;
    if (input.statusKoreksi === "DISETUJUI" && !disetujui) throw unprocessable("Nominal disetujui wajib diisi.");
    if ((input.statusKoreksi === "DITOLAK" || (disetujui && !disetujui.equals(e.nominal))) && !input.catatanKoreksi) throw unprocessable("Catatan wajib diisi bila nominal berubah atau ditolak.");
    await prisma.$transaction(async (tx) => {
      await tx.cashFlowRealisasiEntry.update({ where: { id: e.id }, data: { statusKoreksi: input.statusKoreksi, nominalDisetujui: disetujui ? disetujui.toFixed(2) : e.nominalDisetujui, catatanKoreksi: input.catatanKoreksi ?? "", koreksiById: account.id } });
      await tx.cashFlowActivityLog.create({ data: { actorRole: "KEUANGAN", actorId: account.id, action: "REALISASI_KOREKSI", detail: `${e.accountCode} ${input.statusKoreksi} ${disetujui?.toFixed(2) ?? ""}` } });
    });
    // Guard saldo negatif setelah koreksi
    const full = await prisma.cashFlowRealisasiPeriode.findUnique({ where: { id: periodeId }, include: { transfers: true, entries: true } });
    if (full) {
      const calc = hitungSisaSaldo({ saldoAwal: full.saldoAwal.toString(), transfer: full.transfers.filter((t) => t.statusDitransfer).map((t) => t.nominalSetelah.toString()), realisasiDisetujui: full.entries.filter((x) => x.statusKoreksi === "DISETUJUI").map((x) => x.nominalDisetujui?.toString() ?? "0") });
      if (calc.sisaSaldo.lt(0)) throw unprocessable("Koreksi menyebabkan sisa saldo negatif.");
    }
    redirect(`${back}&msg=${encodeURIComponent("Koreksi tersimpan.")}`);
  } catch (e) { fail(e, back); }
}

export async function markTransferDitransfer(fd: FormData) {
  const periodeId = one(fd, "periodeId"); const back = `/realisasi?periode=${periodeId}`;
  try {
    const { account } = await requireAccount("KEUANGAN");
    const input = transferSchema.parse({ transferId: one(fd, "transferId"), tanggal: one(fd, "tanggal"), nominalSetelah: one(fd, "nominalSetelah"), statusDitransfer: one(fd, "statusDitransfer") });
    const t = await prisma.cashFlowRealisasiTransfer.findUnique({ where: { id: input.transferId }, include: { periode: true } });
    if (!t) throw notFound();
    await assertProjectAccess(account, t.projectId);
    if (t.periode.locked) throw conflict("Periode sudah dikunci.");
    const setelah = new Decimal(input.nominalSetelah);
    const potongan = t.nominalSebelum.minus(setelah);
    if (potongan.lt(0)) throw unprocessable("Nominal setelah potongan tidak boleh melebihi nominal sebelum potongan.");
    await prisma.cashFlowRealisasiTransfer.update({ where: { id: t.id }, data: { tanggal: input.tanggal ? new Date(`${input.tanggal}T00:00:00.000Z`) : null, nominalSetelah: setelah.toFixed(2), potongan: potongan.toFixed(2), statusDitransfer: input.statusDitransfer === "true", markedById: account.id } });
    redirect(`${back}&msg=${encodeURIComponent("Status transfer diperbarui.")}`);
  } catch (e) { fail(e, back); }
}

export async function addTransferManual(fd: FormData) {
  const periodeId = one(fd, "periodeId"); const back = `/realisasi?periode=${periodeId}`;
  try {
    const { account } = await requireAccount("KEUANGAN");
    const p = await prisma.cashFlowRealisasiPeriode.findUnique({ where: { id: periodeId } });
    if (!p) throw notFound();
    await assertProjectAccess(account, p.projectId);
    const sender = one(fd, "sender") as "SMEP" | "BU_LULUK" | "BU_REGINA";
    const amt = new Decimal(one(fd, "nominalSetelah") || "0");
    if (!amt.isFinite() || amt.lt(0)) throw unprocessable("Nominal tidak valid.");
    await prisma.cashFlowRealisasiTransfer.create({ data: { periodeId, projectId: p.projectId, sender, nominalSebelum: amt.toFixed(2), nominalSetelah: amt.toFixed(2), potongan: "0", manual: true, statusDitransfer: one(fd, "statusDitransfer") === "true", tanggal: one(fd, "tanggal") ? new Date(`${one(fd, "tanggal")}T00:00:00.000Z`) : null, catatan: one(fd, "catatan"), markedById: account.id } });
    redirect(`${back}&msg=${encodeURIComponent("Transfer manual ditambahkan.")}`);
  } catch (e) { fail(e, back); }
}

export async function lockPeriode(fd: FormData) {
  const periodeId = one(fd, "periodeId"); const back = `/realisasi?periode=${periodeId}`;
  try {
    const { account } = await requireAccount("KEUANGAN", "DIREKSI", "SUPERADMIN");
    const p = await prisma.cashFlowRealisasiPeriode.findUnique({ where: { id: periodeId } });
    if (!p) throw notFound();
    await assertProjectAccess(account, p.projectId);
    await prisma.cashFlowRealisasiPeriode.update({ where: { id: periodeId }, data: { locked: true } });
    redirect(`${back}&msg=${encodeURIComponent("Periode dikunci.")}`);
  } catch (e) { fail(e, back); }
}
