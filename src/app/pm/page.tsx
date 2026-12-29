import Link from "next/link";
import { redirect } from "next/navigation";
import { approvedTotal, formatRupiah, STATUS_LABELS, totalOf } from "@/core/engine/alur-kas/alur-kas";
import { prisma } from "@/lib/db";
import { formatTanggal } from "@/lib/format";
import { getAccount } from "@/lib/role";
import { Messages } from "../components";
export const dynamic = "force-dynamic";
export default async function PmPage({ searchParams }: { searchParams: Promise<{ msg?: string; error?: string }> }) {
  const { msg, error } = await searchParams;
  const account = await getAccount();
  if (!account) redirect("/login");
  if (account.role !== "PROJECT_MANAGER" && account.role !== "SUPERADMIN") redirect("/daftar");
  const rows = await prisma.cashFlowSubmission.findMany({
    where: { status: { in: ["MENUNGGU_PM", "DISETUJUI_PM"] } },
    include: { project: true, items: true },
    orderBy: { createdAt: "desc" },
  });
  return (
    <section>
      <Messages msg={msg} error={error} />
      <div className="card">
        <h2>Pemeriksaan Project Manager</h2>
        <p className="muted">Antrean pengajuan dari Admin Proyek. PM memeriksa per baris dan hanya boleh mengusulkan nominal <strong>lebih kecil</strong> dari nominal awal, dengan alasan. Kuasa penetapan akhir tetap di Keuangan.</p>
        {account.role !== "PROJECT_MANAGER" ? <p className="muted">Mode lihat Superadmin — keputusan hanya dapat diberikan oleh Project Manager yang login.</p> : null}
        {rows.length === 0 ? (
          <p className="muted">Tidak ada pengajuan di antrean PM.</p>
        ) : (
          <table>
            <thead><tr><th>Nomor</th><th>Tanggal Pengajuan</th><th>Proyek</th><th className="num">Total Awal</th><th className="num">Status</th><th>Aksi</th></tr></thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.id}>
                  <td><Link href={`/pm/${r.id}`}>{r.number}</Link></td>
                  <td>{formatTanggal(r.date)}</td>
                  <td>{r.project.name}</td>
                  <td className="num">{formatRupiah(totalOf(r.items))}</td>
                  <td>{STATUS_LABELS[r.status]}</td>
                  <td><Link href={`/pm/${r.id}`}>Periksa</Link></td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </section>
  );
}
