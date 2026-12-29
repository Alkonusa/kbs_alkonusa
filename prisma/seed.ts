import { PrismaClient, Prisma, type CashFlowRole, type TransferSource } from "@prisma/client";
import { format } from "date-fns";
import { hashPassword } from "../src/lib/password";

const DEMO_PASSWORD = "demo1234";
const DEMO_ACCOUNTS: { name: string; username: string; role: CashFlowRole }[] = [
  { name: "Super Admin", username: "superadmin", role: "SUPERADMIN" },
  { name: "Andi Saputra", username: "andi", role: "ADMIN_PROYEK" },
  { name: "Siti Rahma", username: "siti", role: "ADMIN_PROYEK" },
  { name: "Budi Santoso", username: "budi", role: "KEUANGAN" },
  { name: "Dewi Lestari", username: "dewi", role: "QS" },
  { name: "Pak Agus Wijaya", username: "agus", role: "DIREKSI" },
  { name: "Pak Karnoto", username: "karnoto", role: "PROJECT_MANAGER" },
];

// Data demo §10: 5 pengajuan agar semua tahap dapat didemo. Idempoten (bersihkan lalu isi ulang).
const prisma = new PrismaClient();

type ItemSeed = { keterangan: string; nominal: number; keputusan?: "DISETUJUI" | "DITOLAK"; sumber?: TransferSource };

