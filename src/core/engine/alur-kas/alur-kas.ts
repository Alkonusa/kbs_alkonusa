// Logika murni modul Alur Kas — tanpa impor react/next/@prisma/client.
import Decimal from "decimal.js";
import { z } from "zod";

export const TRANSFER_SOURCES = [
  "Transfer by SMEP",
  "Transfer by Bu Luluk",
  "Transfer by Bu Regina",
  "Transfer by Kantor",
] as const;
export type TransferSourceLabel = (typeof TRANSFER_SOURCES)[number];

/** Kunci DB (enum Prisma) <-> label UI. */
export const SOURCE_BY_LABEL: Record<TransferSourceLabel, string> = {
  "Transfer by SMEP": "SMEP",
  "Transfer by Bu Luluk": "BU_LULUK",
  "Transfer by Bu Regina": "BU_REGINA",
  "Transfer by Kantor": "KANTOR",
};
export const LABEL_BY_SOURCE: Record<string, TransferSourceLabel> = Object.fromEntries(
  Object.entries(SOURCE_BY_LABEL).map(([label, key]) => [key, label]),
) as Record<string, TransferSourceLabel>;

export const STATUS_LABELS: Record<string, string> = {
  DRAFT: "Draft",
  MENUNGGU_PM: "Menunggu Project Manager",
  DISETUJUI_PM: "Disetujui PM — Menunggu Keuangan",
  DITOLAK_PM: "Ditolak Project Manager",
  MENUNGGU_KEUANGAN: "Menunggu Keuangan",
  DITOLAK_KEUANGAN: "Ditolak Keuangan",
  DIAJUKAN_QS: "Di QS — Menunggu Persetujuan",
  DIKEMBALIKAN_QS: "Dikembalikan QS — Revisi Keuangan",
  TIDAK_DISETUJUI_QS: "Tidak Disetujui QS",
  DISETUJUI_QS: "Disetujui QS — Menunggu Direksi",
  DISETUJUI_DIREKSI: "Disetujui Direksi",
  DITOLAK_DIREKSI: "Ditolak Direksi",
};

export type ItemLike = {
  nominal: string | number | Decimal;
  nominalUsulPm?: string | number | Decimal | null;
  nominalFinal?: string | number | Decimal | null;
  keputusan?: "DISETUJUI" | "DITOLAK" | null;
  keputusanPm?: "DISETUJUI" | "DITOLAK" | null;
  sumberTransfer?: string | null; // label UI atau kunci enum
};
export type ItemWithSource = ItemLike & { sumberLabel?: TransferSourceLabel };

const dec = (v: ItemLike["nominal"]) => new Decimal(v ?? 0);

export function effectiveNominal(it: ItemLike): Decimal {
  if (it.nominalFinal != null && String(it.nominalFinal) !== "") return dec(it.nominalFinal as ItemLike["nominal"]);
  if (it.nominalUsulPm != null && String(it.nominalUsulPm) !== "") return dec(it.nominalUsulPm as ItemLike["nominal"]);
  return dec(it.nominal);
}
export function totalOf(items: ItemLike[]): Decimal {
  return items.reduce((a, x) => a.plus(dec(x.nominal)), new Decimal(0));
}
export function approvedItems<T extends ItemLike>(items: T[]): T[] {
  return items.filter((x) => x.keputusan === "DISETUJUI");
}
export function rejectedItems<T extends ItemLike>(items: T[]): T[] {
  return items.filter((x) => x.keputusan === "DITOLAK");
}
export function approvedTotal(items: ItemLike[]): Decimal {
  return approvedItems(items).reduce((a, x) => a.plus(effectiveNominal(x)), new Decimal(0));
}

