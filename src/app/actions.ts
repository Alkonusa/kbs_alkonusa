"use server";

import { Prisma, TransferSource } from "@prisma/client";
import Decimal from "decimal.js";
import { redirect } from "next/navigation";
import { z } from "zod";
import {
  SOURCE_BY_LABEL,
  approvedItems,
  approvedTotal,
  financeOutcome,
  formatNomor,
  formatRupiah,
  financeReviewSchema,
  newSubmissionSchema,
  pmReviewSchema,
  hitungPotongan,
  subtotalKeyMap,
  type TransferSourceLabel,
} from "@/core/engine/alur-kas/alur-kas";
import { prisma } from "@/lib/db";
import { loadPeriodeDetail, getPeriodeForDate, getLatestPeriode } from "@/lib/realisasi";
import { AppError, conflict, notFound, toErrorResponse, unprocessable } from "@/lib/errors";
import { assertProjectAccess, requireAccount, requireRole, type Role } from "@/lib/role";

type Tx = Prisma.TransactionClient;

async function log(tx: Tx, submissionId: string, role: Role, action: string, detail = "", actorId?: string) {
  await tx.cashFlowActivityLog.create({ data: { submissionId, actorRole: role, actorId, action, detail } });
}
async function addHistory(tx: Tx, submissionId: string, text: string) {
  await tx.cashFlowHistory.create({ data: { submissionId, text } });
}

/** redirect() Next melempar error khusus — jangan pernah ditelan catch lalu diubah jadi pesan gagal. */
function isRedirectError(err: unknown): boolean {
  return typeof err === "object" && err !== null && "digest" in err && String((err as { digest: unknown }).digest).startsWith("NEXT_REDIRECT");
}

function fail(err: unknown, back: string): never {
  const { message } = toErrorResponse(err);
  redirect(`${back}${back.includes("?") ? "&" : "?"}error=${encodeURIComponent(message)}`);
}

async function loadSubmission(id: string) {
  const s = await prisma.cashFlowSubmission.findUnique({
    where: { id },
    include: { items: { orderBy: { urutan: "asc" } } },
  });
  if (!s) throw notFound();
  return s;
}
const requireStatus = (status: string, expected: string) => {
  if (status !== expected) throw conflict("Status pengajuan sudah berubah/tidak sesuai tahap ini.");
};

/** Alokasi nomor atomik: lock baris counter lewat UPDATE … RETURNING dalam transaksi yang sama. */
async function allocateNumber(tx: Tx): Promise<string> {
  await tx.$executeRaw`INSERT INTO "CashFlowCounter" (id, seq) VALUES (1, 0) ON CONFLICT (id) DO NOTHING`;
  const rows = await tx.$queryRaw<{ seq: number }[]>`
    UPDATE "CashFlowCounter" SET seq = seq + 1 WHERE id = 1 RETURNING seq`;
  return formatNomor(rows[0].seq);
}