async function main() {
  const today = format(new Date(), "yyyy-MM-dd");
  const date = new Date(`${today}T00:00:00.000Z`);
  const base = Date.now();
  const item = (it: ItemSeed, urutan: number) => ({
    keterangan: it.keterangan,
    nominal: new Prisma.Decimal(it.nominal),
    keputusan: it.keputusan ?? null,
    sumberTransfer: it.keputusan === "DISETUJUI" ? (it.sumber ?? null) : null,
    urutan,
  });
  const hist = (texts: string[], ageMs: number) =>
    texts.map((text, i) => ({ text, at: new Date(base - ageMs + i * 1000) }));

  await prisma.$transaction(async (tx) => {
    await tx.cashFlowRealisasiSaldoLedger.deleteMany();
    await tx.cashFlowRealisasiTransfer.deleteMany();
    await tx.cashFlowRealisasiEntry.deleteMany();
    await tx.cashFlowRealisasiPeriode.deleteMany();
    await tx.cashFlowActivityLog.deleteMany();
    await tx.cashFlowHistory.deleteMany();
    await tx.cashFlowPotongan.deleteMany();
    await tx.cashFlowItem.deleteMany();
    await tx.cashFlowSubmission.deleteMany();
    await tx.cashFlowProjectMember.deleteMany();
    await tx.cashFlowProjectAdmin.deleteMany();
    await tx.cashFlowSession.deleteMany();
    await tx.cashFlowCompany.deleteMany();
    await tx.cashFlowProject.deleteMany();
    await tx.cashFlowCounter.deleteMany();
    await tx.cashFlowAccount.deleteMany();

    const passwordHash = await hashPassword(DEMO_PASSWORD);
    const accounts = new Map<string, string>();
    for (const a of DEMO_ACCOUNTS) {
      const created = await tx.cashFlowAccount.create({ data: { ...a, passwordHash } });
      accounts.set(a.username, created.id);
    }

    const companies = new Map<string, string>();
    for (const c of ["Interkon", "Servo", "Inti", "PSA Dasa"]) companies.set(c, (await tx.cashFlowCompany.create({ data: { name: c } })).id);
    const p1 = await tx.cashFlowProject.create({ data: { name: "Gedung A — Jakarta", companyId: companies.get("Interkon") } });
    const p2 = await tx.cashFlowProject.create({ data: { name: "Jembatan B — Bekasi", companyId: companies.get("Servo") } });

    // Admin Proyek: banyak akun per proyek, dipilih berdasarkan nama.
    await tx.cashFlowProjectAdmin.createMany({
      data: [
        { projectId: p1.id, accountId: accounts.get("andi")! },
        { projectId: p1.id, accountId: accounts.get("siti")! },
        { projectId: p2.id, accountId: accounts.get("andi")! },
      ],
    });
    // Anggota default tiap proyek: QS, Keuangan, Direksi.
    const memberRows = [p1, p2].flatMap((p) => [
      { projectId: p.id, accountId: accounts.get("dewi")!, role: "QS" as CashFlowRole },
      { projectId: p.id, accountId: accounts.get("budi")!, role: "KEUANGAN" as CashFlowRole },
      { projectId: p.id, accountId: accounts.get("agus")!, role: "DIREKSI" as CashFlowRole },
    ]);
    await tx.cashFlowProjectMember.createMany({ data: memberRows });

    const create = (
      number: string,
      projectId: string,
      status: Prisma.CashFlowSubmissionCreateInput["status"],
      createdAt: Date,
      items: ItemSeed[],
      history: string[],
    ) =>
      tx.cashFlowSubmission.create({
        data: {
          number,
          projectId,
          date,
          status,
          createdAt,
          items: { create: items.map(item) },
          history: { create: hist(history, base - createdAt.getTime()) },
        },
      });

    await create("AKP-000004", p1.id, "DISETUJUI_DIREKSI", new Date(base - 1000), [
      { keterangan: "Sewa genset minggu ini", nominal: 7500000, keputusan: "DISETUJUI", sumber: "SMEP" },
      { keterangan: "Bahan bakar genset", nominal: 2500000, keputusan: "DISETUJUI", sumber: "SMEP" },
      { keterangan: "Konsumsi lapangan", nominal: 1750000, keputusan: "DISETUJUI", sumber: "BU_LULUK" },
      { keterangan: "Belanja di luar ketentuan", nominal: 900000, keputusan: "DITOLAK" },
    ], ["Diajukan Admin Proyek ke Keuangan", "Dicek Keuangan, diajukan ke QS", "Disetujui QS", "Disetujui Direksi"]);

    await create("AKP-000003", p2.id, "DIAJUKAN_QS", new Date(base - 2000), [
      { keterangan: "Sewa bekisting minggu 1", nominal: 15000000, keputusan: "DISETUJUI", sumber: "BU_REGINA" },
      { keterangan: "Ongkos tukang harian", nominal: 4000000, keputusan: "DISETUJUI", sumber: "KANTOR" },
    ], ["Diajukan Admin Proyek ke Keuangan", "Dicek Keuangan, diajukan ke QS"]);

    await create("AKP-000002", p1.id, "MENUNGGU_PM", new Date(base - 3000), [
      { keterangan: "Material habis pakai", nominal: 2500000 },
      { keterangan: "Listrik sementara", nominal: 600000 },
    ], ["Diajukan Admin Proyek ke Keuangan"]);

    await create("AKP-000001", p2.id, "MENUNGGU_KEUANGAN", new Date(base - 4000), [
      { keterangan: "Sewa alat berat", nominal: 20000000, keputusan: "DISETUJUI", sumber: "SMEP" },
      { keterangan: "Klaim tanpa bukti", nominal: 1000000, keputusan: "DITOLAK" },
      { keterangan: "Solar lapangan", nominal: 3000000 },
    ], ["Diajukan Admin Proyek ke Keuangan", "Sebagian baris dicek Keuangan"]);

    await create("AKP-000005", p1.id, "DISETUJUI_QS", new Date(base - 500), [
      { keterangan: "Angkutan material minggu ini", nominal: 4500000, keputusan: "DISETUJUI", sumber: "KANTOR" },
      { keterangan: "Sewa scaffolding", nominal: 8000000, keputusan: "DISETUJUI", sumber: "SMEP" },
    ], ["Diajukan Admin Proyek ke Keuangan", "Dicek Keuangan, diajukan ke QS", "Disetujui QS — menunggu Direksi"]);

    // Realisasi uji: 3568395 + 15000000 - 11287700 = 7280695
    {
      const per = await tx.cashFlowRealisasiPeriode.create({ data: { projectId: p1.id, name: "Periode 1", startDate: new Date(`${today.slice(0, 8)}01T00:00:00.000Z`), endDate: date, saldoAwal: new Prisma.Decimal(3568395), saldoAwalManual: true, createdById: accounts.get("budi") } });
      await tx.cashFlowRealisasiTransfer.create({ data: { periodeId: per.id, projectId: p1.id, sender: "SMEP", tanggal: date, nominalSebelum: new Prisma.Decimal(15000000), nominalSetelah: new Prisma.Decimal(15000000), statusDitransfer: true, manual: true, markedById: accounts.get("budi") } });
      await tx.cashFlowRealisasiEntry.create({ data: { periodeId: per.id, date, accountCode: "501", uraian: "Material (disetujui)", nominal: new Prisma.Decimal(11287700), nominalDisetujui: new Prisma.Decimal(11287700), statusKoreksi: "DISETUJUI", createdById: accounts.get("andi"), koreksiById: accounts.get("budi") } });
    }
    await tx.cashFlowCounter.create({ data: { id: 1, seq: 5 } });
    // AKP-000005 sudah lewat QS; beri potongan tersimpan (nol) agar Direksi dapat approve.
    const s5 = await tx.cashFlowSubmission.findFirst({ where: { number: "AKP-000005" } });
    if (s5) {
      await tx.cashFlowSubmission.update({ where: { id: s5.id }, data: { potonganTersimpan: true } });
      await tx.cashFlowPotongan.create({ data: { submissionId: s5.id, filledById: accounts.get("budi") } });
    }
  });

  console.log(`Seed selesai: 2 proyek, 5 pengajuan demo (AKP-000001..AKP-000005), ${DEMO_ACCOUNTS.length} akun demo (password "${DEMO_PASSWORD}").`);
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
