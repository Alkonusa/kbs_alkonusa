import { notFound, redirect } from "next/navigation";
import { prisma } from "@/lib/db";
import { getRole } from "@/lib/role";
import { Messages } from "../../components";
import AssignmentForm from "../AssignmentForm";
import { deleteProject, updateProject } from "../actions";

export const dynamic = "force-dynamic";

export default async function MasterDetail({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ msg?: string; error?: string }> }) {
  const { id } = await params; const { msg, error } = await searchParams;
  const role = await getRole();
  if (role !== "SUPERADMIN") redirect(role ? "/daftar" : "/login");
  const [project, accounts] = await Promise.all([
    prisma.cashFlowProject.findUnique({ where: { id }, include: { admins: true, members: true, _count: { select: { submissions: true } } } }),
    prisma.cashFlowAccount.findMany({ where: { active: true }, orderBy: { name: "asc" } }),
  ]);
  if (!project) notFound();
  const byRole = (r: string) => accounts.filter((a) => a.role === r).map((a) => ({ id: a.id, name: a.name, username: a.username }));
  const selected: Record<string, string> = {}; project.members.forEach((m) => { selected[m.role] = m.accountId; });

  return (
    <section><Messages msg={msg} error={error} />
      <div className="card"><h2>Ubah: {project.name}</h2><p className="muted">{project._count.submissions} pengajuan terikat proyek ini.</p>
        <AssignmentForm admins={byRole("ADMIN_PROYEK")} qs={byRole("QS")} keuangan={byRole("KEUANGAN")} direksi={byRole("DIREKSI")}
          selectedAdmins={project.admins.map((a) => a.accountId)} selected={selected} action={updateProject} projectId={project.id} projectName={project.name} />
      </div>
      <div className="card danger-zone"><h3>Hapus Proyek</h3>
        <p className="muted">Hanya bisa bila belum ada pengajuan. Proyek dengan pengajuan tidak dapat dihapus demi audit.</p>
        <form action={deleteProject}><input type="hidden" name="projectId" value={project.id} /><button type="submit" className="danger">Hapus Proyek</button></form>
      </div>
    </section>
  );
}