export async function createSubmission(formData: FormData) {
  let back = "/baru";
  try {
    const { account, role } = await requireAccount("ADMIN_PROYEK");
    const mode = String(formData.get("mode") ?? "ajukan");
    const input = newSubmissionSchema.parse({
      projectId: String(formData.get("projectId") ?? ""),
      date: String(formData.get("date") ?? ""),
      items: (formData.getAll("keterangan") as string[]).map((keterangan, i) => ({
        keterangan,
        nominal: String(formData.getAll("nominal")[i] ?? ""),
      })),
    });
    const project = await prisma.cashFlowProject.findUnique({ where: { id: input.projectId } });
    if (!project) throw unprocessable("Proyek wajib dipilih.");
    await assertProjectAccess(account, input.projectId);

    const created = await prisma.$transaction(async (tx) => {
      const number = mode === "ajukan" ? await allocateNumber(tx) : null;
      const status = mode === "ajukan" ? "MENUNGGU_PM" : "DRAFT";
      const s = await tx.cashFlowSubmission.create({
        data: {
          number,
          projectId: input.projectId,
          date: new Date(`${input.date}T00:00:00.000Z`),
          status,
          createdById: account.id,
          items: {
            create: input.items.map((it, i) => ({
              keterangan: it.keterangan,
              nominal: new Prisma.Decimal(it.nominal),
              urutan: i,
            })),
          },
        },
      });
      await addHistory(
        tx,
        s.id,
        mode === "ajukan" ? "Diajukan Admin Proyek ke Project Manager" : "Disimpan sebagai Draft oleh Admin Proyek",
      );
      await log(tx, s.id, role, mode === "ajukan" ? "SUBMISSION_SUBMITTED" : "SUBMISSION_DRAFT_SAVED", number ?? "", account.id);
      return s;
    });
    redirect(
      mode === "ajukan"
        ? `/daftar/${created.id}`
        : `/daftar?msg=${encodeURIComponent("Draft tersimpan. Belum bernomor dan belum terkirim ke Keuangan.")}`,
    );
  } catch (err) {
    if (isRedirectError(err)) throw err;
    if (err instanceof z.ZodError) err = unprocessable(err.issues[0]?.message ?? "Data tidak valid.");
    fail(err, back);
  }
}

export async function saveFinanceReview(formData: FormData) {
  const id = String(formData.get("submissionId") ?? "");
  const back = `/daftar/${id}`;
  try {
    const { account, role } = await requireAccount("KEUANGAN");
    const ids = formData.getAll("itemId").map(String);
    const parsed = financeReviewSchema.parse({
      rows: ids.map((itemId, i) => ({
        itemId,
        keputusan: String(formData.get(`keputusan-${i}`) ?? "BELUM"),
        sumber: String(formData.getAll("sumber")[i] ?? ""),
        nominalFinal: String(formData.getAll("nominalFinal")[i] ?? ""),
        alasanFinal: String(formData.getAll("alasanFinal")[i] ?? ""),
      })),
    });
    const s = await loadSubmission(id);
    await assertProjectAccess(account, s.projectId);
    if (!["MENUNGGU_KEUANGAN", "DIKEMBALIKAN_QS", "DISETUJUI_PM"].includes(s.status)) throw conflict("Status pengajuan sudah berubah/tidak sesuai tahap ini.");
    const owned = new Set(s.items.map((i) => i.id));
    if (parsed.rows.some((r) => !owned.has(r.itemId))) throw unprocessable("Baris tidak termasuk pengajuan ini.");

    const outcome = financeOutcome(
      parsed.rows.map((r) => ({
        nominal: 0,
        keputusan: r.keputusan === "BELUM" ? null : r.keputusan,
        sumberTransfer: r.sumber || null,
      })),
    );
    if (outcome === "BELUM_ADA_KEPUTUSAN") throw unprocessable("Belum ada keputusan pada baris mana pun.");
    const itemById = new Map(s.items.map((i) => [i.id, i]));
    for (const r of parsed.rows) {
      const it = itemById.get(r.itemId)!;
      if (r.keputusan === "DISETUJUI") {
        const nf = new Decimal(r.nominalFinal ?? "0");
        if (!nf.isFinite() || nf.lte(0)) throw unprocessable("Nominal final wajib diisi untuk baris yang disetujui.");
        if (nf.gt(new Decimal(it.nominal.toString()))) throw unprocessable("Nominal final tidak boleh melebihi nominal awal.");
        const banding = it.nominalUsulPm ? new Decimal(it.nominalUsulPm.toString()) : new Decimal(it.nominal.toString());
        if (!nf.equals(banding) && !(r.alasanFinal ?? "").trim()) throw unprocessable("Alasan wajib diisi bila nominal final berbeda dari usulan PM/nominal awal.");
      }
    }

    await prisma.$transaction(async (tx) => {
      for (const r of parsed.rows) {
        await tx.cashFlowItem.update({
          where: { id: r.itemId },
          data: {
            keputusan: r.keputusan === "BELUM" ? null : r.keputusan,
            sumberTransfer:
              r.keputusan === "DISETUJUI" ? (SOURCE_BY_LABEL[r.sumber as TransferSourceLabel] as TransferSource) : null,
            nominalFinal: r.keputusan === "DISETUJUI" ? new Prisma.Decimal(r.nominalFinal ?? "0") : null,
            alasanFinal: r.keputusan === "DISETUJUI" ? (r.alasanFinal ?? "").trim() : "",
          },
        });
      }
      const disetujui = parsed.rows.filter((r) => r.keputusan === "DISETUJUI").length;
      const ditolak = parsed.rows.filter((r) => r.keputusan === "DITOLAK").length;
      if (outcome === "DITOLAK_KEUANGAN") {
        await tx.cashFlowSubmission.update({ where: { id }, data: { status: "DITOLAK_KEUANGAN" } });
        await addHistory(tx, id, "Semua baris ditolak Keuangan");
        await log(tx, id, role, "FINANCE_ALL_REJECTED", `ditolak=${ditolak}`, account.id);
      } else {
        if (s.status !== "MENUNGGU_KEUANGAN") await tx.cashFlowSubmission.update({ where: { id }, data: { status: "MENUNGGU_KEUANGAN", potonganTersimpan: false } });
        await addHistory(tx, id, `Hasil pengecekan Keuangan disimpan — disetujui ${disetujui} baris, ditolak ${ditolak} baris`);
        await log(tx, id, role, "FINANCE_REVIEW_SAVED", `disetujui=${disetujui} ditolak=${ditolak}`, account.id);
      }
    });
    redirect(
      outcome === "DITOLAK_KEUANGAN"
        ? `/daftar/${id}?msg=${encodeURIComponent("Pengajuan ditolak Keuangan (semua baris ditolak).")}`
        : `${back}?hasil=1`,
    );
  } catch (err) {
    if (isRedirectError(err)) throw err;
    if (err instanceof z.ZodError) err = unprocessable(err.issues[0]?.message ?? "Data tidak valid.");
    fail(err, back);
  }
}

