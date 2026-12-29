import { redirect } from "next/navigation";
import { prisma } from "@/lib/db";
import { getRole, ROLES, ROLE_LABELS } from "@/lib/role";
import { Messages } from "../../components";
import { createAccount, resetPassword, setAccountActive } from "../actions";

export const dynamic = "force-dynamic";

export default async function AkunPage({ searchParams }: { searchParams: Promise<{ msg?: string; error?: string }> }) {
  const { msg, error } = await searchParams;
  const role = await getRole();
  if (role !== "SUPERADMIN") redirect(role ? "/daftar" : "/login");
  const accounts = await prisma.cashFlowAccount.findMany({ orderBy: [{ role: "asc" }, { name: "asc" }] });

  return (
    <section><Messages msg={msg} error={error} />
      <div className="card"><h2>Akun Pengguna</h2>
        <p className="muted">Nama akun dipakai Superadmin untuk menugaskan Admin Proyek &amp; anggota ke proyek (Master Proyek).</p>
        <table><thead><tr><th>Nama</th><th>Username</th><th>Role</th><th>Status</th><th>Aksi</th></tr></thead>
        <tbody>{accounts.map((a) => (
          <tr key={a.id}><td><strong>{a.name}</strong></td><td>@{a.username}</td><td><span className="badge st-role">{ROLE_LABELS[a.role]}</span></td>
            <td>{a.active ? "Aktif" : "Nonaktif"}</td>
            <td><div className="actions compact">
              <form action={setAccountActive}><input type="hidden" name="accountId" value={a.id} /><input type="hidden" name="active" value={a.active ? "0" : "1"} /><button type="submit" className="ghost">{a.active ? "Nonaktifkan" : "Aktifkan"}</button></form>
              <form action={resetPassword} className="inline-flex"><input type="hidden" name="accountId" value={a.id} /><input name="password" type="password" placeholder="Password baru" required minLength={6} aria-label={`Password baru ${a.name}`} /><button type="submit" className="ghost">Reset PW</button></form>
            </div></td></tr>))}</tbody></table>
      </div>
      <div className="card"><h3>Buat Akun</h3>
        <form action={createAccount}>
          <div className="toolbar">
            <div className="field"><label htmlFor="an">Nama</label><input id="an" name="name" required placeholder="cth. Rina Amelia" /></div>
            <div className="field"><label htmlFor="au">Username</label><input id="au" name="username" required placeholder="cth. rina" /></div>
            <div className="field"><label htmlFor="ar">Role</label><select id="ar" name="role" defaultValue="ADMIN_PROYEK">{ROLES.map((r) => <option key={r} value={r}>{ROLE_LABELS[r]}</option>)}</select></div>
            <div className="field"><label htmlFor="ap">Password</label><input id="ap" name="password" type="password" required minLength={6} autoComplete="new-password" /></div>
          </div>
          <div className="actions"><button type="submit">Buat Akun</button></div>
        </form>
      </div>
    </section>
  );
}
