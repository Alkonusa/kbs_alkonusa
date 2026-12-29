"use server";

import { Prisma, TransferSource } from "@prisma/client";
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
  type TransferSourceLabel,
} from "@/core/engine/alur-kas/alur-kas";
import { prisma } from "@/lib/db";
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
      const status = mode === "ajukan" ? "MENUNGGU_KEUANGAN" : "DRAFT";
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
        mode === "ajukan" ? "Diajukan Admin Proyek ke Keuangan" : "Disimpan sebagai Draft oleh Admin Proyek",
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
      })),
    });
    const s = await loadSubmission(id);
    await assertProjectAccess(account, s.projectId);
    requireStatus(s.status, "MENUNGGU_KEUANGAN");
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

    await prisma.$transaction(async (tx) => {
      for (const r of parsed.rows) {
        await tx.cashFlowItem.update({
          where: { id: r.itemId },
          data: {
            keputusan: r.keputusan === "BELUM" ? null : r.keputusan,
            sumberTransfer:
              r.keputusan === "DISETUJUI" ? (SOURCE_BY_LABEL[r.sumber as TransferSourceLabel] as TransferSource) : null,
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
    requireStatus(s.status, "MENUNGGU_KEUANGAN");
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
    const status = keputusan as "DISETUJUI_QS" | "TIDAK_DISETUJUI_QS";
    await prisma.$transaction(async (tx) => {
      await tx.cashFlowSubmission.update({ where: { id }, data: { status, qsNote } });
      await addHistory(
        tx,
        id,
        `${status === "DISETUJUI_QS" ? "Disetujui QS" : "Tidak disetujui QS"}${qsNote ? ` — catatan: ${qsNote}` : ""}`,
      );
      await log(tx, id, role, status === "DISETUJUI_QS" ? "QS_APPROVED" : "QS_REJECTED", qsNote, account.id);
    });
    redirect(
      `/qs?msg=${encodeURIComponent(
        status === "DISETUJUI_QS"
          ? `${s.number} disetujui QS — menunggu Approve ke Direksi di Daftar Pengajuan.`
          : `${s.number} tidak disetujui QS${qsNote ? ` (catatan: ${qsNote})` : ""}. Sampaikan koreksinya via WA ke admin.`,
      )}`,
    );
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