export async function forwardToQs(formData: FormData) {
  const id = String(formData.get("submissionId") ?? "");
  const back = `/daftar/${id}`;
  try {
    const { account, role } = await requireAccount("KEUANGAN");
    const s = await loadSubmission(id);
    await assertProjectAccess(account, s.projectId);
    if (!["MENUNGGU_KEUANGAN", "DIKEMBALIKAN_QS"].includes(s.status)) throw conflict("Status pengajuan sudah berubah/tidak sesuai tahap ini.");
    const approved = approvedItems(s.items);
    if (!approved.length) throw conflict("Belum ada baris disetujui untuk diajukan ke QS.");
    await prisma.$transaction(async (tx) => {
      await tx.cashFlowSubmission.update({ where: { id }, data: { status: "DIAJUKAN_QS" } });
      await addHistory(tx, id, `Diajukan Keuangan ke QS, total disetujui ${formatRupiah(approvedTotal(s.items))}`);
      await log(tx, id, role, "FORWARDED_TO_QS", "", account.id);
    });
    redirect(`/qs?msg=${encodeURIComponent(`Pengajuan ${s.number} diajukan ke QS — Keuangan tidak dapat mengubahnya lagi.`)}`);
  } catch (err) {
    if (isRedirectError(err)) throw err;
    fail(err, back);
  }
}

