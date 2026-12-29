import { CashFlowStatus } from "@prisma/client";
import { redirect } from "next/navigation";
import Link from "next/link";
import { approvedTotal, formatRupiah, totalOf, STATUS_LABELS } from "@/core/engine/alur-kas/alur-kas";
import { prisma } from "@/lib/db";
import { formatTanggal } from "@/lib/format";
import { getAccount, getRole, visibleProjectIds } from "@/lib/role";
import { approveDireksi } from "../actions";
import { Messages, StatusBadge } from "../components";

export const dynamic = "force-dynamic";

const STATUSES = Object.keys(STATUS_LABELS) as CashFlowStatus[];

export default async function DaftarPage({
  searchParams,
}: {
  searchParams: Promise<{ status?: string; projectId?: string; msg?: string; error?: string }>;
}) {
  const { status, projectId, msg, error } = await searchParams;
  const role = await getRole();
  const account = await getAccount();
  if (!account) redirect("/login");
  const visible = await visibleProjectIds(account);
  const scopedProjectId = projectId && visible && !visible.includes(projectId) ? undefined : projectId;
  const projects = await prisma.cashFlowProject.findMany({
    where: visible ? { id: { in: visible } } : undefined,
    orderBy: { name: "asc" },
  });
  const rows = await prisma.cashFlowSubmission.findMany({
    where: {
      ...(status && STATUSES.includes(status as CashFlowStatus) ? { status: status as CashFlowStatus } : {}),
      ...(scopedProjectId ? { projectId: scopedProjectId } : {}),
      ...(visible ? { projectId: { in: visible } } : {}),
    },
    include: { project: true, items: true },
    orderBy: { createdAt: "desc" },
  });

  return (
    <section>
      <Messages msg={msg} error={error} />
      <div className="card">
        <h2>Daftar Pengajuan Kas Proyek</h2>
        <p className="muted">Urut dari pengajuan terbaru sampai terlama. Klik nomor pengajuan untuk melihat detail.</p>
        <form method="get" className="toolbar" style={{ marginBottom: 12 }}>
          <div className="field">
            <label htmlFor="status">Status</label>
            <select id="status" name="status" defaultValue={status ?? ""}>
              <option value="">Semua</option>
              {STATUSES.map((s) => (
                <option key={s} value={s}>{STATUS_LABELS[s]}</option>
              ))}
            </select>
          </div>
          <div className="field">
            <label htmlFor="projectId">Proyek</label>
            <select id="projectId" name="projectId" defaultValue={projectId ?? ""}>
              <option value="">Semua</option>
              {projects.map((p) => (
                <option key={p.id} value={p.id}>{p.name}</option>
              ))}
            </select>
          </div>
          <button type="submit" className="ghost">Terapkan Filter</button>
        </form>

        {rows.length === 0 ? (
          <p className="muted">Tidak ada pengajuan pada filter ini.</p>
        ) : (
          <table>
            <thead>
              <tr>
                <th>Nomor</th><th>Tanggal Pengajuan</th><th>Proyek</th>
                <th className="num">Total</th><th className="num">Total Disetujui</th><th>Status</th><th>Aksi</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.id}>
                  <td><Link href={`/daftar/${r.id}`}>{r.number ?? "(Draft)"}</Link></td>
                  <td>{formatTanggal(r.date)}</td>
                  <td>{r.project.name}</td>
                  <td className="num">{formatRupiah(totalOf(r.items))}</td>
                  <td className="num">{formatRupiah(approvedTotal(r.items))}</td>
                  <td><StatusBadge status={r.status} /></td>
                  <td>
                    {r.status === "DISETUJUI_QS" && !r.potonganTersimpan ? (
                      <span className="muted">Menunggu potongan Keuangan</span>
                    ) : r.status === "DISETUJUI_QS" ? (
                      role === "DIREKSI" ? (
                        <form action={approveDireksi} className="inline">
                          <input type="hidden" name="submissionId" value={r.id} />
                          <input type="hidden" name="next" value="/daftar" />
                          <button type="submit">Approve ke Direksi</button>
                        </form>
                      ) : (
                        <span className="muted">Menunggu Direksi</span>
                      )
                    ) : (
                      <span className="muted">—</span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </section>
  );
}
