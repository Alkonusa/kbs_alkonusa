import Link from "next/link";
import { redirect } from "next/navigation";
import { prisma } from "@/lib/db";
import { getRole, ROLE_LABELS } from "@/lib/role";
import { Messages } from "../components";
import AssignmentForm from "./AssignmentForm";
import { createProject } from "./actions";

export const dynamic = "force-dynamic";

export default async function MasterPage({ searchParams }: { searchParams: Promise<{ msg?: string; error?: string }> }) {
  const { msg, error } = await searchParams;
  const role = await getRole();
  if (role !== "SUPERADMIN") redirect(role ? "/daftar" : "/login");
  const [projects, accounts] = await Promise.all([
    prisma.cashFlowProject.findMany({ include: { admins: { include: { account: true } }, members: { include: { account: true } }, _count: { select: { submissions: true } } }, orderBy: { name: "asc" } }),
    prisma.cashFlowAccount.findMany({ where: { active: true }, orderBy: { name: "asc" } }),
  ]);
  const byRole = (r: string) => accounts.filter((a) => a.role === r).map((a) => ({ id: a.id, name: a.name, username: a.username }));

  return (
    <section>
      <Messages msg={msg} error={error} />
      <div className="page-head"><div><h2>Master Proyek</h2><p className="muted">Kelola proyek, Admin Proyek (banyak akun per proyek), dan anggota QS / Keuangan / Direksi.</p></div></div>
      <div className="card">
        {projects.length === 0 ? <p className="muted">Belum ada proyek.</p> : (
          <table><thead><tr><th>Proyek</th><th>Admin Proyek</th><th>Anggota</th><th className="num">Pengajuan</th><th>Aksi</th></tr></thead>
          <tbody>{projects.map((p) => (
            <tr key={p.id}><td><strong>{p.name}</strong></td>
              <td>{p.admins.length ? p.admins.map((a) => a.account.name).join(", ") : <span className="muted">—</span>}</td>
              <td>{p.members.length ? p.members.map((m) => `${ROLE_LABELS[m.role as keyof typeof ROLE_LABELS]}: ${m.account.name}`).join(" · ") : <span className="muted">—</span>}</td>
              <td className="num">{p._count.submissions}</td>
              <td><Link href={`/master/${p.id}`}>Ubah Penugasan</Link></td></tr>
          ))}</tbody></table>)}
      </div>
      <div className="card"><h3>Tambah Proyek Baru</h3>
        <AssignmentForm admins={byRole("ADMIN_PROYEK")} qs={byRole("QS")} keuangan={byRole("KEUANGAN")} direksi={byRole("DIREKSI")} selectedAdmins={[]} selected={{}} action={createProject} />
      </div>
    </section>
  );
}
