import { redirect } from "next/navigation";
import { prisma } from "@/lib/db";
import { getAccount, projectIdsForAdmin } from "@/lib/role";
import { createSubmission } from "../actions";
import { Messages } from "../components";
import NewSubmissionForm from "./NewSubmissionForm";

export const dynamic = "force-dynamic";

export default async function BaruPage({ searchParams }: { searchParams: Promise<{ msg?: string; error?: string }> }) {
  const { msg, error } = await searchParams;
  const account = await getAccount();
  if (!account) redirect("/login");
  if (account.role !== "ADMIN_PROYEK") redirect("/daftar");
  const ids = await projectIdsForAdmin(account.id);
  const projects = await prisma.cashFlowProject.findMany({
    where: ids.length ? { id: { in: ids } } : { id: "__none__" },
    orderBy: { name: "asc" },
  });

  return (
    <section>
      <Messages msg={msg} error={error} />
      <div className="page-head"><div><h2>Pengajuan Baru</h2><p className="muted">Satu pengajuan = rincian pengeluaran satu minggu untuk satu proyek Anda. Tanggal bebas ditentukan admin.</p></div></div>
      <div className="card">
        {projects.length === 0 ? (
          <p className="msg err">Anda belum ditugaskan sebagai Admin Proyek. Hubungi Superadmin untuk penugasan proyek.</p>
        ) : (
          <NewSubmissionForm projects={projects} action={createSubmission} />
        )}
      </div>
    </section>
  );
}
