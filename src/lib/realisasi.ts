import Decimal from "decimal.js";
import { prisma } from "@/lib/db";
import { buildKartuKbs, hitungSisaSaldo, hitungSisaTersedia, LEGACY_SOURCE_TO_SENDER, type RealisasiSenderKey } from "@/core/engine/realisasi/realisasi";

const dstr = (v: unknown) => new Decimal(String(v ?? 0));

export async function getPeriodeForDate(projectId: string, date: Date) {
  return prisma.cashFlowRealisasiPeriode.findFirst({
    where: { projectId, startDate: { lte: date }, endDate: { gte: date } },
    orderBy: { startDate: "desc" },
  });
}
export async function getLatestPeriode(projectId: string) {
  return prisma.cashFlowRealisasiPeriode.findFirst({ where: { projectId }, orderBy: { startDate: "desc" } });
}

export function sisaFromPeriode(p: {
  saldoAwal: unknown;
  transfers: { statusDitransfer: boolean; nominalSetelah: unknown; sender: string }[];
  entries: { statusKoreksi: string; nominalDisetujui: unknown }[];
}) {
  const r = hitungSisaSaldo({
    saldoAwal: dstr(p.saldoAwal).toFixed(2),
    transfer: p.transfers.filter((t) => t.statusDitransfer).map((t) => dstr(t.nominalSetelah).toFixed(2)),
    realisasiDisetujui: p.entries.filter((e) => e.statusKoreksi === "DISETUJUI").map((e) => dstr(e.nominalDisetujui).toFixed(2)),
  });
  const perSender: Record<RealisasiSenderKey, Decimal> = { SMEP: new Decimal(0), BU_LULUK: new Decimal(0), BU_REGINA: new Decimal(0) };
  for (const t of p.transfers.filter((x) => x.statusDitransfer)) {
    const k = LEGACY_SOURCE_TO_SENDER[t.sender] ?? (t.sender as RealisasiSenderKey);
    if (k in perSender) perSender[k] = perSender[k].plus(dstr(t.nominalSetelah));
  }
  perSender.SMEP = perSender.SMEP.plus(r.saldoAwal);
  // Alokasikan sisaSaldo ke pengirim proporsional terhadap (transfer + saldo awal di SMEP).
  const totalBase = perSender.SMEP.plus(perSender.BU_LULUK).plus(perSender.BU_REGINA);
  const sisaPerSender: Record<RealisasiSenderKey, Decimal> = { SMEP: new Decimal(0), BU_LULUK: new Decimal(0), BU_REGINA: new Decimal(0) };
  if (r.sisaSaldo.gt(0) && totalBase.gt(0)) {
    let allocated = new Decimal(0);
    (Object.keys(perSender) as RealisasiSenderKey[]).forEach((k, i, arr) => {
      if (i === arr.length - 1) sisaPerSender[k] = r.sisaSaldo.minus(allocated);
      else { sisaPerSender[k] = r.sisaSaldo.times(perSender[k]).div(totalBase); allocated = allocated.plus(sisaPerSender[k]); }
    });
  } else if (r.sisaSaldo.gt(0)) sisaPerSender.SMEP = r.sisaSaldo;
  return { ...r, perSender, sisaPerSender };
}

export async function loadPeriodeDetail(periodeId: string) {
  const p = await prisma.cashFlowRealisasiPeriode.findUnique({
    where: { id: periodeId },
    include: {
      project: { include: { company: true } },
      entries: { orderBy: [{ urutan: "asc" }, { createdAt: "asc" }] },
      transfers: { orderBy: { createdAt: "asc" } },
      ledger: true,
    },
  });
  if (!p) return null;
  const calc = sisaFromPeriode(p);
  const tersedia = hitungSisaTersedia(
    { SMEP: calc.sisaPerSender.SMEP.toFixed(2), BU_LULUK: calc.sisaPerSender.BU_LULUK.toFixed(2), BU_REGINA: calc.sisaPerSender.BU_REGINA.toFixed(2) },
    p.ledger.map((l) => ({ sender: l.sender, amount: l.amount.toString(), status: l.status })),
  );
  const kartu = buildKartuKbs({
    saldoAwal: dstr(p.saldoAwal).toFixed(2),
    transfers: p.transfers.map((t) => ({ tanggal: t.tanggal ? t.tanggal.toISOString().slice(0, 10) : "", sender: t.sender, nominalSetelah: t.nominalSetelah.toString(), statusDitransfer: t.statusDitransfer })),
    entries: p.entries.map((e) => ({ tanggal: e.date ? e.date.toISOString().slice(0, 10) : "", accountCode: e.accountCode, uraian: e.uraian, nominalDisetujui: e.nominalDisetujui?.toString() ?? "0", statusKoreksi: e.statusKoreksi })),
  });
  return { periode: p, calc, tersedia, kartu };
}
