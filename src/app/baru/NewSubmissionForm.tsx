"use client";
// shortcut: baris dinamis + total langsung di klien memakai decimal.js (uang dilarang number JS).
import Decimal from "decimal.js";
import { useMemo, useState } from "react";
import { formatRupiah } from "@/core/engine/alur-kas/alur-kas";

type Row = { keterangan: string; nominal: string };
type Project = { id: string; name: string };

const emptyRow: Row = { keterangan: "", nominal: "" };

export default function NewSubmissionForm({
  projects,
  action,
}: {
  projects: Project[];
  action: (formData: FormData) => void;
}) {
  const [rows, setRows] = useState<Row[]>([{ ...emptyRow }]);
  const total = useMemo(
    () => rows.reduce((a, r) => a.plus(new Decimal(r.nominal || "0")), new Decimal(0)),
    [rows],
  );

  const setRow = (i: number, patch: Partial<Row>) =>
    setRows((rs) => rs.map((r, j) => (j === i ? { ...r, ...patch } : r)));

  return (
    <form action={action}>
      <div className="toolbar" style={{ marginBottom: 12 }}>
        <div className="field">
          <label htmlFor="projectId">Proyek</label>
          <select id="projectId" name="projectId" required defaultValue="">
            <option value="" disabled>Pilih proyek…</option>
            {projects.map((p) => (
              <option key={p.id} value={p.id}>{p.name}</option>
            ))}
          </select>
        </div>
        <div className="field">
          <label htmlFor="date">Tanggal Pengajuan</label>
          <input id="date" name="date" type="date" required />
        </div>
      </div>

      {rows.map((r, i) => (
        <div className="itemrow" key={i}>
          <div>
            <label htmlFor={`ket-${i}`}>Keterangan</label>
            <input
              id={`ket-${i}`} name="keterangan" required placeholder="Keterangan pengeluaran"
              value={r.keterangan} onChange={(e) => setRow(i, { keterangan: e.target.value })}
            />
          </div>
          <div>
            <label htmlFor={`nom-${i}`}>Nominal (Rp)</label>
            <input
              id={`nom-${i}`} name="nominal" type="number" min="0" step="1000" required placeholder="0"
              value={r.nominal} onChange={(e) => setRow(i, { nominal: e.target.value })}
            />
          </div>
          <button
            type="button" className="danger"
            onClick={() => setRows((rs) => (rs.length > 1 ? rs.filter((_, j) => j !== i) : rs))}
          >
            Hapus
          </button>
        </div>
      ))}

      <button type="button" className="ghost" onClick={() => setRows((rs) => [...rs, { ...emptyRow }])}>
        Tambah Baris
      </button>

      <div className="summary" aria-live="polite">
        <span>Total pengajuan</span>
        <span className="total">{formatRupiah(total)}</span>
      </div>

      <div className="actions">
        <button type="submit" name="mode" value="ajukan">Ajukan ke Keuangan</button>
        <button type="submit" name="mode" value="draft" className="ghost">Simpan Draft</button>
      </div>
    </form>
  );
}
