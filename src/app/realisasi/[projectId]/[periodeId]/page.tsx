import { redirect, notFound } from "next/navigation";
import Link from "next/link";
import { prisma } from "@/lib/db";
import { getAccount, assertProjectAccess } from "@/lib/role";
import { formatRupiah } from "@/core/engine/alur-kas/alur-kas";
import { formatTanggal } from "@/lib/format";
import { Messages } from "@/app/components";
import { loadPeriodeDetail } from "@/lib/realisasi";
import { SENDER_LABELS, REALISASI_SENDERS } from "@/core/engine/realisasi/realisasi";
import { addRealisasiEntry, koreksiRealisasiEntry, markTransferDitransfer, addTransferManual, lockPeriode, setSaldoAwalManual } from "../../actions";

export default async function RealisasiDetail({ params, searchParams }: { params: Promise<{ projectId: string; periodeId: string }>; searchParams: Promise<{ msg?: string; error?: string }> }) {
  const { projectId, periodeId } = await params; const sp = await searchParams;
  const account = await getAccount(); if (!account) redirect("/login");
  await assertProjectAccess(account, projectId);
  const detail = await loadPeriodeDetail(periodeId);
  if (!detail || detail.periode.projectId !== projectId) notFound();
  const { periode: p, calc, kartu } = detail;
  const isAdmin = account.role === "ADMIN_PROYEK" || account.role === "SUPERADMIN";
  const isKeuangan = account.role === "KEUANGAN";
  return (
    <>
      <Messages msg={sp.msg} error={sp.error} />
      <Link href="/realisasi">← Realisasi</Link>
      <h2>{p.project.name} — {p.name || "Periode"}</h2>
      <p className="muted">{p.project.company?.name ?? "Perusahaan belum ditetapkan"} • {formatTanggal(p.startDate)} s.d. {formatTanggal(p.endDate)}{p.locked ? " • Terkunci" : ""}</p>
      {!p.locked && isKeuangan ? (
        <section className="card"><h3>Saldo Awal</h3>
          <form action={setSaldoAwalManual}><input type="hidden" name="periodeId" value={p.id} />
            <div className="field"><label htmlFor="saldoAwal">Saldo awal (manual/koreksi)</label><input id="saldoAwal" name="saldoAwal" type="number" step="0.01" defaultValue={p.saldoAwal.toString()} /></div>
            <div className="actions"><button type="submit">Simpan Saldo Awal</button></div>
          </form>
        </section>
      ) : null}
      <section className="card"><h3>Ringkasan</h3>
        <dl className="kv">
          <dt>Saldo awal{ p.saldoAwalManual ? " (manual)" : ""}</dt><dd>{formatRupiah(calc.saldoAwal)}</dd>
          <dt>Transfer ditransfer</dt><dd>{formatRupiah(calc.totalTransfer)}</dd>
          <dt>Realisasi disetujui</dt><dd>{formatRupiah(calc.totalRealisasi)}</dd>
          <dt>Sisa saldo</dt><dd><strong>{formatRupiah(calc.sisaSaldo)}</strong></dd>
        </dl>
      </section>

      {isAdmin && !p.locked ? (
        <section className="card"><h3>Input Realisasi (Admin)</h3>
          <form action={addRealisasiEntry}><input type="hidden" name="periodeId" value={p.id} />
            <div className="toolbar">
              <div className="field"><label htmlFor="date">Tanggal (opsional)</label><input id="date" name="date" type="date" /></div>
              <div className="field"><label htmlFor="accountCode">Kode Akun</label><input id="accountCode" name="accountCode" required /></div>
              <div className="field"><label htmlFor="uraian">Uraian</label><input id="uraian" name="uraian" required /></div>
              <div className="field"><label htmlFor="nominal">Nominal Diajukan</label><input id="nominal" name="nominal" type="number" step="0.01" required /></div>
            </div>
            <div className="actions"><button type="submit">Tambah Baris</button></div>
          </form>
        </section>
      ) : null}

      <section className="card"><h3>Baris Realisasi & Koreksi</h3>
        <div className="tablewrap"><table>
          <thead><tr><th>Tanggal</th><th>Kode Akun</th><th>Uraian</th><th>Diajukan</th><th>Disetujui</th><th>Status</th><th>Catatan</th>{isKeuangan && !p.locked ? <th>Koreksi</th> : null}</tr></thead>
          <tbody>{p.entries.map((e) => (
            <tr key={e.id} className={e.statusKoreksi === "DITOLAK" ? "rejected" : undefined}>
              <td>{e.date ? formatTanggal(e.date) : "—"}</td><td>{e.accountCode}</td><td>{e.uraian}</td>
              <td>{formatRupiah(e.nominal)}</td><td>{e.nominalDisetujui ? formatRupiah(e.nominalDisetujui) : "—"}</td>
              <td>{e.statusKoreksi}</td><td>{e.catatanKoreksi}</td>
              {isKeuangan && !p.locked ? (
                <td><form action={koreksiRealisasiEntry}><input type="hidden" name="periodeId" value={p.id} /><input type="hidden" name="entryId" value={e.id} />
                  <select name="statusKoreksi" defaultValue={e.statusKoreksi}><option>BELUM</option><option>DISETUJUI</option><option>DITOLAK</option></select>
                  <input name="nominalDisetujui" type="number" step="0.01" defaultValue={e.nominalDisetujui?.toString() ?? e.nominal.toString()} aria-label="Nominal disetujui" />
                  <input name="catatanKoreksi" defaultValue={e.catatanKoreksi} placeholder="Catatan" aria-label="Catatan koreksi" />
                  <button type="submit">Simpan</button></form></td>
              ) : null}
            </tr>))}
          </tbody></table></div>
        {p.entries.length === 0 ? <p className="muted">Belum ada baris realisasi.</p> : null}
      </section>

      <section className="card"><h3>Transfer per Pengirim</h3>
        <div className="tablewrap"><table>
          <thead><tr><th>Pengirim</th><th>Dari Pengajuan</th><th>Sebelum Potongan</th><th>Potongan</th><th>Setelah Potongan</th><th>Tanggal</th><th>Status</th>{isKeuangan && !p.locked ? <th>Tandai Ditransfer</th> : null}</tr></thead>
          <tbody>{p.transfers.map((t) => (
            <tr key={t.id}><td>{SENDER_LABELS[t.sender]}</td><td>{t.submissionId ? "Pengajuan" : t.manual ? "Manual (data awal)" : "—"}</td>
              <td>{formatRupiah(t.nominalSebelum)}</td><td>{formatRupiah(t.potongan)}</td><td>{formatRupiah(t.nominalSetelah)}</td>
              <td>{t.tanggal ? formatTanggal(t.tanggal) : "—"}</td><td>{t.statusDitransfer ? "Ditransfer" : "Belum"}</td>
              {isKeuangan && !p.locked ? (
                <td><form action={markTransferDitransfer}><input type="hidden" name="periodeId" value={p.id} /><input type="hidden" name="transferId" value={t.id} />
                  <input name="tanggal" type="date" aria-label="Tanggal transfer" /><input name="nominalSetelah" type="number" step="0.01" defaultValue={t.nominalSetelah.toString()} aria-label="Nominal setelah potongan" />
                  <select name="statusDitransfer" defaultValue={t.statusDitransfer ? "true" : "false"}><option value="false">Belum</option><option value="true">Ditransfer</option></select>
                  <button type="submit">Simpan</button></form></td>) : null}
            </tr>))}
          </tbody></table></div>
        {isKeuangan && !p.locked ? (
          <form action={addTransferManual}><input type="hidden" name="periodeId" value={p.id} />
            <div className="toolbar">
              <div className="field"><label>Pengirim</label><select name="sender">{REALISASI_SENDERS.map((s) => <option key={s} value={s}>{SENDER_LABELS[s]}</option>)}</select></div>
              <div className="field"><label>Tanggal</label><input name="tanggal" type="date" /></div>
              <div className="field"><label>Nominal (data awal)</label><input name="nominalSetelah" type="number" step="0.01" required /></div>
              <div className="field"><label>Status</label><select name="statusDitransfer"><option value="false">Belum</option><option value="true">Ditransfer</option></select></div>
              <div className="field"><label>Catatan</label><input name="catatan" /></div>
            </div><div className="actions"><button type="submit">Tambah Transfer Manual</button></div>
          </form>) : null}
      </section>

      <section className="card"><h3>Kartu KBS — {p.project.name}</h3>
        <div className="tablewrap"><table>
          <thead><tr><th>Tanggal</th><th>Keterangan</th><th>Debet</th><th>Kredit</th><th>Saldo Berjalan</th></tr></thead>
          <tbody>{kartu.map((r, i) => <tr key={i}><td>{r.tanggal || "—"}</td><td>{r.keterangan}</td><td>{r.debet.gt(0) ? formatRupiah(r.debet) : "—"}</td><td>{r.kredit.gt(0) ? formatRupiah(r.kredit) : "—"}</td><td>{formatRupiah(r.saldo)}</td></tr>)}</tbody>
        </table></div>
      </section>

      {isKeuangan && !p.locked ? <form action={lockPeriode}><input type="hidden" name="periodeId" value={p.id} /><button type="submit">Kunci Periode</button></form> : null}
    </>
  );
}