export async function qsDecide(formData: FormData) {
  const id = String(formData.get("submissionId") ?? "");
  const back = `/qs/${id}`;
  try {
    const { account, role } = await requireAccount("QS");
    const keputusan = String(formData.get("keputusan") ?? "");
    if (!["DISETUJUI_QS", "TIDAK_DISETUJUI_QS"].includes(keputusan)) throw unprocessable("Keputusan QS tidak valid.");
    const qsNote = z.string().trim().max(500, "Catatan QS maksimal 500 karakter.").parse(String(formData.get("qsNote") ?? ""));
    const s = await loadSubmission(id);
    await assertProjectAccess(account, s.projectId);
    requireStatus(s.status, "DIAJUKAN_QS");
    if (keputusan === "TIDAK_DISETUJUI_QS" && !qsNote) throw unprocessable("Catatan QS wajib diisi bila pengajuan dikembalikan untuk revisi.");
    const status = keputusan === "DISETUJUI_QS" ? "DISETUJUI_QS" : "DIKEMBALIKAN_QS";
    await prisma.$transaction(async (tx) => {
      await tx.cashFlowSubmission.update({ where: { id }, data: { status, qsNote } });
      await addHistory(
        tx,
        id,
        `${status === "DISETUJUI_QS" ? "Disetujui QS" : "Dikembalikan QS untuk revisi Keuangan"}${qsNote ? ` — catatan: ${qsNote}` : ""}`,
      );
      await log(tx, id, role, status === "DISETUJUI_QS" ? "QS_APPROVED" : "QS_REJECTED", qsNote, account.id);
    });
    redirect(
      `/qs?msg=${encodeURIComponent(
        status === "DISETUJUI_QS"
          ? `${s.number} disetujui QS — menunggu Approve ke Direksi di Daftar Pengajuan.`
          : `${s.number} dikembalikan QS untuk revisi Keuangan (catatan: ${qsNote}).`,
      )}`,
    );
  } catch (err) {
    if (isRedirectError(err)) throw err;
    if (err instanceof z.ZodError) err = unprocessable(err.issues[0]?.message ?? "Data tidak valid.");
    fail(err, back);
  }
}

export async function savePmReview(formData: FormData) {
  const id = String(formData.get("submissionId") ?? "");
  const back = `/pm/${id}`;
  try {
    const { account, role } = await requireAccount("PROJECT_MANAGER");
    const ids = formData.getAll("itemId").map(String);
    const parsed = pmReviewSchema.parse({
      rows: ids.map((itemId, i) => ({
        itemId,
        keputusanPm: String(formData.get(`keputusanPm-${i}`) ?? "BELUM"),
        nominalUsulPm: String(formData.getAll("nominalUsulPm")[i] ?? ""),
        alasanPm: String(formData.getAll("alasanPm")[i] ?? ""),
      })),
    });
    const s = await loadSubmission(id);
    await assertProjectAccess(account, s.projectId);
    requireStatus(s.status, "MENUNGGU_PM");
    const byId = new Map(s.items.map((i) => [i.id, i]));
    if (parsed.rows.some((r) => !byId.has(r.itemId))) throw unprocessable("Baris tidak termasuk pengajuan ini.");
    if (!parsed.rows.some((r) => r.keputusanPm !== "BELUM")) throw unprocessable("Belum ada keputusan. Setujui atau Tolak minimal satu baris.");
    for (const r of parsed.rows) {
      const it = byId.get(r.itemId)!;
      const awal = new Decimal(it.nominal.toString());
      if (r.keputusanPm === "DITOLAK" && !(r.alasanPm ?? "").trim()) throw unprocessable("Alasan wajib diisi bila baris ditolak PM.");
      if (r.keputusanPm === "DISETUJUI" && (r.nominalUsulPm ?? "").trim() !== "") {
        const usul = new Decimal(r.nominalUsulPm!);
        if (!usul.isFinite() || usul.lte(0)) throw unprocessable("Nominal usulan PM harus lebih dari 0.");
        if (!usul.lt(awal)) throw unprocessable("Nominal usulan PM harus kurang dari nominal awal.");
        if (!(r.alasanPm ?? "").trim()) throw unprocessable("Alasan koreksi wajib diisi bila nominal diusulkan berubah.");
      }
    }
    const disetujui = parsed.rows.filter((r) => r.keputusanPm === "DISETUJUI").length;
    const ditolak = parsed.rows.filter((r) => r.keputusanPm === "DITOLAK").length;
    await prisma.$transaction(async (tx) => {
      for (const r of parsed.rows) {
        const usulRaw = (r.nominalUsulPm ?? "").trim();
        await tx.cashFlowItem.update({
          where: { id: r.itemId },
          data: {
            keputusanPm: r.keputusanPm === "BELUM" ? null : r.keputusanPm,
            nominalUsulPm: r.keputusanPm === "DISETUJUI" && usulRaw !== "" ? new Prisma.Decimal(usulRaw) : null,
            alasanPm: (r.alasanPm ?? "").trim(),
          },
        });
      }
      if (disetujui === 0) {
        await tx.cashFlowSubmission.update({ where: { id }, data: { status: "DITOLAK_PM" } });
        await addHistory(tx, id, "Semua baris ditolak Project Manager");
        await log(tx, id, role, "PM_ALL_REJECTED", `ditolak=${ditolak}`, account.id);
      } else {
        await tx.cashFlowSubmission.update({ where: { id }, data: { status: "DISETUJUI_PM" } });
        await addHistory(tx, id, `Hasil pemeriksaan PM disimpan — disetujui ${disetujui} baris, ditolak ${ditolak} baris`);
        await log(tx, id, role, "PM_REVIEW_SAVED", `disetujui=${disetujui} ditolak=${ditolak}`, account.id);
      }
    });
    redirect(disetujui === 0 ? `/pm?msg=${encodeURIComponent("Pengajuan ditolak PM (semua baris ditolak).")}` : `${back}?msg=${encodeURIComponent("Pemeriksaan PM tersimpan. Teruskan ke Keuangan bila siap.")}`);
  } catch (err) {
    if (isRedirectError(err)) throw err;
    if (err instanceof z.ZodError) err = unprocessable(err.issues[0]?.message ?? "Data tidak valid.");
    fail(err, back);
  }
}

