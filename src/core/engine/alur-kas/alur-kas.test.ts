import { describe, expect, it } from "vitest";
import {
  approvedTotal,
  buildRekapCsv,
  financeOutcome,
  formatNomor,
  subtotalsBySource,
  totalOf,
  effectiveNominal,
  pmOutcome,
  hitungPotongan,
} from "./alur-kas";

const items = [
  { keterangan: "Sewa genset", nominal: "7500000", keputusan: "DISETUJUI" as const, sumberTransfer: "SMEP" },
  { keterangan: "Bahan bakar", nominal: "2500000", keputusan: "DISETUJUI" as const, sumberTransfer: "Transfer by SMEP" },
  { keterangan: "Konsumsi", nominal: "1750000", keputusan: "DISETUJUI" as const, sumberTransfer: "BU_LULUK" },
  { keterangan: "Di luar ketentuan", nominal: "900000", keputusan: "DITOLAK" as const, sumberTransfer: null },
  { keterangan: "Belum dicek", nominal: "600000", keputusan: null, sumberTransfer: null },
];

describe("turunan yang dihitung (§5.4)", () => {
  it("total, total disetujui, dan subtotal per sumber memakai Decimal", () => {
    expect(totalOf(items).toFixed(2)).toBe("13250000.00");
    expect(approvedTotal(items).toFixed(2)).toBe("11750000.00");
    const sub = subtotalsBySource(items);
    expect(sub["Transfer by SMEP"].toFixed(2)).toBe("10000000.00");
    expect(sub["Transfer by Bu Luluk"].toFixed(2)).toBe("1750000.00");
    expect(sub["Transfer by Bu Regina"].toFixed(2)).toBe("0.00");
    expect(sub["Transfer by Kantor"].toFixed(2)).toBe("0.00");
  });
});

describe("financeOutcome (§6.3)", () => {
  it("semua ditolak -> DITOLAK_KEUANGAN, ada disetujui -> ADA_DISETUJUI, tanpa keputusan -> BELUM", () => {
    expect(financeOutcome([{ nominal: "1", keputusan: "DITOLAK" }])).toBe("DITOLAK_KEUANGAN");
    expect(financeOutcome(items)).toBe("ADA_DISETUJUI");
    expect(financeOutcome([{ nominal: "1", keputusan: null }])).toBe("BELUM_ADA_KEPUTUSAN");
  });
});

describe("CSV rekap (§8) dan penomoran", () => {
  it("delimiter ';', semua dikutip, CRLF, kolom sesuai urutan sumber", () => {
    const csv = buildRekapCsv([
      {
        number: "AKP-000004",
        date: "2026-12-29",
        project: "Gedung A — Jakarta",
        totalDisetujui: approvedTotal(items),
        perSumber: subtotalsBySource(items),
      },
    ]);
    const lines = csv.split("\r\n");
    expect(lines).toHaveLength(2);
    expect(lines[0]).toBe(
      '"Nomor Pengajuan";"Tanggal Pengajuan";"Proyek";"Total Disetujui";"Transfer by SMEP";"Transfer by Bu Luluk";"Transfer by Bu Regina";"Transfer by Kantor";"Total Potongan";"Total Diterima"',
    );
    expect(lines[1]).toContain('"AKP-000004";"2026-12-29";"Gedung A — Jakarta";"11750000.00";"10000000.00";"1750000.00";"0.00";"0.00";"0.00";"11750000.00"');
    expect(formatNomor(6)).toBe("AKP-000006");
  });
});

describe("PM, nominal efektif, dan potongan sisa saldo", () => {
  it("effectiveNominal: final Keuangan > usul PM > nominal awal", () => {
    expect(effectiveNominal({ nominal: "100", nominalUsulPm: "80" }).toFixed(2)).toBe("80.00");
    expect(effectiveNominal({ nominal: "100", nominalUsulPm: "80", nominalFinal: "90" }).toFixed(2)).toBe("90.00");
    expect(effectiveNominal({ nominal: "100" }).toFixed(2)).toBe("100.00");
    expect(pmOutcome([{ nominal: "1", keputusanPm: "DITOLAK" }])).toBe("DITOLAK_PM");
    expect(pmOutcome(items.map((i) => ({ ...i, keputusanPm: "DISETUJUI" as const })))).toBe("ADA_DISETUJUI");
  });
  it("uji wajib: 16500000 - 7280695 = 9219305", () => {
    const hit = hitungPotongan(
      { SMEP: "16500000", BU_LULUK: "0", BU_REGINA: "0", KANTOR: "0" },
      { SMEP: "7280695", BU_LULUK: "0", BU_REGINA: "0", KANTOR: "0" },
    );
    expect(hit.totalPotongan.toFixed(2)).toBe("7280695.00");
    expect(hit.totalDiterima.toFixed(2)).toBe("9219305.00");
  });
  it("sisa melebihi disetujui -> potongan = total disetujui, diterima 0", () => {
    const hit = hitungPotongan({ SMEP: "100", BU_LULUK: "0", BU_REGINA: "0", KANTOR: "0" }, { SMEP: "250" });
    expect(hit.totalPotongan.toFixed(2)).toBe("100.00");
    expect(hit.totalDiterima.toFixed(2)).toBe("0.00");
  });
  it("redistribusi ke sumber lain, tiap potongan <= subtotal sumbernya", () => {
    const hit = hitungPotongan(
      { SMEP: "100", BU_LULUK: "100", BU_REGINA: "0", KANTOR: "0" },
      { SMEP: "150", BU_LULUK: "30" },
    );
    expect(hit.totalPotongan.toFixed(2)).toBe("180.00");
    expect(hit.pot.SMEP.toFixed(2)).toBe("100.00");
    expect(hit.pot.BU_LULUK.toFixed(2)).toBe("80.00");
    expect(hit.pot.BU_REGINA.toFixed(2)).toBe("0.00");
  });
});
