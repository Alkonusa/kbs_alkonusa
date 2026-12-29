import { buildRekapCsv } from "@/core/engine/alur-kas/alur-kas";
import { getAccount } from "@/lib/role";
import { getRekapRows } from "@/lib/rekap";
export const dynamic = "force-dynamic";
export async function GET(req: Request) {
  const account = await getAccount();
  if (!account || !["DIREKSI", "SUPERADMIN"].includes(account.role)) {
    return new Response("Tidak diizinkan.", { status: 403 });
  }
  const { searchParams } = new URL(req.url);
  const rows = await getRekapRows(searchParams.get("from"), searchParams.get("to"));
  const csv = buildRekapCsv(
    rows.map((r) => ({
      number: r.number,
      date: r.date,
      project: r.project,
      totalDisetujui: r.totalDiterima,
      perSumber: r.perSumberDiterima,
      totalPotongan: r.totalPotongan,
      totalDiterima: r.totalDiterima,
    })),
  );
  return new Response(`\ufeff${csv}`, {
    headers: {
      "Content-Type": "text/csv;charset=utf-8",
      "Content-Disposition": 'attachment; filename="rekap-kas-disetujui-direksi.csv"',
    },
  });
}