/** Subtotal per sumber transfer (label UI), hanya baris disetujui. */
export function subtotalsBySource(items: ItemLike[]): Record<TransferSourceLabel, Decimal> {
  const out = Object.fromEntries(TRANSFER_SOURCES.map((s) => [s, new Decimal(0)])) as Record<
    TransferSourceLabel,
    Decimal
  >;
  for (const it of approvedItems(items)) {
    const label =
      (it.sumberTransfer && LABEL_BY_SOURCE[it.sumberTransfer]) ||
      (it.sumberTransfer as TransferSourceLabel);
    if (label in out) out[label] = out[label].plus(effectiveNominal(it));
  }
  return out;
}

/** Hasil simpan pengecekan Keuangan: belum ada yang disetujui -> akhir ditolak; ada disetujui -> panel hasil cek. */
export function financeOutcome(items: ItemLike[]): "DITOLAK_KEUANGAN" | "ADA_DISETUJUI" | "BELUM_ADA_KEPUTUSAN" {
  if (!items.some((x) => x.keputusan)) return "BELUM_ADA_KEPUTUSAN";
  return approvedItems(items).length ? "ADA_DISETUJUI" : "DITOLAK_KEUANGAN";
}

export const newSubmissionSchema = z.object({
  projectId: z.string().min(1, "Proyek wajib dipilih."),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Tanggal pengajuan wajib diisi."),
  items: z
    .array(
      z.object({
        keterangan: z.string().trim().min(1, "Keterangan setiap baris wajib diisi."),
        nominal: z
          .string()
          .refine((v) => {
            const d = new Decimal(v || "0");
            return d.isFinite() && d.gt(0);
          }, "Nominal setiap baris harus lebih dari 0."),
      }),
    )
    .min(1, "Minimal satu baris pengajuan."),
});

export type NewSubmissionInput = z.infer<typeof newSubmissionSchema>;

/** Keputusan Keuangan per baris hasil form: disetujui wajib sumber; ditolak sumber dikosongkan. */
export const financeReviewSchema = z
  .object({
    rows: z.array(
      z.object({
        itemId: z.string().min(1),
        keputusan: z.enum(["DISETUJUI", "DITOLAK", "BELUM"]),
        sumber: z.string(),
        nominalFinal: z.string().optional(),
        alasanFinal: z.string().optional(),
      }),
    ),
  })
  .superRefine((v, ctx) => {
    for (const r of v.rows) {
      if (r.keputusan === "DISETUJUI" && !TRANSFER_SOURCES.includes(r.sumber as TransferSourceLabel)) {
        ctx.addIssue({ code: "custom", message: "Pilih Keterangan Transfer dulu sebelum menyetujui baris ini." });
      }
    }
    if (!v.rows.some((r) => r.keputusan !== "BELUM")) {
      ctx.addIssue({ code: "custom", message: "Belum ada keputusan. Setujui atau Tolak minimal satu baris." });
    }
  });