export async function forwardPmToFinance(formData: FormData) {
  const id = String(formData.get("submissionId") ?? "");
  const back = `/pm/${id}`;
  try {
    const { account, role } = await requireAccount("PROJECT_MANAGER");
    const s = await loadSubmission(id);
    await assertProjectAccess(account, s.projectId);
    requireStatus(s.status, "DISETUJUI_PM");
    await prisma.$transaction(async (tx) => {
      await tx.cashFlowSubmission.update({ where: { id }, data: { status: "MENUNGGU_KEUANGAN" } });
      await addHistory(tx, id, "Diteruskan PM ke Keuangan");
      await log(tx, id, role, "PM_FORWARDED_TO_FINANCE", "", account.id);
    });
    redirect(`/daftar/${id}?msg=${encodeURIComponent(`Pengajuan ${s.number} diteruskan ke Keuangan.`)}`);
  } catch (err) {
    if (isRedirectError(err)) throw err;
    fail(err, back);
  }
}

export async function savePotongan(formData: FormData) {
  const id = String(formData.get("submissionId") ?? "");
  const back = `/daftar/${id}`;
  try {
    const { account, role } = await requireAccount("KEUANGAN");
    const s = await loadSubmission(id);
    await assertProjectAccess(account, s.projectId);
    requireStatus(s.status, "DISETUJUI_QS");
    // Sisa saldo otomatis dari Realisasi bila periode ada; fallback input manual lama.
    const periodeRef = (await getPeriodeForDate(s.projectId, s.date)) ?? (await getLatestPeriode(s.projectId));
    const detail = periodeRef ? await loadPeriodeDetail(periodeRef.id) : null;
    const sisa = detail ? {
      SMEP: detail.tersedia.SMEP, BU_LULUK: detail.tersedia.BU_LULUK, BU_REGINA: detail.tersedia.BU_REGINA, KANTOR: new Decimal(0),
    } : {
      SMEP: new Decimal(String(formData.get("sisa-SMEP") ?? "0") || "0"),
      BU_LULUK: new Decimal(String(formData.get("sisa-BU_LULUK") ?? "0") || "0"),
      BU_REGINA: new Decimal(String(formData.get("sisa-BU_REGINA") ?? "0") || "0"),
      KANTOR: new Decimal(String(formData.get("sisa-KANTOR") ?? "0") || "0"),
    };
    for (const v of Object.values(sisa)) if (!v.isFinite() || v.lt(0)) throw unprocessable("Sisa saldo tidak boleh negatif.");
    const subs = subtotalKeyMap(s.items);
    const hit = hitungPotongan(subs, sisa);
    await prisma.$transaction(async (tx) => {
      if (detail) {
        await tx.$queryRaw`SELECT id FROM "CashFlowRealisasiPeriode" WHERE id = ${detail.periode.id} FOR UPDATE`;
        const existing = await tx.cashFlowRealisasiSaldoLedger.findFirst({ where: { dipakaiSubmissionId: id } });
        if (existing) throw conflict("Sisa saldo pengajuan ini sudah terpakai.");
        const potBySender: Record<string, Decimal> = { SMEP: hit.pot.SMEP, BU_LULUK: hit.pot.BU_LULUK, BU_REGINA: hit.pot.BU_REGINA.plus(hit.pot.KANTOR) };
        let first = true;
        for (const [sender, amt] of Object.entries(potBySender)) {
          if (amt.lte(0)) continue;
          await tx.cashFlowRealisasiSaldoLedger.create({ data: { periodeId: detail.periode.id, projectId: s.projectId, sender: sender as never, sisaTersedia: sisa[sender as keyof typeof sisa].toFixed(2), dipakaiSubmissionId: first ? id : null, amount: amt.toFixed(2), status: "TERPAKAI" } });
          first = false;
        }
        // Catat transfer dari pengajuan (belum ditransfer; Keuangan menandai manual + tanggal).
        const subsMap = subtotalKeyMap(s.items);
        const totalSebelum = subsMap.SMEP.plus(subsMap.BU_LULUK).plus(subsMap.BU_REGINA).plus(subsMap.KANTOR);
        const firstSender: "SMEP" | "BU_LULUK" | "BU_REGINA" = subsMap.SMEP.gt(0) ? "SMEP" : subsMap.BU_LULUK.gt(0) ? "BU_LULUK" : "BU_REGINA";
        if (totalSebelum.gt(0)) {
          await tx.cashFlowRealisasiTransfer.upsert({
            where: { submissionId: id },
            create: { periodeId: detail.periode.id, projectId: s.projectId, sender: firstSender, nominalSebelum: totalSebelum.toFixed(2), potongan: hit.totalPotongan.toFixed(2), nominalSetelah: hit.totalDiterima.toFixed(2), submissionId: id, manual: false },
            update: { nominalSebelum: totalSebelum.toFixed(2), potongan: hit.totalPotongan.toFixed(2), nominalSetelah: hit.totalDiterima.toFixed(2) },
          });
        }
      }
      await tx.cashFlowPotongan.upsert({
        where: { submissionId: id },
        create: {
          submissionId: id, filledById: account.id,
          sisaSmtp: sisa.SMEP.toFixed(2), sisaBuLuluk: sisa.BU_LULUK.toFixed(2), sisaBuRegina: sisa.BU_REGINA.toFixed(2), sisaKantor: sisa.KANTOR.toFixed(2),
          potSmtp: hit.pot.SMEP.toFixed(2), potBuLuluk: hit.pot.BU_LULUK.toFixed(2), potBuRegina: hit.pot.BU_REGINA.toFixed(2), potKantor: hit.pot.KANTOR.toFixed(2),
        },
        update: {
          filledById: account.id, filledAt: new Date(),
          sisaSmtp: sisa.SMEP.toFixed(2), sisaBuLuluk: sisa.BU_LULUK.toFixed(2), sisaBuRegina: sisa.BU_REGINA.toFixed(2), sisaKantor: sisa.KANTOR.toFixed(2),
          potSmtp: hit.pot.SMEP.toFixed(2), potBuLuluk: hit.pot.BU_LULUK.toFixed(2), potBuRegina: hit.pot.BU_REGINA.toFixed(2), potKantor: hit.pot.KANTOR.toFixed(2),
        },
      });
      await tx.cashFlowSubmission.update({ where: { id }, data: { potonganTersimpan: true } });
      await addHistory(tx, id, `Potongan sisa saldo KBS disimpan — total potongan ${formatRupiah(hit.totalPotongan)}, diterima ${formatRupiah(hit.totalDiterima)}`);
      await log(tx, id, role, "POTONGAN_SAVED", `potongan=${hit.totalPotongan.toFixed(2)} diterima=${hit.totalDiterima.toFixed(2)}`, account.id);
    });
    redirect(`${back}?msg=${encodeURIComponent("Potongan sisa saldo tersimpan. Pengajuan siap di-approve Direksi.")}`);
  } catch (err) {
    if (isRedirectError(err)) throw err;
    fail(err, back);
  }
}

