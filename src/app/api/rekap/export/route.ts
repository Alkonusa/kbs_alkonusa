import { buildRekapCsv, approvedTotal, subtotalsBySource } from "@/core/engine/alur-kas/alur-kas";
import { prisma } from "@/lib/db";
import { toDateInputValue } from "@/lib/format";
import { getAccount } from "@/lib/role";

export const dynamic = "force-dynamic";

/** Export CSV §8: satu file rekap-kas-disetujui-direksi.csv, mengikuti filter tanggal. */
export async function GET(req: Request) {
  const account = await getAccount();
  if (!account || !["DIREKSI", "SUPERADMIN"].includes(account.role)) {
    return new Response("Tidak diizinkan.", { status: 403 });
  }
  const { searchParams } = new URL(req.url);
  const from = searchParams.get("from");
  const to = searchParams.get("to");

  const rows = await prisma.cashFlowSubmission.findMany({
    where: {
      status: "DISETUJUI_DIREKSI",
      ...(from ? { date: { gte: new Date(`${from}T00:00:00.000Z`) } } : {}),
      ...(to ? { date: { lte: new Date(`${to}T00:00:00.000Z`) } } : {}),
    },
    include: { project: true, items: true },
    orderBy: { createdAt: "desc" },
  });

  const csv = buildRekapCsv(
    rows.map((r) => ({
      number: r.number ?? "",
      date: toDateInputValue(r.date),
      project: r.project.name,
      totalDisetujui: approvedTotal(r.items),
      perSumber: subtotalsBySource(r.items),
    })),
  );

  return new Response(`\ufeff${csv}`, {
    headers: {
      "Content-Type": "text/csv;charset=utf-8",
      "Content-Disposition": 'attachment; filename="rekap-kas-disetujui-direksi.csv"',
    },
  });
}
