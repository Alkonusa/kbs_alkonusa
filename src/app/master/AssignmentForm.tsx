type Acc = { id: string; name: string; username: string };
export default function AssignmentForm({ admins, qs, keuangan, direksi, selectedAdmins, selected, action, projectId, projectName }: {
  admins: Acc[]; qs: Acc[]; keuangan: Acc[]; direksi: Acc[];
  selectedAdmins: string[]; selected: Record<string, string>;
  action: (fd: FormData) => void; projectId?: string; projectName?: string;
}) {
  const sel = (name: string, opts: Acc[], val: string) => (
    <select name={name} defaultValue={val} aria-label={name}>
      <option value="">— belum ditugaskan —</option>
      {opts.map((a) => <option key={a.id} value={a.id}>{a.name} (@{a.username})</option>)}
    </select>
  );
  return (
    <form action={action}>
      {projectId && <input type="hidden" name="projectId" value={projectId} />}
      <div className="field" style={{ marginBottom: 12 }}>
        <label htmlFor="pname">Nama Proyek</label>
        <input id="pname" name="name" required defaultValue={projectName ?? ""} placeholder="cth. Gedung C — Surabaya" />
      </div>
      <fieldset className="assign-box">
        <legend>Admin Proyek (banyak akun, dipilih berdasarkan nama)</legend>
        {admins.length === 0 ? <p className="muted">Belum ada akun ber-role Admin Proyek. Buat di Master → Akun.</p> :
          admins.map((a) => (
            <label key={a.id} className="check-row">
              <input type="checkbox" name="adminIds" value={a.id} defaultChecked={selectedAdmins.includes(a.id)} />
              <span>{a.name} <span className="muted">@{a.username}</span></span>
            </label>
          ))}
      </fieldset>
      <div className="field" style={{ marginBottom: 12 }}>
        <label htmlFor="company">Perusahaan</label>
        <select id="company" name="company" defaultValue="">
          <option value="">— belum ditetapkan —</option>
          {["Interkon", "Servo", "Inti", "PSA Dasa"].map((c) => <option key={c}>{c}</option>)}
        </select>
      </div>
      <div className="toolbar">
        <div className="field"><label>Anggota QS (default)</label>{sel("memberQS", qs, selected.QS ?? "")}</div>
        <div className="field"><label>Anggota Keuangan (default)</label>{sel("memberKEUANGAN", keuangan, selected.KEUANGAN ?? "")}</div>
        <div className="field"><label>Anggota Direksi (default)</label>{sel("memberDIREKSI", direksi, selected.DIREKSI ?? "")}</div>
      </div>
      <div className="actions"><button type="submit">{projectId ? "Simpan Perubahan" : "Buat Proyek"}</button></div>
    </form>
  );
}