export async function rejectDireksi(formData: FormData) {
  const id = String(formData.get("submissionId") ?? "");
  const next = String(formData.get("next") ?? "/daftar");
  const back = next.startsWith("/") ? next : "/daftar";
  try {
    const { account, role } = await requireAccount("DIREKSI");
    const direksiNote = z.string().trim().min(1, "Alasan penolakan Direksi wajib diisi.").max(500).parse(String(formData.get("direksiNote") ?? ""));
    const s = await loadSubmission(id);
    await assertProjectAccess(account, s.projectId);
    requireStatus(s.status, "DISETUJUI_QS");
    await prisma.$transaction(async (tx) => {
      await tx.cashFlowSubmission.update({ where: { id }, data: { status: "DITOLAK_DIREKSI", direksiNote } });
      await addHistory(tx, id, `Ditolak Direksi — alasan: ${direksiNote}`);
      await log(tx, id, role, "DIRECTION_REJECTED", direksiNote, account.id);
    });
    redirect(`${back}${back.includes("?") ? "&" : "?"}msg=${encodeURIComponent(`Pengajuan ${s.number} ditolak Direksi.`)}`);
  } catch (err) {
    if (isRedirectError(err)) throw err;
    if (err instanceof z.ZodError) err = unprocessable(err.issues[0]?.message ?? "Data tidak valid.");
    fail(err, back);
  }
}

