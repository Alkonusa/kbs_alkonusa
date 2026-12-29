import { redirect } from "next/navigation";
import Link from "next/link";
import { prisma } from "@/lib/db";
import { getAccount, visibleProjectIds } from "@/lib/role";
import { formatRupiah } from "@/core/engine/alur-kas/alur-kas";
import { formatTanggal, toDateInputValue } from "@/lib/format";
import { Messages } from "@/app/components";
import { loadPeriodeDetail } from "@/lib/realisasi";
import { createPeriode } from "./actions";

export default async function RealisasiPage({ searchParams }: { searchParams: Promise<{ msg?: string; error?: string; projectId?: string; periode?: string }> }) {
  const sp = await searchParams;
  if (sp.periode) {
    const p = await prisma.cashFlowRealisasiPeriode.findUnique({ where: { id: sp.periode } });
    if (p) redirect(`/realisasi/${p.projectId}/${p.id}`);
  }
  const account = await getAccount();
  if (!account) redirect("/login");
  const visible = await visibleProjectIds(account);
  const projects = await prisma.cashFlowProject.findMany({
    where: visible ? { id: { in: visible } } : {},
    include: { company: true, realisasiPeriodes: { orderBy: { startDate: "desc" } } },
    orderBy: { name: "asc" },
  });
  const canCreate = ["KEUANGAN", "SUPERADMIN"].includes(account.role);
  return (
    <>
      <Messages msg={sp.msg} error={sp.error} />
      <h2>Realisasi (Laporan Keuangan)</h2>
      <p className="muted">Per proyek dan periode tanggal mulai–selesai. Tanpa lampiran bon (ditunda).</p>
      <div className="stack">
        {projects.map(async (pr) => {
          const last = pr.realisasiPeriodes[0];
          const detail = last ? await loadPeriodeDetail(last.id) : null;
          return (
            <section className="card" key={pr.id}>
              <h3>{pr.name} {pr.company ? <span className="badge">{pr.company.name}</span> : <span className="badge">Perusahaan belum ditetapkan</span>}</h3>
              {detail ? (
                <>
                  <dl className="kv">
                    <dt>Periode terakhir</dt><dd>{formatTanggal(detail.periode.startDate)} s.d. {formatTanggal(detail.periode.endDate)}{detail.periode.locked ? " (terkunci)" : ""}</dd>
                    <dt>Saldo awal</dt><dd>{formatRupiah(detail.calc.saldoAwal.toString())}</dd>
                    <dt>Transfer ditransfer</dt><dd>{formatRupiah(detail.calc.totalTransfer.toString())}</dd>
                    <dt>Realisasi disetujui</dt><dd>{formatRupiah(detail.calc.totalRealisasi.toString())}</dd>
                    <dt>Sisa saldo</dt><dd><strong>{formatRupiah(detail.calc.sisaSaldo.toString())}</strong></dd>
                  </dl>
                  <div className="actions"><Link className="btn" href={`/realisasi/${pr.id}/${detail.periode.id}`}>Buka Periode</Link></div>
                </>
              ) : <p className="muted">Belum ada periode realisasi.</p>}
              {pr.realisasiPeriodes.length > 1 ? (
                <ul>{pr.realisasiPeriodes.map((p) => <li key={p.id}><Link href={`/realisasi/${pr.id}/${p.id}`}>{p.name || "Periode"} — {toDateInputValue(p.startDate)} s.d. {toDateInputValue(p.endDate)}</Link></li>)}</ul>
              ) : null}
            </section>
          );
        })}
      </div>
      {canCreate ? (
        <section className="card">
          <h3>Buat Periode Baru</h3>
          <form action={createPeriode}>
            <div className="toolbar">
              <div className="field"><label htmlFor="projectId">Proyek</label><select id="projectId" name="projectId" required>{projects.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</select></div>
              <div className="field"><label htmlFor="name">Nama periode</label><input id="name" name="name" /></div>
              <div className="field"><label htmlFor="startDate">Mulai</label><input id="startDate" name="startDate" type="date" required /></div>
              <div className="field"><label htmlFor="endDate">Selesai</label><input id="endDate" name="endDate" type="date" required /></div>
              <div className="field"><label htmlFor="saldoAwal">Saldo awal (manual/koreksi)</label><input id="saldoAwal" name="saldoAwal" type="number" step="0.01" placeholder="Kosongkan = sisa periode sebelumnya" /></div>
            </div>
            <div className="actions"><button type="submit">Buat Periode</button></div>
          </form>
        </section>
      ) : null}
      <section className="card">
        <h3>Export Excel BKK</h3>
        <form method="get" action="/api/realisasi/export/bkk">
          <div className="toolbar">
            <div className="field"><label htmlFor="company">Perusahaan</label><select id="company" name="company"><option value="">Semua</option>{["Interkon", "Servo", "Inti", "PSA Dasa"].map((c) => <option key={c}>{c}</option>)}</select></div>
            <div className="field"><label htmlFor="from">Dari</label><input id="from" name="from" type="date" /></div>
            <div className="field"><label htmlFor="to">Sampai</label><input id="to" name="to" type="date" /></div>
          </div>
          <div className="actions"><button type="submit">Unduh Excel BKK</button></div>
        </form>
      </section>
    </>
  );
}