/** Hasil pemeriksaan PM: semua ditolak -> DITOLAK_PM; ada disetujui -> ADA_DISETUJUI. */
export function pmOutcome(items: ItemLike[]): "DITOLAK_PM" | "ADA_DISETUJUI" | "BELUM_ADA_KEPUTUSAN" {
  if (!items.some((x) => x.keputusanPm)) return "BELUM_ADA_KEPUTUSAN";
  return items.some((x) => x.keputusanPm === "DISETUJUI") ? "ADA_DISETUJUI" : "DITOLAK_PM";
}
export const pmReviewSchema = z.object({
  rows: z.array(
    z.object({
      itemId: z.string().min(1),
      keputusanPm: z.enum(["DISETUJUI", "DITOLAK", "BELUM"]),
      nominalUsulPm: z.string().optional(),
      alasanPm: z.string().optional(),
    }),
  ),
});
export type PotonganKey = "SMEP" | "BU_LULUK" | "BU_REGINA" | "KANTOR";
export const POTONGAN_KEYS: PotonganKey[] = ["SMEP", "BU_LULUK", "BU_REGINA", "KANTOR"];
export type MoneyInput = string | number | Decimal | null | undefined;
const m = (v: MoneyInput) => new Decimal(v ?? 0);
/** Hitung potongan sisa saldo per sumber. totalPotongan=min(totalSisa,totalDisetujui); pot[s]<=approvedSub[s]. */
export function hitungPotongan(approvedSub: Record<string, MoneyInput>, sisa: Record<string, MoneyInput>) {
  const sub: Record<string, Decimal> = {}; const sis: Record<string, Decimal> = {}; const pot: Record<string, Decimal> = {};
  let totalDisetujui = new Decimal(0); let totalSisa = new Decimal(0);
  for (const k of POTONGAN_KEYS) { sub[k]=m(approvedSub[k]); sis[k]=m(sisa[k]).lt(0)?new Decimal(0):m(sisa[k]); totalDisetujui=totalDisetujui.plus(sub[k]); totalSisa=totalSisa.plus(sis[k]); }
  const totalPotongan = Decimal.min(totalSisa, totalDisetujui);
  for (const k of POTONGAN_KEYS) pot[k]=Decimal.min(sis[k], sub[k]);
  let kurang = totalPotongan.minus(POTONGAN_KEYS.reduce((a,k)=>a.plus(pot[k]),new Decimal(0)));
  for (const k of POTONGAN_KEYS) { if (kurang.lte(0)) break; const kap=sub[k].minus(pot[k]); if(kap.gt(0)){ const t=Decimal.min(kurang,kap); pot[k]=pot[k].plus(t); kurang=kurang.minus(t);} }
  const diterima: Record<string, Decimal> = {};
  for (const k of POTONGAN_KEYS) diterima[k]=sub[k].minus(pot[k]);
  return { pot, diterima, totalDisetujui, totalSisa, totalPotongan, totalDiterima: totalDisetujui.minus(totalPotongan) };
}
export function subtotalKeyMap(items: ItemLike[]): Record<string, Decimal> {
  const subs = subtotalsBySource(items) as unknown as Record<string, Decimal>;
  return { SMEP: subs["Transfer by SMEP"], BU_LULUK: subs["Transfer by Bu Luluk"], BU_REGINA: subs["Transfer by Bu Regina"], KANTOR: subs["Transfer by Kantor"] };
}
export type RekapRow = {
  number: string;
  date: string; // yyyy-mm-dd
  project: string;
  totalDisetujui: Decimal;
  perSumber: Record<TransferSourceLabel, Decimal>;
  totalPotongan?: Decimal;
  totalDiterima?: Decimal;
  perSumberDiterima?: Record<TransferSourceLabel, Decimal>;
};

/** Format CSV §8: BOM ditambah pemanggil, delimiter ';', semua nilai dikutip, CRLF. */
export function buildRekapCsv(rows: RekapRow[]): string {
  const header = [
    "Nomor Pengajuan",
    "Tanggal Pengajuan",
    "Proyek",
    "Total Disetujui",
    ...TRANSFER_SOURCES,
    "Total Potongan",
    "Total Diterima",
  ];
  const q = (v: unknown) => `"${String(v ?? "").replace(/"/g, '""')}"`;
  const lines = [
    header.map(q).join(";"),
    ...rows.map((r) =>
      [
        r.number,
        r.date,
        r.project,
        r.totalDisetujui.toFixed(2),
        ...TRANSFER_SOURCES.map((s) => r.perSumber[s].toFixed(2)),
        (r.totalPotongan ?? new Decimal(0)).toFixed(2),
        (r.totalDiterima ?? r.totalDisetujui).toFixed(2),
      ]
        .map(q)
        .join(";"),
    ),
  ];
  return lines.join("\r\n");
}

export function formatRupiah(v: string | number | Decimal): string {
  return "Rp" + new Intl.NumberFormat("id-ID").format(Number(dec(v).toFixed(0)));
}

export function formatNomor(seq: number): string {
  return `AKP-${String(seq).padStart(6, "0")}`;
}
