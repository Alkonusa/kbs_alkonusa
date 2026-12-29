import ExcelJS from "exceljs";
import Decimal from "decimal.js";
import { prisma } from "@/lib/db";
import { getAccount, visibleProjectIds } from "@/lib/role";
import { COMPANIES } from "@/core/engine/realisasi/realisasi";
import { loadPeriodeDetail } from "@/lib/realisasi";
export const dynamic = "force-dynamic";
const IDR = '#,##0';

export async function GET(req: Request) {
  const account = await getAccount();
  if (!account) return new Response("Tidak diizinkan.", { status: 403 });
  const { searchParams } = new URL(req.url);
  const company = searchParams.get("company");
  const from = searchParams.get("from"); const to = searchParams.get("to");
  const visible = await visibleProjectIds(account);
  const companies = await prisma.cashFlowCompany.findMany({ where: company ? { name: company } : {} , orderBy: { name: "asc" } });
  const wb = new ExcelJS.Workbook(); wb.creator = "KBS — Laporan Keuangan (BKK)";
  const names = companies.length ? companies.map((c) => c.name) : [...COMPANIES];
  for (const cname of names) {
    const ws = wb.addWorksheet(cname.slice(0, 31));
    ws.mergeCells("A1:F1"); ws.getCell("A1").value = "BKK — LAPORAN KEUANGAN"; ws.getCell("A1").font = { size: 14, bold: true };
    ws.mergeCells("A2:F2"); ws.getCell("A2").value = `Perusahaan: ${cname}  •  Periode: ${from ?? "—"} s.d. ${to ?? "—"}`;
    ws.columns = [{ width: 26 }, { width: 14 }, { width: 44 }, { width: 18 }, { width: 18 }, { width: 20 }];
    const head = ["PRY", "Tgl", "Uraian", "Debet", "Kredit", "Saldo"];
    const hr = ws.addRow(head);
    hr.eachCell((c) => { c.font = { bold: true, color: { argb: "FFFFFF" } }; c.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "334155" } }; c.alignment = { horizontal: "center", wrapText: true }; });
    const projects = await prisma.cashFlowProject.findMany({ where: { company: { name: cname }, ...(visible ? { id: { in: visible } } : {}) }, include: { realisasiPeriodes: { where: { ...(from ? { endDate: { gte: new Date(from) } } : {}), ...(to ? { startDate: { lte: new Date(to) } } : {}) }, orderBy: { startDate: "asc" } } }, orderBy: { name: "asc" } });
    for (const pr of projects) {
      const title = ws.addRow([pr.name, "", "", null, null, null]);
      title.eachCell((c) => { c.font = { bold: true }; c.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "E2E8F0" } }; });
      for (const per of pr.realisasiPeriodes) {
        const detail = await loadPeriodeDetail(per.id);
        if (!detail) continue;
        for (const r of detail.kartu) {
          const row = ws.addRow([pr.name, r.tanggal || "", r.keterangan, Number(r.debet.toFixed(2)), Number(r.kredit.toFixed(2)), Number(r.saldo.toFixed(2))]);
          [4, 5, 6].forEach((col) => { ws.getCell(row.number, col).numFmt = IDR; });
        }
      }
    }
    ws.views = [{ state: "frozen", ySplit: 3 }];
    ws.autoFilter = { from: "A3", to: "F3" };
  }
  const buf = await wb.xlsx.writeBuffer();
  return new Response(Buffer.from(buf), { headers: { "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", "Content-Disposition": 'attachment; filename="bkk-laporan-keuangan.xlsx"' } });
}
