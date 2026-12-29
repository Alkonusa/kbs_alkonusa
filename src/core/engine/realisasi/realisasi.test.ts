import { describe, expect, it } from "vitest";
import Decimal from "decimal.js";
import { hitungPotongan } from "../alur-kas/alur-kas";
import { buildKartuKbs, hitungSisaSaldo, hitungSisaTersedia, LEGACY_SOURCE_TO_SENDER } from "./realisasi";

describe("Realisasi", () => {
  it("uji wajib: 3568395 + 15000000 - 11287700 = 7280695", () => {
    const r = hitungSisaSaldo({ saldoAwal: "3568395", transfer: ["15000000"], realisasiDisetujui: ["11287700"] });
    expect(r.sisaSaldo.toFixed(2)).toBe("7280695.00");
  });
  it("uji wajib: 16500000 - 7280695 = 9219305 (potongan dari sisa realisasi)", () => {
    const sisa = hitungSisaSaldo({ saldoAwal: "3568395", transfer: ["15000000"], realisasiDisetujui: ["11287700"] }).sisaSaldo;
    const hit = hitungPotongan({ SMEP: "16500000", BU_LULUK: "0", BU_REGINA: "0", KANTOR: "0" }, { SMEP: sisa.toFixed(2), BU_LULUK: "0", BU_REGINA: "0", KANTOR: "0" });
    expect(hit.totalPotongan.toFixed(2)).toBe("7280695.00");
    expect(hit.totalDiterima.toFixed(2)).toBe("9219305.00");
  });
  it("KANTOR digabung ke BU_REGINA", () => {
    expect(LEGACY_SOURCE_TO_SENDER.KANTOR).toBe("BU_REGINA");
  });
  it("sisa tersedia berkurang oleh ledger TERPAKAI (anti double-spend)", () => {
    const out = hitungSisaTersedia({ SMEP: "7280695", BU_LULUK: "0", BU_REGINA: "0" }, [{ sender: "SMEP", amount: "7280695", status: "TERPAKAI" }]);
    expect(out.SMEP.toFixed(2)).toBe("0.00");
  });
  it("kartu KBS: saldo berjalan berakhir di sisa saldo, filter status", () => {
    const rows = buildKartuKbs({
      saldoAwal: "3568395",
      transfers: [
        { tanggal: "2026-01-05", sender: "SMEP", nominalSetelah: "15000000", statusDitransfer: true },
        { tanggal: "2026-01-06", sender: "BU_LULUK", nominalSetelah: "999", statusDitransfer: false },
      ],
      entries: [
        { tanggal: "2026-01-10", accountCode: "501", uraian: "Material", nominalDisetujui: "11287700", statusKoreksi: "DISETUJUI" },
        { tanggal: "2026-01-11", accountCode: "502", uraian: "Belum", nominalDisetujui: "5", statusKoreksi: "BELUM" },
      ],
    });
    expect(rows.length).toBe(3);
    expect(rows[rows.length - 1].saldo.toFixed(2)).toBe("7280695.00");
    expect(new Decimal(rows[1].debet.toFixed(2)).toFixed(0)).toBe("15000000");
  });
});
