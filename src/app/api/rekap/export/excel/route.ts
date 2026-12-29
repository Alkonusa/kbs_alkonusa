import ExcelJS from "exceljs";
import Decimal from "decimal.js";
import { TRANSFER_SOURCES } from "@/core/engine/alur-kas/alur-kas";
import { getAccount } from "@/lib/role";
import { getRekapRows, rekapTotals } from "@/lib/rekap";
export const dynamic = "force-dynamic";
const IDR = '#,##0';
export async function GET(req: Request) {
  const account = await getAccount();
  if (!account || !["DIREKSI", "SUPERADMIN"].includes(account.role)) return new Response("Tidak diizinkan.", { status: 403 });
  const { searchParams } = new URL(req.url);
  const from = searchParams.get("from"); const to = searchParams.get("to");
  const rows = await getRekapRows(from, to);
  const totals = rekapTotals(rows);
  const wb = new ExcelJS.Workbook();
  wb.creator = "KBS — Kas Proyek Mingguan";
  // Sheet 1: Rekap
  const ws = wb.addWorksheet("Rekap");
  ws.mergeCells("A1:I1"); ws.getCell("A1").value = "REKAP KAS PROYEK MINGGUAN (KBS)";
  ws.getCell("A1").font = { size: 14, bold: true };
  ws.mergeCells("A2:I2"); ws.getCell("A2").value = `Periode: ${from ?? "—"} s.d. ${to ?? "—"}  •  Disetujui Direksi (setelah potongan sisa saldo KBS)`;
  ws.columns = [{ width: 16 }, { width: 14 }, { width: 24 }, { width: 18 }, { width: 16 }, { width: 16 }, { width: 16 }, { width: 16 }, { width: 18 }];
  const head = ["Nomor Pengajuan", "Tanggal", "Proyek", "Total Diterima", ...TRANSFER_SOURCES, "Potongan"];
  const hr = ws.addRow(head);
  hr.eachCell((c) => { c.font = { bold: true, color: { argb: "FFFFFF" } }; c.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "334155" } }; c.alignment = { horizontal: "center", wrapText: true }; });
  for (const r of rows) {
    const row = ws.addRow([r.number, r.date, r.project, Number(r.totalDiterima.toFixed(2)), ...TRANSFER_SOURCES.map((s) => Number(r.perSumberDiterima[s].toFixed(2))), Number(r.totalPotongan.toFixed(2))]);
    [4, 5, 6, 7, 8, 9].forEach((col) => { ws.getCell(row.number, col).numFmt = IDR; });
  }
  const tr = ws.addRow(["TOTAL KESELURUHAN", "", "", Number(totals.diterima.toFixed(2)), ...TRANSFER_SOURCES.map((s) => Number(rows.reduce((a, r) => a.plus(r.perSumberDiterima[s]), new Decimal(0)).toFixed(2))), Number(totals.potongan.toFixed(2))]);
  tr.eachCell((c) => { c.font = { bold: true }; c.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "E2E8F0" } }; });
  [4, 5, 6, 7, 8, 9].forEach((col) => { ws.getCell(tr.number, col).numFmt = IDR; });
  ws.views = [{ state: "frozen", ySplit: 3 }];
  ws.autoFilter = { from: "A3", to: "I3" };
  // Sheet 2: Detail Baris
  const wd = wb.addWorksheet("Detail Baris");
  wd.mergeCells("A1:H1"); wd.getCell("A1").value = "DETAIL BARIS DISETUJUI"; wd.getCell("A1").font = { size: 14, bold: true };
  wd.columns = [{ width: 16 }, { width: 34 }, { width: 16 }, { width: 16 }, { width: 16 }, { width: 28 }, { width: 20 }, { width: 20 }];
  const hd = wd.addRow(["Nomor", "Keterangan", "Nominal Awal", "Usulan PM", "Nominal Final/ Efektif", "Alasan Perubahan", "Sumber Transfer", "Proyek"]);
  hd.eachCell((c) => { c.font = { bold: true, color: { argb: "FFFFFF" } }; c.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "334155" } }; });
  for (const r of rows) for (const it of r.items) {
    const row = wd.addRow([r.number, it.keterangan, Number(new Decimal(it.nominal).toFixed(2)), it.nominalUsulPm ? Number(new Decimal(it.nominalUsulPm).toFixed(2)) : null, Number(new Decimal(it.efektif).toFixed(2)), it.alasanFinal || it.alasanPm || "", it.sumber, r.project]);
    [3, 4, 5].forEach((col) => { wd.getCell(row.number, col).numFmt = IDR; });
  }
  wd.views = [{ state: "frozen", ySplit: 2 }];
  // Sheet 3: Ringkasan
  const wr = wb.addWorksheet("Ringkasan");
  wr.addRow(["RINGKASAN"]).font = { size: 14, bold: true };
  wr.addRow(["Total disetujui (sebelum potongan)", Number(totals.disetujui.toFixed(2))]).eachCell((c, col) => { if (col === 2) c.numFmt = IDR; });
  wr.addRow(["Total potongan sisa saldo KBS", Number(totals.potongan.toFixed(2))]).eachCell((c, col) => { if (col === 2) c.numFmt = IDR; });
  wr.addRow(["Total diterima", Number(totals.diterima.toFixed(2))]).eachCell((c, col) => { if (col === 2) { c.numFmt = IDR; c.font = { bold: true }; } });
  wr.addRow([]);
  wr.addRow(["Per Proyek", "Total Diterima"]).eachCell((c) => { c.font = { bold: true }; });
  const byProject = new Map<string, Decimal>();
  for (const r of rows) byProject.set(r.project, (byProject.get(r.project) ?? new Decimal(0)).plus(r.totalDiterima));
  for (const [p, v] of byProject) wr.addRow([p, Number(v.toFixed(2))]).eachCell((c, col) => { if (col === 2) c.numFmt = IDR; });
  wr.columns = [{ width: 36 }, { width: 20 }];
  const buf = await wb.xlsx.writeBuffer();
  return new Response(Buffer.from(buf), {
    headers: { "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", "Content-Disposition": 'attachment; filename="rekap-kas-kbs.xlsx"' },
  });
}
