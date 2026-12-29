import Link from "next/link";
import Decimal from "decimal.js";
import { Fragment } from "react";
import {
  LABEL_BY_SOURCE,
  TRANSFER_SOURCES,
  approvedItems,
  approvedTotal,
  formatRupiah,
  rejectedItems,
  subtotalsBySource,
} from "@/core/engine/alur-kas/alur-kas";
import { prisma } from "@/lib/db";
import { getAccount } from "@/lib/role";
import { redirect } from "next/navigation";
import { formatTanggal, toDateInputValue } from "@/lib/format";
import { Messages } from "../components";

export const dynamic = "force-dynamic";

export default async function RekapPage({
  searchParams,
}: {
  searchParams: Promise<{ from?: string; to?: string; detail?: string; export?: string; msg?: string; error?: string }>;
}) {
  const { from, to, detail, export: exportKind, msg, error } = await searchParams;
  const account = await getAccount();
  if (!account) redirect("/login");
  if (account.role !== "DIREKSI" && account.role !== "SUPERADMIN") redirect("/daftar");

  const rows = await prisma.cashFlowSubmission.findMany({
    where: {
      status: "DISETUJUI_DIREKSI",
      ...(from ? { date: { gte: new Date(`${from}T00:00:00.000Z`) } } : {}),
      ...(to ? { date: { lte: new Date(`${to}T00:00:00.000Z`) } } : {}),
    },
    include: { project: true, potongan: true, items: { orderBy: { urutan: "asc" } } },
    orderBy: { createdAt: "desc" },
  });
  const potOf = (r: (typeof rows)[number]) => r.potongan ? new Decimal(r.potongan.potSmtp.toString()).plus(r.potongan.potBuLuluk.toString()).plus(r.potongan.potBuRegina.toString()).plus(r.potongan.potKantor.toString()) : new Decimal(0);
  const total = rows.reduce((a, r) => a.plus(approvedTotal(r.items)).minus(potOf(r)), approvedTotal([]));
  const selected = detail ? rows.find((r) => r.id === detail) : undefined;
  const qs = new URLSearchParams({ ...(from ? { from } : {}), ...(to ? { to } : {}) }).toString();

  return (
    <section>
      <Messages msg={msg} error={error} />
      {exportKind ? (
        <p className="msg err">Gunakan tombol Export Excel / PDF di bawah — format placeholder lama sudah digantikan export nyata.</p>
      ) : null}
      <div className="card">
        <h2>Rekap Pengajuan Disetujui Direksi</h2>
        <p className="muted">Hanya pengajuan berstatus Disetujui Direksi yang masuk rekap. Baris yang ditolak Keuangan tidak ikut.</p>
        <form method="get" className="toolbar" style={{ marginBottom: 12 }}>
          <div className="field">
            <label htmlFor="from">Dari Tanggal Pengajuan</label>
            <input id="from" name="from" type="date" defaultValue={from ?? ""} />
          </div>
          <div className="field">
            <label htmlFor="to">Sampai Tanggal Pengajuan</label>
            <input id="to" name="to" type="date" defaultValue={to ?? ""} />
          </div>
          <button type="submit" className="ghost">Terapkan Filter</button>
        </form>
        <div className="toolbar" style={{ marginBottom: 12 }}>
          <a className="btn" href={`/api/rekap/export${qs ? `?${qs}` : ""}`}>Export CSV (.csv)</a>
          <a className="btn" href={`/api/rekap/export/excel${qs ? `?${qs}` : ""}`}>Export Excel</a>
          <a className="btn ghost" href={`/api/rekap/export/pdf${qs ? `?${qs}` : ""}`}>Export PDF</a>
        </div>

        {rows.length === 0 ? (
          <p className="muted">Tidak ada pengajuan disetujui Direksi pada filter ini.</p>
        ) : (
          <table>
            <thead>
              <tr><th>Nomor Pengajuan</th><th>Tanggal Pengajuan</th><th>Proyek</th><th className="num">Total Disetujui</th><th>Ringkasan per Sumber</th><th>Aksi</th></tr>
            </thead>
            <tbody>
              {rows.map((r) => {
                const subs = subtotalsBySource(r.items);
                return (
                  <tr key={r.id}>
                    <td>{r.number}</td>
                    <td>{formatTanggal(r.date)}</td>
                    <td>{r.project.name}</td>
                    <td className="num">{formatRupiah(approvedTotal(r.items).minus(potOf(r)))}</td>
                    <td className="muted">
                      SMEP {formatRupiah(subs["Transfer by SMEP"])} · Bu Luluk {formatRupiah(subs["Transfer by Bu Luluk"])} · Bu Regina {formatRupiah(subs["Transfer by Bu Regina"])} · Kantor {formatRupiah(subs["Transfer by Kantor"])}
                    </td>
                    <td><Link href={`/rekap?${new URLSearchParams({ ...(from ? { from } : {}), ...(to ? { to } : {}), detail: r.id })}`}>Detail</Link></td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
        <div className="summary"><span>Total keseluruhan rekap terfilter</span><span className="total">{formatRupiah(total)}</span></div>

        {selected ? (
          <div className="card" style={{ marginTop: 16 }}>
            <h3>Rincian {selected.number} — {selected.project.name} ({toDateInputValue(selected.date)})</h3>
            <table>
              <thead><tr><th>Keterangan</th><th>Keterangan Transfer</th><th className="num">Nominal</th></tr></thead>
              <tbody>
                {approvedItems(selected.items).map((it) => (
                  <tr key={it.id}>
                    <td>{it.keterangan}</td>
                    <td>{it.sumberTransfer ? LABEL_BY_SOURCE[it.sumberTransfer] : "-"}</td>
                    <td className="num">{formatRupiah(it.nominal)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            <dl className="kv" style={{ marginTop: 12 }}>
              {TRANSFER_SOURCES.map((src) => (
                <Fragment key={src}><dt>{src}</dt><dd>{formatRupiah(subtotalsBySource(selected.items)[src])}</dd></Fragment>
              ))}
            </dl>
            <div className="summary"><span>Total pengajuan ini</span><span className="total">{formatRupiah(approvedTotal(selected.items))}</span></div>
            {rejectedItems(selected.items).length ? <p className="muted">{rejectedItems(selected.items).length} baris ditolak Keuangan tidak ikut dalam rekap.</p> : null}
          </div>
        ) : null}
      </div>
    </section>
  );
}
