import Link from "next/link";
import { Fragment } from "react";
import { notFound } from "next/navigation";
import {
  TRANSFER_SOURCES,
  LABEL_BY_SOURCE,
  approvedItems,
  approvedTotal,
  formatRupiah,
  rejectedItems,
  subtotalsBySource,
  totalOf,
  effectiveNominal,
  type TransferSourceLabel,
} from "@/core/engine/alur-kas/alur-kas";
import { prisma } from "@/lib/db";
import { formatTanggal } from "@/lib/format";
import { getAccount, getRole } from "@/lib/role";
import { redirect } from "next/navigation";
import { approveDireksi, forwardToQs, rejectDireksi, saveFinanceReview, savePotongan } from "../../actions";
import { DecisionBadge, HistoryList, Messages, StatusBadge } from "../../components";

export const dynamic = "force-dynamic";

export default async function DetailPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ hasil?: string; msg?: string; error?: string }>;
}) {
  const { id } = await params;
  const { hasil, msg, error } = await searchParams;
  const role = await getRole();
  const account = await getAccount();
  if (!account) redirect("/login");

  const s = await prisma.cashFlowSubmission.findUnique({
    where: { id },
    include: {
      project: true,
      potongan: true,
      items: { orderBy: { urutan: "asc" } },
      history: { orderBy: { at: "asc" } },
    },
  });
  if (!s) notFound();

  const isFinanceMode = ["MENUNGGU_KEUANGAN", "DISETUJUI_PM", "DIKEMBALIKAN_QS"].includes(s.status) && role === "KEUANGAN";
  const showPanel = hasil === "1" && (s.status === "MENUNGGU_KEUANGAN");
  const approved = approvedItems(s.items);
  const subs = subtotalsBySource(s.items);
  const labelOf = (key: string | null) => (key ? LABEL_BY_SOURCE[key] : "-");

  return (
    <section>
      <Messages msg={msg} error={error} />
      <div className="card">
        <h2>Detail Pengajuan {s.number ?? "(Draft)"} <StatusBadge status={s.status} /></h2>
        <dl className="kv">
          <dt>Proyek</dt><dd>{s.project.name}</dd>
          <dt>Tanggal Pengajuan</dt><dd>{formatTanggal(s.date)}</dd>
          <dt>Total pengajuan</dt><dd>{formatRupiah(totalOf(s.items))}</dd>
          <dt>Total disetujui</dt><dd>{formatRupiah(approvedTotal(s.items))}</dd>
          {s.qsNote ? <><dt>Catatan QS</dt><dd>{s.qsNote}</dd></> : null}
          {s.direksiNote ? <><dt>Alasan Direksi</dt><dd>{s.direksiNote}</dd></> : null}
          {s.status === "MENUNGGU_PM" || s.status === "DISETUJUI_PM" ? <><dt>Pemeriksaan PM</dt><dd><Link href={`/pm/${s.id}`}>Buka Pemeriksaan PM</Link></dd></> : null}
        </dl>

        {s.status === "MENUNGGU_KEUANGAN" && role !== "KEUANGAN" ? (
          <p className="muted">Menunggu pemeriksaan Keuangan oleh akun Keuangan yang login.</p>
        ) : null}
        {s.status === "DIAJUKAN_QS" ? (
          <p className="muted">Sudah diajukan ke QS dan terkunci untuk Keuangan. <Link href={`/qs/${s.id}`}>Buka Pemeriksaan QS</Link></p>
        ) : null}

        {isFinanceMode ? (
          <form action={saveFinanceReview}>
            <input type="hidden" name="submissionId" value={s.id} />
            {s.items.map((it) => (
              <input key={`h-${it.id}`} type="hidden" name="itemId" value={it.id} />
            ))}
            <table>
              <thead>
                <tr><th>Keterangan</th><th className="num">Nominal Awal</th><th className="num">Usulan PM</th><th className="num">Nominal Final (Keuangan)</th><th>Alasan Final</th><th>Status Baris</th><th>Keterangan Transfer</th><th>Keputusan</th></tr>
              </thead>
              <tbody>
                {s.items.map((it, idx) => (
                  <tr key={it.id} className={it.keputusan === "DITOLAK" ? "rejected" : undefined}>
                    <td>{it.keterangan}{it.alasanPm ? <span className="muted"> — PM: {it.alasanPm}</span> : null}</td>
                    <td className="num">{formatRupiah(it.nominal)}</td>
                    <td className="num">{it.nominalUsulPm ? formatRupiah(it.nominalUsulPm) : "—"}</td>
                    <td><input type="number" name="nominalFinal" min="1" step="0.01" defaultValue={it.nominalFinal ? String(it.nominalFinal) : it.nominalUsulPm ? String(it.nominalUsulPm) : String(it.nominal)} aria-label={`Nominal final ${it.keterangan}`} /></td>
                    <td><input type="text" name="alasanFinal" defaultValue={it.alasanFinal} maxLength={500} placeholder="Bila final berbeda dari usulan PM" aria-label={`Alasan nominal final ${it.keterangan}`} /></td>
                    <td><DecisionBadge keputusan={it.keputusan} /></td>
                    <td>
                      <select name="sumber" defaultValue={it.sumberTransfer ? LABEL_BY_SOURCE[it.sumberTransfer] : ""} aria-label={`Keterangan transfer ${it.keterangan}`}>
                        <option value="">— pilih bila disetujui —</option>
                        {TRANSFER_SOURCES.map((src) => (
                          <option key={src} value={src}>{src}</option>
                        ))}
                      </select>
                    </td>
                    <td>
                      <div className="decision">
                        {(["DISETUJUI", "DITOLAK", "BELUM"] as const).map((k) => (
                          <label key={k}>
                            <input
                              type="radio" name={`keputusan-${idx}`} value={k}
                              defaultChecked={(k === "BELUM" && !it.keputusan) || it.keputusan === k}
                            />
                            {k === "BELUM" ? "Belum Dicek" : k === "DISETUJUI" ? "Setujui" : "Tolak"}
                          </label>
                        ))}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            <div className="actions">
              <button type="submit">Simpan Hasil Pengecekan</button>
            </div>
          </form>
        ) : (
          <table>
            <thead>
              <tr><th>Keterangan</th><th className="num">Nominal Awal</th><th className="num">Usulan PM</th><th className="num">Nominal Final</th><th>Status Baris</th><th>Keterangan Transfer</th></tr>
            </thead>
            <tbody>
              {s.items.map((it) => (
                <tr key={it.id} className={it.keputusan === "DITOLAK" ? "rejected" : undefined}>
                  <td>{it.keterangan}</td>
                  <td className="num">{formatRupiah(it.nominal)}</td>
                  <td className="num">{it.nominalUsulPm ? formatRupiah(it.nominalUsulPm) : "—"}</td>
                  <td className="num">{it.nominalFinal ? formatRupiah(it.nominalFinal) : "—"}</td>
                  <td><DecisionBadge keputusan={it.keputusan} /></td>
                  <td>{labelOf(it.sumberTransfer)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}

        {showPanel ? (
          <div className="card" style={{ marginTop: 16 }}>
            <h3>Hasil Pengecekan Keuangan</h3>
            {approved.length === 0 ? (
              <p className="muted">Tidak ada baris yang disetujui.</p>
            ) : (
              <>
                <table>
                  <thead><tr><th>Keterangan</th><th>Keterangan Transfer</th><th className="num">Nominal</th></tr></thead>
                  <tbody>
                    {approved.map((it) => (
                      <tr key={it.id}>
                        <td>{it.keterangan}</td><td>{labelOf(it.sumberTransfer)}</td>
                        <td className="num">{formatRupiah(effectiveNominal(it))}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                <dl className="kv" style={{ marginTop: 12 }}>
                  {TRANSFER_SOURCES.map((src: TransferSourceLabel) => (
                    <Fragment key={src}><dt>{src}</dt><dd>{formatRupiah(subs[src])}</dd></Fragment>
                  ))}
                </dl>
                <div className="summary"><span>Total yang akan diajukan ke QS</span><span className="total">{formatRupiah(approvedTotal(s.items))}</span></div>
                {rejectedItems(s.items).length ? <p className="muted">{rejectedItems(s.items).length} baris ditolak dan gugur.</p> : null}
                <div className="actions">
                  <form action={forwardToQs} className="inline">
                    <input type="hidden" name="submissionId" value={s.id} />
                    <button type="submit">Ajukan ke QS</button>
                  </form>
                  <Link className="btn ghost" href={`/daftar/${s.id}`}>Kembali Periksa</Link>
                </div>
              </>
            )}
          </div>
        ) : null}

        {s.status === "DISETUJUI_QS" ? (
          <div className="card" style={{ marginTop: 16 }}>
            <h3>Potongan Sisa Saldo KBS</h3>
            {s.potongan ? (
              <dl className="kv">
                <dt>Sisa (SMEP / Bu Luluk / Bu Regina / Kantor)</dt><dd>{formatRupiah(s.potongan.sisaSmtp)} · {formatRupiah(s.potongan.sisaBuLuluk)} · {formatRupiah(s.potongan.sisaBuRegina)} · {formatRupiah(s.potongan.sisaKantor)}</dd>
                <dt>Potongan</dt><dd>{formatRupiah(s.potongan.potSmtp)} · {formatRupiah(s.potongan.potBuLuluk)} · {formatRupiah(s.potongan.potBuRegina)} · {formatRupiah(s.potongan.potKantor)}</dd>
              </dl>
            ) : (
              <p className="muted">Belum diisi. Sisa saldo diinput manual Keuangan sampai modul BKK tersedia.</p>
            )}
            {role === "KEUANGAN" ? (
              <form action={savePotongan}>
                <input type="hidden" name="submissionId" value={s.id} />
                <div className="toolbar">
                  <div className="field"><label htmlFor="sisa-SMEP">Sisa — Transfer by SMEP</label><input id="sisa-SMEP" name="sisa-SMEP" type="number" min="0" step="0.01" defaultValue={s.potongan ? String(s.potongan.sisaSmtp) : "0"} /></div>
                  <div className="field"><label htmlFor="sisa-BU_LULUK">Sisa — Transfer by Bu Luluk</label><input id="sisa-BU_LULUK" name="sisa-BU_LULUK" type="number" min="0" step="0.01" defaultValue={s.potongan ? String(s.potongan.sisaBuLuluk) : "0"} /></div>
                  <div className="field"><label htmlFor="sisa-BU_REGINA">Sisa — Transfer by Bu Regina</label><input id="sisa-BU_REGINA" name="sisa-BU_REGINA" type="number" min="0" step="0.01" defaultValue={s.potongan ? String(s.potongan.sisaBuRegina) : "0"} /></div>
                  <div className="field"><label htmlFor="sisa-KANTOR">Sisa — Transfer by Kantor</label><input id="sisa-KANTOR" name="sisa-KANTOR" type="number" min="0" step="0.01" defaultValue={s.potongan ? String(s.potongan.sisaKantor) : "0"} /></div>
                </div>
                <p className="muted">Total potongan otomatis = min(total sisa saldo, total disetujui); potongan tiap sumber tidak melebihi total disetujui sumber itu.</p>
                <div className="actions"><button type="submit">Simpan Potongan Sisa Saldo</button></div>
              </form>
            ) : null}
            {role === "DIREKSI" && !s.potonganTersimpan ? <p className="muted">Menunggu Keuangan mengisi potongan sisa saldo sebelum dapat di-approve.</p> : null}
          </div>
        ) : null}
        <div className="actions">
          <button type="button" disabled title="Belum tersedia">Edit (nanti)</button>
          {s.status === "DISETUJUI_QS" && role === "DIREKSI" && s.potonganTersimpan ? (
            <form action={approveDireksi} className="inline">
              <input type="hidden" name="submissionId" value={s.id} />
              <input type="hidden" name="next" value={`/daftar/${s.id}`} />
              <button type="submit">Approve ke Direksi</button>
            </form>
          ) : null}
          {s.status === "DISETUJUI_QS" && role === "DIREKSI" ? (
            <form action={rejectDireksi} className="inline">
              <input type="hidden" name="submissionId" value={s.id} />
              <input type="hidden" name="next" value={`/daftar/${s.id}`} />
              <input type="text" name="direksiNote" required maxLength={500} placeholder="Alasan penolakan Direksi (wajib)" aria-label="Alasan penolakan Direksi" />
              <button type="submit" className="danger">Tolak (Direksi)</button>
            </form>
          ) : null}
        </div>
      </div>
      <HistoryList items={s.history} />
    </section>
  );
}
