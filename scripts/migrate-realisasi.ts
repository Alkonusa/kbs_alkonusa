import { PrismaClient } from "@prisma/client";
const prisma = new PrismaClient();
// Migrasi data lama -> Realisasi (idempoten untuk langkah perusahaan & penggabungan pengirim).
async function main() {
  for (const name of ["Interkon", "Servo", "Inti", "PSA Dasa"]) {
    await prisma.cashFlowCompany.upsert({ where: { name }, create: { name }, update: {} });
  }
  // KANTOR digabung ke BU_REGINA pada item & potongan lama.
  await prisma.cashFlowItem.updateMany({ where: { sumberTransfer: "KANTOR" }, data: { sumberTransfer: "BU_REGINA" } });
  const pots = await prisma.cashFlowPotongan.findMany();
  for (const p of pots) {
    await prisma.cashFlowPotongan.update({ where: { id: p.id }, data: {
      sisaBuRegina: p.sisaBuRegina.plus(p.sisaKantor).toFixed(2), potBuRegina: p.potBuRegina.plus(p.potKantor).toFixed(2),
      sisaKantor: "0", potKantor: "0",
    } });
  }
  // Periode pertama per proyek (saldo awal manual 0) + ledger dari potongan tersimpan.
  const projects = await prisma.cashFlowProject.findMany();
  for (const pr of projects) {
    const existing = await prisma.cashFlowRealisasiPeriode.findFirst({ where: { projectId: pr.id } });
    if (!existing) {
      const first = await prisma.cashFlowSubmission.findFirst({ where: { projectId: pr.id }, orderBy: { date: "asc" } });
      const d = first?.date ?? new Date();
      await prisma.cashFlowRealisasiPeriode.create({ data: { projectId: pr.id, name: "Periode 1 (migrasi)", startDate: d, endDate: d, saldoAwal: "0", saldoAwalManual: true } });
    }
  }
  console.log("Migrasi realisasi selesai.");
}
main().catch((e) => { console.error(e); process.exit(1); }).finally(() => prisma.$disconnect());
