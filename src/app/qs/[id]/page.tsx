import { notFound } from "next/navigation";
import { Fragment } from "react";
import {
  LABEL_BY_SOURCE,
  TRANSFER_SOURCES,
  approvedItems,
  approvedTotal,
  effectiveNominal,
  formatRupiah,
  rejectedItems,
  subtotalsBySource,
} from "@/core/engine/alur-kas/alur-kas";
import { prisma } from "@/lib/db";
import { formatTanggal } from "@/lib/format";
import { getAccount, getRole } from "@/lib/role";
import { redirect } from "next/navigation";
import { qsDecide } from "../../actions";
import { HistoryList, Messages, StatusBadge } from "../../components";

export const dynamic = "force-dynamic";

export default async function QsDetailPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ msg?: string; error?: string }>;
}) {
  const { id } = await params;
  const { msg, error } = await searchParams;
  const role = await getRole();
  const account = await getAccount();
  if (!account) redirect("/login");
  if (account.role !== "QS" && account.role !== "SUPERADMIN") redirect("/daftar");

  const s = await prisma.cashFlowSubmission.findUnique({
    where: { id },
    include: {
      project: true,
      items: { orderBy: { urutan: "asc" } },
      history: { orderBy: { at: "asc" } },
    },
  });
  if (!s) notFound();

  const approved = approvedItems(s.items);
  const subs = subtotalsBySource(s.items);
  const canDecide = s.status === "DIAJUKAN_QS" && role === "QS";

  return (
    <section>
      <Messages msg={msg} error={error} />
      <div className="card">
        <h2>Pemeriksaan QS — {s.number} <StatusBadge status={s.status} /></h2>
        <dl className="kv">
          <dt>Proyek</dt><dd>{s.project.name}</dd>
          <dt>Tanggal Pengajuan</dt><dd>{formatTanggal(s.date)}</dd>
          <dt>Total disetujui Keuangan</dt><dd>{formatRupiah(approvedTotal(s.items))}</dd>
        </dl>
        <p className="muted">Read-only: hanya baris hasil cek Keuangan yang diteruskan ke QS. {rejectedItems(s.items).length} baris ditolak Keuangan tidak ikut.</p>
        <table>
          <thead><tr><th>Keterangan</th><th className="num">Nominal Awal</th><th className="num">Usulan PM</th><th>Keterangan Transfer</th><th className="num">Nominal Final</th></tr></thead>
          <tbody>
            {approved.map((it) => (
              <tr key={it.id}>
                <td>{it.keterangan}</td>
                <td className="num">{formatRupiah(it.nominal)}</td>
                <td className="num">{it.nominalUsulPm ? formatRupiah(it.nominalUsulPm) : "—"}</td>
                <td>{it.sumberTransfer ? LABEL_BY_SOURCE[it.sumberTransfer] : "-"}</td>
                <td className="num">{formatRupiah(effectiveNominal(it))}</td>
              </tr>
            ))}   
          </tbody>
        </table>
        <dl className="kv" style={{ marginTop: 12 }}>
          {TRANSFER_SOURCES.map((src) => (
            <Fragment key={src}><dt>{src}</dt><dd>{formatRupiah(subs[src])}</dd></Fragment>
          ))}
        </dl>

        <div className="actions">
          <button type="button" disabled title="Belum tersedia">Edit (nanti)</button>
        </div>

        {canDecide ? (
          <form action={qsDecide} style={{ marginTop: 16 }}>
            <input type="hidden" name="submissionId" value={s.id} />
            <div className="field" style={{ marginBottom: 12 }}>
              <label htmlFor="qsNote">Catatan QS (wajib bila dikembalikan untuk revisi)</label>
              <textarea id="qsNote" name="qsNote" rows={3} maxLength={500} placeholder="Catatan revisi untuk Keuangan" />
            </div>
            <div className="actions">
              <button type="submit" name="keputusan" value="DISETUJUI_QS">Setujui</button>
              <button type="submit" name="keputusan" value="TIDAK_DISETUJUI_QS" className="danger">Kembalikan untuk Revisi</button>
            </div>
          </form>
        ) : s.status === "DIAJUKAN_QS" ? (
          <p className="muted">Keputusan hanya dapat diberikan oleh QS yang login.</p>
        ) : null}
      </div>
      <HistoryList items={s.history} />
    </section>
  );
}
