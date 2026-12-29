import { STATUS_LABELS } from "@/core/engine/alur-kas/alur-kas";
import { formatTanggal } from "@/lib/format";

export function Messages({ msg, error }: { msg?: string; error?: string }) {
  return (
    <>
      {error ? <p className="msg err" role="alert">{error}</p> : null}
      {msg ? <p className="msg ok" role="status">{msg}</p> : null}
    </>
  );
}

export function StatusBadge({ status }: { status: string }) {
  return <span className={`badge st-${status}`}>{STATUS_LABELS[status] ?? status}</span>;
}

export function DecisionBadge({ keputusan }: { keputusan: string | null }) {
  if (keputusan === "DISETUJUI") return <span className="badge st-DISETUJUI">Disetujui</span>;
  if (keputusan === "DITOLAK") return <span className="badge st-DITOLAK">Ditolak</span>;
  return <span className="badge">Belum Dicek</span>;
}

export function HistoryList({ items }: { items: { id: string; text: string; at: Date }[] }) {
  return (
    <section className="card" aria-label="Riwayat">
      <h3>Riwayat</h3>
      {items.length === 0 ? (
        <p className="muted">Belum ada riwayat.</p>
      ) : (
        <ul className="history">
          {items.map((h) => (
            <li key={h.id}>{formatTanggal(h.at)} — {h.text}</li>
          ))}
        </ul>
      )}
    </section>
  );
}
