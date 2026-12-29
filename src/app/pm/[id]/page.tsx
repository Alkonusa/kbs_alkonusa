import { notFound, redirect } from "next/navigation";
import { formatRupiah, totalOf } from "@/core/engine/alur-kas/alur-kas";
import { prisma } from "@/lib/db";
import { formatTanggal } from "@/lib/format";
import { getAccount, getRole } from "@/lib/role";
import { forwardPmToFinance, savePmReview } from "../../actions";
import { DecisionBadge, HistoryList, Messages, StatusBadge } from "../../components";
export const dynamic = "force-dynamic";
export default async function PmDetailPage({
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
  if (account.role !== "PROJECT_MANAGER" && account.role !== "SUPERADMIN") redirect("/daftar");
  const s = await prisma.cashFlowSubmission.findUnique({
    where: { id },
    include: { project: true, items: { orderBy: { urutan: "asc" } }, history: { orderBy: { at: "asc" } } },
  });
  if (!s) notFound();
  const canDecide = s.status === "MENUNGGU_PM" && role === "PROJECT_MANAGER";
  return (
    <section>
      <Messages msg={msg} error={error} />
      <div className="card">
        <h2>Pemeriksaan PM — {s.number} <StatusBadge status={s.status} /></h2>
        <dl className="kv">
          <dt>Proyek</dt><dd>{s.project.name}</dd>
          <dt>Tanggal Pengajuan</dt><dd>{formatTanggal(s.date)}</dd>
          <dt>Total pengajuan (nominal awal)</dt><dd>{formatRupiah(totalOf(s.items))}</dd>
        </dl>
        {canDecide ? (
          <form action={savePmReview}>
            <input type="hidden" name="submissionId" value={s.id} />
            {s.items.map((it) => (
              <input key={`h-${it.id}`} type="hidden" name="itemId" value={it.id} />
            ))}
            <table>
              <thead>
                <tr><th>Keterangan</th><th className="num">Nominal Awal</th><th className="num">Usulan PM (kosongkan bila tetap)</th><th>Alasan / Penolakan</th><th>Keputusan PM</th></tr>
              </thead>
              <tbody>
                {s.items.map((it, idx) => (
                  <tr key={it.id}>
                    <td>{it.keterangan}</td>
                    <td className="num">{formatRupiah(it.nominal)}</td>
                    <td><input type="number" name="nominalUsulPm" min="1" step="0.01" placeholder={String(it.nominal)} aria-label={`Nominal usulan PM ${it.keterangan}`} /></td>
                    <td><input type="text" name="alasanPm" maxLength={500} placeholder="Wajib bila usulan berubah / ditolak" aria-label={`Alasan PM ${it.keterangan}`} /></td>
                    <td>
                      <div className="decision">
                        {(["DISETUJUI", "DITOLAK", "BELUM"] as const).map((k) => (
                          <label key={k}>
                            <input type="radio" name={`keputusanPm-${idx}`} value={k} defaultChecked={k === "BELUM"} />
                            {k === "BELUM" ? "Belum Dicek" : k === "DISETUJUI" ? "Setujui" : "Tolak"}
                          </label>
                        ))}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            <div className="actions"><button type="submit">Simpan Hasil Pemeriksaan PM</button></div>
          </form>
        ) : (
          <table>
            <thead><tr><th>Keterangan</th><th className="num">Nominal Awal</th><th className="num">Usulan PM</th><th>Alasan PM</th><th>Status PM</th></tr></thead>
            <tbody>
              {s.items.map((it) => (
                <tr key={it.id}>
                  <td>{it.keterangan}</td>
                  <td className="num">{formatRupiah(it.nominal)}</td>
                  <td className="num">{it.nominalUsulPm ? formatRupiah(it.nominalUsulPm) : "—"}</td>
                  <td>{it.alasanPm || "—"}</td>
                  <td><DecisionBadge keputusan={it.keputusanPm} /></td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
        {s.status === "DISETUJUI_PM" && role === "PROJECT_MANAGER" ? (
          <div className="actions">
            <form action={forwardPmToFinance} className="inline">
              <input type="hidden" name="submissionId" value={s.id} />
              <button type="submit">Teruskan ke Keuangan</button>
            </form>
          </div>
        ) : null}
      </div>
      <HistoryList items={s.history} />
    </section>
  );
}
