import Link from "next/link";
import { redirect } from "next/navigation";
import { approvedTotal, formatRupiah } from "@/core/engine/alur-kas/alur-kas";
import { prisma } from "@/lib/db";
import { formatTanggal } from "@/lib/format";
import { getAccount, visibleProjectIds } from "@/lib/role";
import { Messages } from "../components";

export const dynamic = "force-dynamic";

export default async function QsPage({
  searchParams,
}: {
  searchParams: Promise<{ msg?: string; error?: string }>;
}) {
  const { msg, error } = await searchParams;
  const account = await getAccount();
  if (!account) redirect("/login");
  if (account.role !== "QS" && account.role !== "SUPERADMIN") redirect("/daftar");
  const visible = await visibleProjectIds(account);
  const rows = await prisma.cashFlowSubmission.findMany({
    where: { status: "DIAJUKAN_QS", ...(visible ? { projectId: { in: visible } } : {}) },
    include: { project: true, items: true },
    orderBy: { createdAt: "desc" },
  });

  return (
    <section>
      <Messages msg={msg} error={error} />
      <div className="card">
        <h2>Pemeriksaan QS</h2>
        <p className="muted">Antrean pengajuan dari Keuangan, urut terbaru → terlama. Detail bersifat read-only; koreksi rinci disampaikan ke admin via WA di luar sistem.</p>
        {account.role !== "QS" ? <p className="muted">Mode lihat Superadmin — keputusan hanya dapat diberikan oleh QS yang login.</p> : null}
        {rows.length === 0 ? (
          <p className="muted">Tidak ada pengajuan di antrean QS.</p>
        ) : (
          <table>
            <thead><tr><th>Nomor</th><th>Tanggal Pengajuan</th><th>Proyek</th><th className="num">Total Disetujui</th><th>Aksi</th></tr></thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.id}>
                  <td><Link href={`/qs/${r.id}`}>{r.number}</Link></td>
                  <td>{formatTanggal(r.date)}</td>
                  <td>{r.project.name}</td>
                  <td className="num">{formatRupiah(approvedTotal(r.items))}</td>
                  <td><Link href={`/qs/${r.id}`}>Periksa</Link></td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </section>
  );
}
