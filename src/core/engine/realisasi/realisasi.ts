import Decimal from "decimal.js";
import { z } from "zod";

export const REALISASI_SENDERS = ["SMEP", "BU_LULUK", "BU_REGINA"] as const;
export type RealisasiSenderKey = (typeof REALISASI_SENDERS)[number];
export const SENDER_LABELS: Record<RealisasiSenderKey, string> = {
  SMEP: "SMEP",
  BU_LULUK: "Bu Luluk",
  BU_REGINA: "Bu Regina (= Kantor)",
};
/** 4 kunci lama -> 3 pengirim (KANTOR digabung ke BU_REGINA). */
export const LEGACY_SOURCE_TO_SENDER: Record<string, RealisasiSenderKey> = {
  SMEP: "SMEP", BU_LULUK: "BU_LULUK", BU_REGINA: "BU_REGINA", KANTOR: "BU_REGINA",
};
export const COMPANIES = ["Interkon", "Servo", "Inti", "PSA Dasa"] as const;

export type MoneyInput = string | number | Decimal | null | undefined;
const m = (v: MoneyInput) => new Decimal(v ?? 0);

export type SisaInput = { saldoAwal: MoneyInput; transfer: MoneyInput[]; realisasiDisetujui: MoneyInput[] };
export function hitungSisaSaldo(v: SisaInput) {
  const saldoAwal = m(v.saldoAwal);
  const totalTransfer = v.transfer.reduce<Decimal>((a, x) => a.plus(m(x)), new Decimal(0));
  const totalRealisasi = v.realisasiDisetujui.reduce<Decimal>((a, x) => a.plus(m(x)), new Decimal(0));
  const sisaSaldo = saldoAwal.plus(totalTransfer).minus(totalRealisasi);
  return { saldoAwal, totalTransfer, totalRealisasi, sisaSaldo };
}

/** Sisa tersedia per pengirim setelah dikurangi ledger TERPAKAI. */
export function hitungSisaTersedia(
  sisaPerSender: Record<string, MoneyInput>,
  terpakai: { sender: string; amount: MoneyInput; status: string }[],
) {
  const out: Record<RealisasiSenderKey, Decimal> = { SMEP: new Decimal(0), BU_LULUK: new Decimal(0), BU_REGINA: new Decimal(0) };
  for (const k of REALISASI_SENDERS) out[k] = m(sisaPerSender[k]);
  for (const r of terpakai) {
    const key = LEGACY_SOURCE_TO_SENDER[r.sender] ?? (r.sender as RealisasiSenderKey);
    if (key in out && r.status === "TERPAKAI") out[key as RealisasiSenderKey] = out[key as RealisasiSenderKey].minus(m(r.amount));
  }
  for (const k of REALISASI_SENDERS) if (out[k].lt(0)) out[k] = new Decimal(0);
  return out;
}

export type KartuRow = {
  tanggal: string; // yyyy-mm-dd atau ""
  keterangan: string;
  debet: Decimal;
  kredit: Decimal;
  saldo: Decimal;
  sortKey: string;
};

/** Kartu KBS: saldo awal (debet manual), transfer ditransfer (debet), realisasi disetujui (kredit). */
export function buildKartuKbs(input: {
  saldoAwal: MoneyInput;
  transfers: { tanggal: string; sender: string; nominalSetelah: MoneyInput; statusDitransfer: boolean }[];
  entries: { tanggal: string; accountCode: string; uraian: string; nominalDisetujui: MoneyInput; statusKoreksi: string }[];
}): KartuRow[] {
  const Z = new Decimal(0);
  const rows: { tanggal: string; keterangan: string; debet: Decimal; kredit: Decimal; sortKey: string }[] = [];
  rows.push({ tanggal: "", keterangan: "Saldo Awal", debet: m(input.saldoAwal), kredit: Z, sortKey: "0000" });
  for (const t of input.transfers.filter((x) => x.statusDitransfer)) {
    const label = SENDER_LABELS[LEGACY_SOURCE_TO_SENDER[t.sender] ?? (t.sender as RealisasiSenderKey)] ?? t.sender;
    rows.push({ tanggal: t.tanggal, keterangan: `Ditransfer — ${label}`, debet: m(t.nominalSetelah), kredit: Z, sortKey: `1${t.tanggal}` });
  }
  for (const e of input.entries.filter((x) => x.statusKoreksi === "DISETUJUI")) {
    rows.push({ tanggal: e.tanggal, keterangan: `${e.accountCode} — ${e.uraian}`, debet: Z, kredit: m(e.nominalDisetujui), sortKey: `2${e.tanggal}` });
  }
  rows.sort((a, b) => a.sortKey.localeCompare(b.sortKey));
  let saldo = Z;
  return rows.map((r) => { saldo = saldo.plus(r.debet).minus(r.kredit); return { ...r, saldo }; });
}

const moneyStr = (label: string) => z.string().refine((v) => { const d = new Decimal(v || "0"); return d.isFinite() && d.gte(0); }, `${label} tidak valid.`);

export const realisasiPeriodeSchema = z.object({
  projectId: z.string().min(1, "Proyek wajib dipilih."),
  name: z.string().trim().max(120).optional(),
  startDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Tanggal mulai wajib diisi."),
  endDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Tanggal selesai wajib diisi."),
  saldoAwal: moneyStr("Saldo awal"),
}).superRefine((v, ctx) => { if (v.endDate < v.startDate) ctx.addIssue({ code: "custom", message: "Tanggal selesai harus setelah tanggal mulai." }); });

export const realisasiEntrySchema = z.object({
  periodeId: z.string().min(1),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional().or(z.literal("")),
  accountCode: z.string().trim().min(1, "Kode akun wajib diisi.").max(60),
  uraian: z.string().trim().min(1, "Uraian wajib diisi.").max(500),
  nominal: z.string().refine((v) => { const d = new Decimal(v || "0"); return d.isFinite() && d.gt(0); }, "Nominal harus lebih dari 0."),
});

export const koreksiEntrySchema = z.object({
  entryId: z.string().min(1),
  statusKoreksi: z.enum(["BELUM", "DISETUJUI", "DITOLAK"]),
  nominalDisetujui: z.string().optional(),
  catatanKoreksi: z.string().trim().max(500).optional(),
}).superRefine((v, ctx) => {
  if (v.statusKoreksi === "DITOLAK" && !v.catatanKoreksi) ctx.addIssue({ code: "custom", message: "Catatan wajib diisi bila baris ditolak." });
  if (v.nominalDisetujui !== undefined && v.nominalDisetujui !== "") {
    const d = new Decimal(v.nominalDisetujui);
    if (!d.isFinite() || d.lt(0)) ctx.addIssue({ code: "custom", message: "Nominal disetujui tidak valid." });
  }
});

export const transferSchema = z.object({
  transferId: z.string().min(1),
  tanggal: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional().or(z.literal("")),
  nominalSetelah: z.string().refine((v) => { const d = new Decimal(v || "0"); return d.isFinite() && d.gte(0); }, "Nominal setelah potongan tidak valid."),
  statusDitransfer: z.literal("true").or(z.literal("false")),
}).superRefine((v, ctx) => { if (v.statusDitransfer === "true" && !v.tanggal) ctx.addIssue({ code: "custom", message: "Tanggal wajib diisi bila ditandai Ditransfer." }); });
