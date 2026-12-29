import Decimal from "decimal.js";
import { approvedTotal, subtotalsBySource, TRANSFER_SOURCES, type TransferSourceLabel } from "@/core/engine/alur-kas/alur-kas";
import { prisma } from "@/lib/db";
import { toDateInputValue } from "@/lib/format";

export type RekapDataRow = {
  id: string;
  number: string;
  date: string;
  project: string;
  totalDisetujui: Decimal;
  perSumber: Record<TransferSourceLabel, Decimal>;
  perSumberDiterima: Record<TransferSourceLabel, Decimal>;
  totalPotongan: Decimal;
  totalDiterima: Decimal;
  items: {
    keterangan: string;
    nominal: string;
    nominalUsulPm: string | null;
    nominalFinal: string | null;
    alasanPm: string;
    alasanFinal: string;
    sumber: string;
    efektif: string;
  }[];
};

const POT_KEYS = ["potSmtp", "potBuLuluk", "potBuRegina", "potKantor"] as const;
const SRC_KEYS: TransferSourceLabel[] = [...TRANSFER_SOURCES];

export async function getRekapRows(from: string | null, to: string | null): Promise<RekapDataRow[]> {
  const rows = await prisma.cashFlowSubmission.findMany({
    where: {
      status: "DISETUJUI_DIREKSI",
      ...(from ? { date: { gte: new Date(`${from}T00:00:00.000Z`) } } : {}),
      ...(to ? { date: { lte: new Date(`${to}T00:00:00.000Z`) } } : {}),
    },
    include: { project: true, items: { orderBy: { urutan: "asc" } }, potongan: true },
    orderBy: { createdAt: "desc" },
  });
  return rows.map((r) => {
    const perSumber = subtotalsBySource(r.items);
    const perSumberDiterima = { ...perSumber } as Record<TransferSourceLabel, Decimal>;
    let totalPotongan = new Decimal(0);
    if (r.potongan) {
      SRC_KEYS.forEach((label, i) => {
        const pot = new Decimal(r.potongan![POT_KEYS[i]].toString());
        perSumberDiterima[label] = perSumber[label].minus(pot);
        totalPotongan = totalPotongan.plus(pot);
      });
    }
    const totalDisetujui = approvedTotal(r.items);
    return {
      id: r.id,
      number: r.number ?? "",
      date: toDateInputValue(r.date),
      project: r.project.name,
      totalDisetujui,
      perSumber,
      perSumberDiterima,
      totalPotongan,
      totalDiterima: totalDisetujui.minus(totalPotongan),
      items: r.items
        .filter((it) => it.keputusan === "DISETUJUI")
        .map((it) => ({
          keterangan: it.keterangan,
          nominal: it.nominal.toString(),
          nominalUsulPm: it.nominalUsulPm ? it.nominalUsulPm.toString() : null,
          nominalFinal: it.nominalFinal ? it.nominalFinal.toString() : null,
          alasanPm: it.alasanPm,
          alasanFinal: it.alasanFinal,
          sumber: it.sumberTransfer ?? "",
          efektif: (it.nominalFinal ?? it.nominalUsulPm ?? it.nominal).toString(),
        })),
    };
  });
}

export function rekapTotals(rows: RekapDataRow[]) {
  return rows.reduce(
    (a, r) => ({
      disetujui: a.disetujui.plus(r.totalDisetujui),
      potongan: a.potongan.plus(r.totalPotongan),
      diterima: a.diterima.plus(r.totalDiterima),
    }),
    { disetujui: new Decimal(0), potongan: new Decimal(0), diterima: new Decimal(0) },
  );
}