export async function approveDireksi(formData: FormData) {
  const id = String(formData.get("submissionId") ?? "");
  const next = String(formData.get("next") ?? "/daftar");
  const back = next.startsWith("/") ? next : "/daftar";
  try {
    const { account, role } = await requireAccount("DIREKSI");
    const s = await loadSubmission(id);
    await assertProjectAccess(account, s.projectId);
    requireStatus(s.status, "DISETUJUI_QS");
    if (!s.potonganTersimpan) throw conflict("Potongan sisa saldo belum diisi Keuangan, pengajuan belum dapat di-approve Direksi.");
    await prisma.$transaction(async (tx) => {
      await tx.cashFlowSubmission.update({ where: { id }, data: { status: "DISETUJUI_DIREKSI" } });
      await addHistory(tx, id, "Disetujui Direksi — masuk rekap");
      await log(tx, id, role, "DIRECTION_APPROVED", "", account.id);
    });
    redirect(`${back}${back.includes("?") ? "&" : "?"}msg=${encodeURIComponent(`Pengajuan ${s.number} disetujui Direksi dan masuk rekap.`)}`);
  } catch (err) {
    if (isRedirectError(err)) throw err;
    if (err instanceof AppError && err.status === 409) {
      redirect(`${back}${back.includes("?") ? "&" : "?"}error=${encodeURIComponent("Pengajuan sudah berubah status, tidak dapat di-approve Direksi.")}`);
    }
    fail(err, back);
  }
}
