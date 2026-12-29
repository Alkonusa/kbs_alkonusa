import { PDFDocument, StandardFonts, rgb } from "pdf-lib";
import Decimal from "decimal.js";
import { TRANSFER_SOURCES } from "@/core/engine/alur-kas/alur-kas";
import { getAccount } from "@/lib/role";
import { getRekapRows, rekapTotals } from "@/lib/rekap";
export const dynamic = "force-dynamic";
const rp = (v: Decimal) => "Rp" + new Intl.NumberFormat("id-ID").format(Number(v.toFixed(0)));
export async function GET(req: Request) {
  const account = await getAccount();
  if (!account || !["DIREKSI", "SUPERADMIN"].includes(account.role)) return new Response("Tidak diizinkan.", { status: 403 });
  const { searchParams } = new URL(req.url);
  const from = searchParams.get("from"); const to = searchParams.get("to");
  const rows = await getRekapRows(from, to);
  const totals = rekapTotals(rows);
  const doc = await PDFDocument.create();
  const font = await doc.embedFont(StandardFonts.Helvetica);
  const bold = await doc.embedFont(StandardFonts.HelveticaBold);
  const dark = rgb(0.13, 0.16, 0.23);
  const grey = rgb(0.85, 0.87, 0.9);
  function page() {
    const p = doc.addPage([841.89, 595.28]); // A4 landscape
    p.drawText("REKAP KAS PROYEK MINGGUAN (KBS)", { x: 40, y: 555, size: 16, font: bold, color: dark });
    p.drawText(`Periode: ${from ?? "—"} s.d. ${to ?? "—"}  •  Disetujui Direksi (setelah potongan sisa saldo KBS)`, { x: 40, y: 538, size: 9, font, color: dark });
    return p;
  }
  let p = page();
  let y = 510;
  const head = ["Nomor", "Tanggal", "Proyek", "SMEP", "Bu Luluk", "Bu Regina", "Kantor", "Potongan", "Diterima"];
  const widths = [70, 65, 150, 75, 75, 75, 75, 80, 85];
  const xs: number[] = []; let acc = 40; for (const w of widths) { xs.push(acc); acc += w; }
  const drawRow = (cells: string[], isHead = false, isTotal = false) => {
    if (y < 80) { p = page(); y = 510; }
    if (isHead) p.drawRectangle({ x: 40, y: y - 6, width: widths.reduce((a, b) => a + b, 0), height: 18, color: dark });
    cells.forEach((c, i) => {
      p.drawText(c, { x: xs[i] + (i >= 3 ? widths[i] - 6 - c.length * 4.2 : 4), y, size: 8, font: isHead || isTotal ? bold : font, color: isHead ? rgb(1, 1, 1) : dark });
    });
    if (!isHead) p.drawLine({ start: { x: 40, y: y - 6 }, end: { x: acc, y: y - 6 }, thickness: 0.5, color: grey });
    if (isTotal) p.drawRectangle({ x: 40, y: y - 6, width: widths.reduce((a, b) => a + b, 0), height: 18, color: grey, opacity: 0.35 });
    y -= 18;
  };
  drawRow(head, true);
  for (const r of rows) {
    drawRow([r.number, r.date, r.project.slice(0, 28), rp(r.perSumberDiterima["Transfer by SMEP"]), rp(r.perSumberDiterima["Transfer by Bu Luluk"]), rp(r.perSumberDiterima["Transfer by Bu Regina"]), rp(r.perSumberDiterima["Transfer by Kantor"]), rp(r.totalPotongan), rp(r.totalDiterima)]);
  }
  drawRow(["TOTAL", "", "", rp(rows.reduce((a, r) => a.plus(r.perSumberDiterima["Transfer by SMEP"]), new Decimal(0))), rp(rows.reduce((a, r) => a.plus(r.perSumberDiterima["Transfer by Bu Luluk"]), new Decimal(0))), rp(rows.reduce((a, r) => a.plus(r.perSumberDiterima["Transfer by Bu Regina"]), new Decimal(0))), rp(rows.reduce((a, r) => a.plus(r.perSumberDiterima["Transfer by Kantor"]), new Decimal(0))), rp(totals.potongan), rp(totals.diterima)], false, true);
  y -= 24;
  if (y < 140) { p = page(); y = 510; }
  p.drawText(`Total disetujui sebelum potongan: ${rp(totals.disetujui)}    Total potongan: ${rp(totals.potongan)}    Total diterima: ${rp(totals.diterima)}`, { x: 40, y, size: 9, font: bold, color: dark });
  y -= 30;
  const sigs = ["Disiapkan Keuangan", "Diperiksa QS", "Disetujui Direksi"];
  sigs.forEach((s, i) => {
    const x = 40 + i * 260;
    p.drawText(s, { x, y, size: 9, font, color: dark });
    p.drawLine({ start: { x, y: y - 45 }, end: { x: x + 180, y: y - 45 }, thickness: 0.7, color: dark });
    p.drawText("( .............................. )", { x, y: y - 58, size: 9, font, color: dark });
  });
  const bytes = await doc.save();
  return new Response(Buffer.from(bytes), {
    headers: { "Content-Type": "application/pdf", "Content-Disposition": 'attachment; filename="rekap-kas-kbs.pdf"' },
  });
}
