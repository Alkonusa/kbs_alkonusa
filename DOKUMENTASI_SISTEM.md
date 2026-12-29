# Dokumentasi Lengkap Sistem KBS — Kas Proyek Mingguan

> Dokumen ini menjelaskan **seluruh sistem** yang ada di repositori `E:\KBS`: arsitektur, alur bisnis, skema data, peran & izin, endpoint/halaman, aturan validasi, keamanan, data demo, pengujian, dan prosedur instalasi/deploy.
> Sumber acuan tambahan: `promp_kbs.md` (spesifikasi & keputusan terbuka).

---

## Daftar Isi

1. [Ringkasan Sistem](#1-ringkasan-sistem)
2. [Arsitektur & Stack Teknologi](#2-arsitektur--stack-teknologi)
3. [Struktur Direktori](#3-struktur-direktori)
4. [Alur Bisnis & Status](#4-alur-bisnis--status)
5. [Peran (RBAC) & Penugasan Proyek](#5-peran-rbac--penugasan-proyek)
6. [Model Data (Prisma / PostgreSQL)](#6-model-data-prisma--postgresql)
7. [Mesin Logika Murni (`src/core/engine/alur-kas`)](#7-mesin-logika-murni-srccoreenginealur-kas)
8. [Halaman, Server Actions & API](#8-halaman-server-actions--api)
9. [Aturan Validasi & Penanganan Error](#9-aturan-validasi--penanganan-error)
10. [Autentikasi & Keamanan](#10-autentikasi--keamanan)
11. [Rekap & Export CSV](#11-rekap--export-csv)
12. [Data Demo (Seed)](#12-data-demo-seed)
13. [Pengujian](#13-pengujian)
14. [Konfigurasi, Instalasi & Deploy](#14-konfigurasi-instalasi--deploy)
15. [Desain UI & Aksesibilitas](#15-desain-ui--aksesibilitas)
16. [Keputusan Terbuka & Batasan Saat Ini](#16-keputusan-terbuka--batasan-saat-ini)

---

## 1. Ringkasan Sistem

**KBS (Kas Proyek Mingguan)** adalah aplikasi standalone berbasis web untuk mengelola pengajuan kas mingguan proyek konstruksi, dari pembuatan oleh Admin Proyek hingga persetujuan berjenjang dan rekap final.

Alur inti:

```
Admin Proyek  →  Keuangan (per baris + sumber transfer)  →  QS (per pengajuan)  →  Direksi (approve)  →  Rekap & Export CSV
```

Karakteristik utama:

- **Isolasi penuh**: modul ini berdiri sendiri, tidak memiliki relasi ke PO, `PoPaymentTerm`, budget, Cash In, Cash Out, maupun Snapshot. Seluruh tabel database berawalan `CashFlow`.
- **Persetujuan per baris**: Keuangan memutuskan `DISETUJUI` / `DITOLAK` / `BELUM` untuk setiap baris. Baris disetujui **wajib** memiliki Keterangan Transfer; baris ditolak gugur dan tidak diteruskan.
- **Empat sumber transfer**: `Transfer by SMEP`, `Transfer by Bu Luluk`, `Transfer by Bu Regina`, `Transfer by Kantor`.
- **Penomoran aman**: nomor `AKP-000001` dan seterusnya dialokasikan secara atomik hanya saat pengajuan dikirim ke Keuangan (draft belum bernomor).
- **Audit trail**: setiap pengajuan memiliki `CashFlowHistory` (riwayat terbaca pengguna) dan `CashFlowActivityLog` (log aksi ber-actor, ditulis dalam transaksi yang sama dengan mutasi).
- **Akurasi uang**: seluruh kalkulasi nominal memakai `decimal.js`, bukan `number` JavaScript; basis data memakai `Decimal(18, 2)`.
- **UI Bahasa Indonesia** sepenuhnya.

---

## 2. Arsitektur & Stack Teknologi

| Lapisan | Teknologi |
| --- | --- |
| Framework | Next.js 15 (App Router, React 19, Server Components + Server Actions) |
| Bahasa | TypeScript `strict` (`tsconfig.json`, alias `@/*` → `src/*`) |
| Database | PostgreSQL 16 + Prisma v6 (`@prisma/client ^6.19.0`) |
| Validasi | `zod ^3.24.0` |
| Kalkulasi uang | `decimal.js ^10.5.0` |
| Tanggal | `date-fns ^4.1.0` (locale `id`) |
| Pengujian | `vitest ^3.1.0` |
| Runtime script | `tsx ^4.19.0` (untuk seed) |
| Password & token | `node:crypto` (`scrypt` + `timingSafeEqual`, `sha256`) |
| Font | `Lexend` (display) & `Source Sans 3` (body) via `next/font/google` |
| Container | Docker (multi-stage `node:24-alpine`) + Docker Compose (Postgres + app) |

Pemisahan lapisan:

- `src/core/engine/alur-kas/alur-kas.ts` — **logika murni**, tanpa impor `react`, `next`, atau `@prisma/client`. Dapat diuji independently.
- `src/lib/*` — infrastruktur: DB, autentikasi, sesi, password, RBAC, error, format tanggal.
- `src/app/actions.ts` & `src/app/*/actions.ts` — **Server Actions**, satu-satunya tempat mutasi data; semuanya memakai `prisma.$transaction`.
- `src/app/**/page.tsx` — Server Components untuk render halaman, membaca data via Prisma, dan mengeksekusi guard role.
- `src/middleware.ts` — pagar kasar di Edge (cek keberadaan cookie sesi).

---

## 3. Struktur Direktori

```
E:\KBS
├── prisma/
│   ├── schema.prisma            # 9 model + 5 enum (semua berawalan CashFlow)
│   └── seed.ts                  # Data demo idempoten (2 proyek, 5 pengajuan, 6 akun)
├── src/
│   ├── core/engine/alur-kas/
│   │   ├── alur-kas.ts          # Logika murni: schema Zod, total, subtotal, CSV, format
│   │   └── alur-kas.test.ts     # Unit test Vitest
│   ├── lib/
│   │   ├── auth.ts              # authenticate, createSession, getCurrentAccount, destroySession
│   │   ├── auth-cookie.ts       # SESSION_COOKIE = "kbs_session"
│   │   ├── db.ts                # Singleton PrismaClient
│   │   ├── errors.ts            # AppError, toErrorResponse, notFound/forbidden/conflict/unprocessable
│   │   ├── format.ts            # formatTanggal, toDateInputValue (date-fns locale id)
│   │   ├── password.ts          # hashPassword/verifyPassword (scrypt), hashToken (sha256)
│   │   ├── role.ts              # requireRole, requireAccount, visibleProjectIds, assertProjectAccess
│   │   └── role-labels.ts       # ROLES, ROLE_LABELS, ROLE_HOME (aman untuk client)
│   ├── middleware.ts            # Redirect ke /login bila tanpa cookie
│   └── app/
│       ├── layout.tsx           # Header, navigasi per role, user chip, tombol Keluar
│       ├── globals.css          # Design tokens & seluruh styling
│       ├── page.tsx             # Redirect ke ROLE_HOME
│       ├── components.tsx       # Messages, StatusBadge, DecisionBadge, HistoryList
│       ├── actions.ts           # Mutasi alur kas (5 server actions utama)
│       ├── login/
│       │   ├── page.tsx, LoginForm.tsx, actions.ts
│       ├── baru/
│       │   ├── page.tsx, NewSubmissionForm.tsx   # Form dinamis klien (decimal.js)
│       ├── daftar/
│       │   ├── page.tsx                          # Daftar + filter + tombol Approve Direksi
│       │   └── [id]/page.tsx                     # Detail + form Keuangan + panel hasil cek
│       ├── qs/
│       │   ├── page.tsx                          # Antrean QS
│       │   └── [id]/page.tsx                     # Detail read-only + keputusan QS
│       ├── rekap/page.tsx                        # Rekap Direksi/Superadmin + filter + detail
│       ├── api/rekap/export/route.ts             # GET CSV (BOM UTF-8)
│       └── master/
│           ├── page.tsx, [id]/page.tsx, akun/page.tsx
│           ├── AssignmentForm.tsx, actions.ts
├── .env / .env.example
├── Dockerfile, docker-compose.yml
├── next.config.ts, tsconfig.json
├── package.json, package-lock.json
└── promp_kbs.md                 # Spesifikasi produk & prompt pengembangan
```

---

## 4. Alur Bisnis & Status

### 4.1 Enum Status (`CashFlowStatus`)

| Status | Label UI | Makna |
| --- | --- | --- |
| `DRAFT` | Draft | Disimpan Admin Proyek, **belum bernomor**, belum masuk Keuangan |
| `MENUNGGU_KEUANGAN` | Menunggu Keuangan | Diajukan; bernomor `AKP-xxxxxx`; Keuangan memeriksa per baris |
| `DITOLAK_KEUANGAN` | Ditolak Keuangan | **Semua** baris ditolak Keuangan (cabang akhir) |
| `DIAJUKAN_QS` | Di QS — Menunggu Persetujuan | Ada minimal satu baris disetujui; dikunci dari Keuangan |
| `TIDAK_DISETUJUI_QS` | Tidak Disetujui QS | QS menolak pengajuan (cabang akhir, opsional catatan) |
| `DISETUJUI_QS` | Disetujui QS — Menunggu Direksi | Siap di-approve Direksi |
| `DISETUJUI_DIREKSI` | Disetujui Direksi | Final; masuk ke Rekap |

### 4.2 Enum Keputusan Baris & Sumber Transfer

- `CashFlowDecision`: `DISETUJUI`, `DITOLAK` (null = belum dicek).
- `TransferSource`: `SMEP`, `BU_LULUK`, `BU_REGINA`, `KANTOR`.
- Pemetaan label UI ↔ enum ada di `SOURCE_BY_LABEL` / `LABEL_BY_SOURCE` pada `alur-kas.ts`:
  - `Transfer by SMEP` ↔ `SMEP`
  - `Transfer by Bu Luluk` ↔ `BU_LULUK`
  - `Transfer by Bu Regina` ↔ `BU_REGINA`
  - `Transfer by Kantor` ↔ `KANTOR`

### 4.3 Transisi Status & Aksi

| # | Aktor | Aksi (Server Action) | Dari | Ke | Catatan |
| --- | --- | --- | --- | --- | --- |
| 1 | Admin Proyek | `createSubmission` (`mode=draft`) | — | `DRAFT` | `number = null`; history "Disimpan sebagai Draft" |
| 2 | Admin Proyek | `createSubmission` (`mode=ajukan`) | — | `MENUNGGU_KEUANGAN` | Alokasi nomor atomik; history "Diajukan Admin Proyek ke Keuangan" |
| 3 | Keuangan | `saveFinanceReview` | `MENUNGGU_KEUANGAN` | `MENUNGGU_KEUANGAN` atau `DITOLAK_KEUANGAN` | Per baris: setujui wajib sumber; tolak mengosongkan sumber. Jika **0 baris disetujui** → `DITOLAK_KEUANGAN`. Jika ada disetujui → tetap `MENUNGGU_KEUANGAN`, tampil panel `?hasil=1` |
| 4 | Keuangan | `forwardToQs` | `MENUNGGU_KEUANGAN` | `DIAJUKAN_QS` | Hanya jika ada baris disetujui; setelah ini Keuangan tidak dapat mengubah |
| 5 | QS | `qsDecide` (`DISETUJUI_QS`) | `DIAJUKAN_QS` | `DISETUJUI_QS` | Catatan QS opsional ≤ 500 karakter |
| 6 | QS | `qsDecide` (`TIDAK_DISETUJUI_QS`) | `DIAJUKAN_QS` | `TIDAK_DISETUJUI_QS` | Catatan QS opsional; koreksi rinci disampaikan via WA di luar sistem |
| 7 | Direksi | `approveDireksi` | `DISETUJUI_QS` | `DISETUJUI_DIREKSI` | Satu klik; history "Disetujui Direksi — masuk rekap" |

Setiap transisi memeriksa status yang diharapkan lewat `requireStatus`; bila tidak cocok → `409 Conflict` ("Status pengajuan sudah berubah/tidak sesuai tahap ini.").

Setiap transaksi menulis:
1. Perubahan data (`CashFlowSubmission` / `CashFlowItem`),
2. `CashFlowHistory` (teks riwayat berbahasa Indonesia),
3. `CashFlowActivityLog` (`actorRole`, `actorId`, `action`, `detail`).

Daftar `action` pada ActivityLog: `SUBMISSION_SUBMITTED`, `SUBMISSION_DRAFT_SAVED`, `FINANCE_ALL_REJECTED`, `FINANCE_REVIEW_SAVED`, `FORWARDED_TO_QS`, `QS_APPROVED`, `QS_REJECTED`, `DIRECTION_APPROVED`.

### 4.4 Diagram Alur

```
                     ┌──────────────────────┐
                     │      DRAFT           │ (tanpa nomor)
                     └──────────┬───────────┘
                                │ ajukan (nomor AKP-xxxxxx)
                                ▼
                     ┌──────────────────────┐
        ┌───────────▶│ MENUNGGU_KEUANGAN    │◀──── simpan hasil cek (sebagian disetujui)
        │            └───┬──────────────┬───┘
        │                │              │ semua baris DITOLAK
        │                │              ▼
        │                │     ┌─────────────────────┐
        │                │     │ DITOLAK_KEUANGAN    │ (akhir)
        │                │     └─────────────────────┘
        │                │ ada disetujui → Ajukan ke QS
        │                ▼
        │            ┌──────────────────────┐
        │            │    DIAJUKAN_QS       │ (read-only untuk QS)
        │            └───┬──────────────┬───┘
        │                │              │ Tidak Setujui
        │                │              ▼
        │                │    ┌───────────────────────┐
        │                │    │ TIDAK_DISETUJUI_QS    │ (akhir)
        │                │    └───────────────────────┘
        │                │ Setujui
        │                ▼
        │            ┌──────────────────────┐
        │            │     DISETUJUI_QS     │
        │            └───┬──────────────────┘
        │                │ Approve ke Direksi
        │                ▼
        │            ┌──────────────────────┐
        └───────────?│ DISETUJUI_DIREKSI    │ ──▶ REKAP + EXPORT CSV
                     └──────────────────────┘
```

---

## 5. Peran (RBAC) & Penugasan Proyek

### 5.1 Lima Peran (`CashFlowRole`)

| Role | Label | Tugas & Batasan |
| --- | --- | --- |
| `SUPERADMIN` | Superadmin | Mengelola master proyek & akun (`/master`, `/master/akun`); melihat rekap & export CSV; **tidak** dapat mengambil keputusan alur (QS/Keuangan/Direksi/Admin) |
| `ADMIN_PROYEK` | Admin Proyek | Membuat pengajuan/draft hanya untuk proyek tempat ia terdaftar di `CashFlowProjectAdmin` (bisa banyak akun per proyek) |
| `KEUANGAN` | Keuangan | Memeriksa per baris & memilih sumber transfer; mengajukan ke QS; dibatasi ke proyek tempat ia terdaftar bila slot proyek terisi |
| `QS` | QS | Read-only atas baris disetujui; memberi keputusan per pengajuan + catatan opsional |
| `DIREKSI` | Direksi | Tombol "Approve ke Direksi" pada status `DISETUJUI_QS`; melihat rekap & export CSV |

Halaman beranda setelah login (`ROLE_HOME`):
- `SUPERADMIN` → `/master`
- `ADMIN_PROYEK` → `/daftar`
- `KEUANGAN` → `/daftar?status=MENUNGGU_KEUANGAN`
- `QS` → `/qs`
- `DIREKSI` → `/daftar`

### 5.2 Navigasi per Role (`layout.tsx`)

- **Superadmin**: Master Proyek, Akun, Rekap
- **Admin Proyek**: Pengajuan Baru, Daftar Pengajuan
- **Keuangan**: Antrean Keuangan, Semua Pengajuan
- **QS**: Pemeriksaan QS, Daftar Pengajuan
- **Direksi**: Daftar Pengajuan, Rekap & Export

### 5.3 Penugasan & Scope Proyek (`src/lib/role.ts`)

- `CashFlowProjectAdmin`: many-to-many akun ↔ proyek untuk Admin Proyek. Penugasan dipilih berdasarkan **nama akun** di form Master.
- `CashFlowProjectMember`: anggota per proyek untuk slot `QS`, `KEUANGAN`, `DIREKSI` (maks. satu akun per role per proyek, `@@unique([projectId, accountId])`).
- `visibleProjectIds(account)`:
  - `SUPERADMIN` → `null` (tidak dibatasi)
  - `ADMIN_PROYEK` → daftar `projectIdsForAdmin`
  - Role lain → `projectIdsForMember`; jika kosong → `null` (role global boleh melihat semua proyek belum terisi)
- `assertProjectAccess(account, projectId)`:
  - `SUPERADMIN` → selalu lolos
  - `ADMIN_PROYEK` → **wajib** terdaftar di `CashFlowProjectAdmin` untuk proyek itu, jika tidak → `403`
  - Role lain → jika slot role proyek sudah terisi, akun **wajib** menjadi anggota slot tersebut, jika tidak → `403`; bila slot kosong, role global tetap diizinkan

---

## 6. Model Data (Prisma / PostgreSQL)

File: `prisma/schema.prisma`, provider `postgresql`, `url = env("DATABASE_URL")`.

### 6.1 Enum

| Enum | Nilai |
| --- | --- |
| `CashFlowStatus` | `DRAFT`, `MENUNGGU_KEUANGAN`, `DITOLAK_KEUANGAN`, `DIAJUKAN_QS`, `TIDAK_DISETUJUI_QS`, `DISETUJUI_QS`, `DISETUJUI_DIREKSI` |
| `CashFlowDecision` | `DISETUJUI`, `DITOLAK` |
| `TransferSource` | `SMEP`, `BU_LULUK`, `BU_REGINA`, `KANTOR` |
| `CashFlowRole` | `SUPERADMIN`, `ADMIN_PROYEK`, `KEUANGAN`, `QS`, `DIREKSI` |

### 6.2 Model

| Model | Kolom Utama | Relasi / Keterangan |
| --- | --- | --- |
| `CashFlowProject` | `id` (cuid), `name` (unique), `createdAt` | `submissions`, `members`, `admins` |
| `CashFlowAccount` | `id`, `name` (unique), `username` (unique), `passwordHash`, `role`, `active` (default true), `createdAt` | `sessions`, `members`, `adminOf`, `createdSubmissions` |
| `CashFlowSession` | `id`, `accountId`, `tokenHash` (unique), `expiresAt`, `createdAt` | `onDelete: Cascade` ke Account; token asli hanya di cookie httpOnly |
| `CashFlowProjectMember` | `projectId`, `accountId`, `role` | `@@unique([projectId, accountId])`; slot QS/Keuangan/Direksi |
| `CashFlowProjectAdmin` | `projectId`, `accountId` | `@@unique([projectId, accountId])`; banyak admin per proyek |
| `CashFlowSubmission` | `id`, `number` (String? @unique), `projectId`, `createdById`, `date` (`@db.Date`), `status` (default `DRAFT`), `qsNote` (default `""`), `createdAt`, `updatedAt` | `items`, `history`, `activityLog`; index pada `status`, `createdAt` |
| `CashFlowItem` | `id`, `submissionId`, `keterangan`, `nominal` (`Decimal @db.Decimal(18,2)`), `keputusan` (`CashFlowDecision?`), `sumberTransfer` (`TransferSource?`), `urutan` (Int default 0) | `onDelete: Cascade` |
| `CashFlowHistory` | `id`, `submissionId`, `text`, `at` | Riwayat untuk UI; `onDelete: Cascade` |
| `CashFlowCounter` | `id` (Int @id default 1), `seq` (Int default 0) | Penomoran atomik `AKP-000001…` |
| `CashFlowActivityLog` | `id`, `submissionId?`, `actorRole`, `actorId?`, `action`, `detail`, `at` | Pengganti `ActivityLog` aplikasi utama; ditulis dalam transaksi yang sama |

### 6.3 Penomoran Atomik (`allocateNumber` di `src/app/actions.ts`)

```sql
INSERT INTO "CashFlowCounter" (id, seq) VALUES (1, 0) ON CONFLICT (id) DO NOTHING;
UPDATE "CashFlowCounter" SET seq = seq + 1 WHERE id = 1 RETURNING seq;
```

Dijalankan di dalam `prisma.$transaction` yang sama dengan pembuatan submission, sehingga bebas race condition. Nomor diformat `formatNomor(seq)` → `AKP-` + 6 digit (`AKP-000001`). Draft tidak memanggil fungsi ini (`number = null`).

---

## 7. Mesin Logika Murni (`src/core/engine/alur-kas`)

File `alur-kas.ts` — tanpa dependency framework/DB. Fungsi & konstanta utama:

| Ekspor | Fungsi |
| --- | --- |
| `TRANSFER_SOURCES` | 4 label UI sumber transfer (urutan kanonik untuk tabel & CSV) |
| `SOURCE_BY_LABEL` / `LABEL_BY_SOURCE` | Konversi label UI ↔ enum Prisma |
| `STATUS_LABELS` | Peta enum status → label Bahasa Indonesia |
| `totalOf(items)` | `Decimal`: jumlah seluruh nominal |
| `approvedItems(items)` / `rejectedItems(items)` | Filter berdasarkan `keputusan` |
| `approvedTotal(items)` | `Decimal`: total baris disetujui |
| `subtotalsBySource(items)` | `Record<TransferSourceLabel, Decimal>`: subtotal per sumber (hanya baris disetujui; menerima baik label UI maupun kunci enum) |
| `financeOutcome(items)` | `"BELUM_ADA_KEPUTUSAN"` / `"DITOLAK_KEUANGAN"` / `"ADA_DISETUJUI"` |
| `newSubmissionSchema` | Zod: `projectId` wajib, `date` `yyyy-mm-dd`, minimal 1 item, `keterangan` non-kosong, `nominal` `Decimal > 0` |
| `financeReviewSchema` | Zod + `superRefine`: baris `DISETUJUI` wajib punya sumber valid dari `TRANSFER_SOURCES`; minimal 1 baris memiliki keputusan |
| `buildRekapCsv(rows)` | Susun CSV: header 8 kolom, delimiter `;`, semua nilai dikutip `"`, escape `"` → `""`, pemisah baris `\r\n` (BOM ditambah pemanggil) |
| `formatRupiah(v)` | `"Rp" + Intl.NumberFormat("id-ID")` dari pembulatan `Decimal.toFixed(0)` |
| `formatNomor(seq)` | `AKP-` + `padStart(6, "0")` |

Tipe: `ItemLike`, `ItemWithSource`, `TransferSourceLabel`, `NewSubmissionInput`, `RekapRow`.

---

## 8. Halaman, Server Actions & API

### 8.1 Rute Halaman (App Router)

| Rute | Akses | Fungsi |
| --- | --- | --- |
| `/` | Semua | Redirect ke `ROLE_HOME[role]` atau `/login` |
| `/login` | Publik | Form login + chip akun demo (klik mengisi username/password `demo1234`) |
| `/baru` | `ADMIN_PROYEK` | Form pengajuan baru: pilih proyek (hanya proyek penugasan), tanggal bebas, baris dinamis, total langsung via `decimal.js`, tombol "Ajukan ke Keuangan" / "Simpan Draft" |
| `/daftar` | Semua (terfilter `visibleProjectIds`) | Daftar pengajuan terbaru → terlama; filter status & proyek; kolom Total, Total Disetujui, Status; tombol "Approve ke Direksi" untuk `DISETUJUI_QS` bila role `DIREKSI` |
| `/daftar/[id]` | Semua (terfilter role) | Detail pengajuan: info proyek/tanggal/total, tabel baris, hasil cek Keuangan & panel `?hasil=1` dengan tombol "Ajukan ke QS", tombol "Approve ke Direksi", tombol "Edit (nanti)" (disabled), riwayat |
| `/qs` | `QS`, `SUPERADMIN` (mode lihat) | Antrean `DIAJUKAN_QS` |
| `/qs/[id]` | `QS`, `SUPERADMIN` (mode lihat) | Detail read-only hanya baris disetujui + subtotal per sumber; form catatan QS (≤500) + tombol "Setujui" / "Tidak Setujui" (hanya `QS`) |
| `/rekap` | `DIREKSI`, `SUPERADMIN` | Rekap `DISETUJUI_DIREKSI`, filter `from`/`to`, ringkasan per sumber, total keseluruhan, panel detail per pengajuan (`?detail=id`), tombol export |
| `/master` | `SUPERADMIN` | Daftar proyek + form tambah proyek & penugasan |
| `/master/[id]` | `SUPERADMIN` | Ubah nama/penugasan proyek + zona hapus (hanya bila 0 pengajuan) |
| `/master/akun` | `SUPERADMIN` | Daftar akun, aktif/nonaktifkan, reset password, buat akun baru |

### 8.2 Server Actions

**`src/app/actions.ts` (alur kas)**

| Action | Role | Guard Status | Output |
| --- | --- | --- | --- |
| `createSubmission(formData)` | `ADMIN_PROYEK` | — (baru) | Redirect `/daftar/{id}` (ajukan) atau `/daftar?msg=...` (draft) |
| `saveFinanceReview(formData)` | `KEUANGAN` | `MENUNGGU_KEUANGAN` | Redirect `/daftar/{id}?hasil=1` atau `/daftar/{id}?msg=...` (ditolak semua) |
| `forwardToQs(formData)` | `KEUANGAN` | `MENUNGGU_KEUANGAN` + ada baris disetujui | Redirect `/qs?msg=...` |
| `qsDecide(formData)` | `QS` | `DIAJUKAN_QS` | Redirect `/qs?msg=...` |
| `approveDireksi(formData)` | `DIREKSI` | `DISETUJUI_QS` | Redirect ke `next` (default `/daftar`) dengan `msg` / `error` |

**`src/app/login/actions.ts`**: `loginAction` (validasi Zod, `authenticate`, `createSession`, `safeNext`, redirect `ROLE_HOME`), `logoutAction` (`destroySession`, redirect `/login`).

**`src/app/master/actions.ts`**: `createProject`, `updateProject`, `deleteProject` (ditolak bila punya pengajuan), `createAccount`, `setAccountActive` (Superadmin tidak boleh dinonaktifkan; menonaktifkan mencabut sesi), `resetPassword` (min. 6 karakter; mencabut sesi lama). Semua `SUPERADMIN`, `syncAssignments` berjalan dalam satu transaksi.

### 8.3 API Route

**`GET /api/rekap/export`** (`src/app/api/rekap/export/route.ts`)

- `export const dynamic = "force-dynamic"`.
- Di luar middleware (`matcher` mengecualikan `api/rekap/export`), tetapi memeriksa langsung cookie: hanya `DIREKSI` & `SUPERADMIN`; selain itu `403 "Tidak diizinkan."`.
- Query opsional: `from`, `to` (filter `date >= from`, `date <= to`, format `yyyy-mm-dd`).
- Mengambil `CashFlowSubmission` status `DISETUJUI_DIREKSI`, `orderBy: createdAt desc`, `include: project, items`.
- Memetakan ke `RekapRow` (number, date via `toDateInputValue`, project name, `approvedTotal`, `subtotalsBySource`).
- Respons: `Content-Type: text/csv;charset=utf-8`, `Content-Disposition: attachment; filename="rekap-kas-disetujui-direksi.csv"`, isi diawali BOM UTF-8 (`\ufeff`) + `buildRekapCsv(rows)`.

Pola pesan pada UI: `?msg=` (sukses) dan `?error=` (gagal), dirender komponen `Messages` (`role="alert"` / `role="status"`).

---

## 9. Aturan Validasi & Penanganan Error

### 9.1 Validasi Input

- **Pengajuan baru** (`newSubmissionSchema`): proyek wajib dipilih & harus valid & admin punya akses; tanggal cocok `^\d{4}-\d{2}-\d{2}$`; minimal 1 baris; tiap keterangan wajib non-kosong setelah trim; tiap nominal `Decimal` finite dan `> 0`.
- **Hasil cek Keuangan** (`financeReviewSchema`): `itemId` wajib milik pengajuan tersebut; `keputusan` ∈ `DISETUJUI | DITOLAK | BELUM`; bila `DISETUJUI` maka `sumber` harus salah satu dari 4 label; minimal satu baris bukan `BELUM`; hasil `financeOutcome` tidak boleh `BELUM_ADA_KEPUTUSAN`. Baris `DITOLAK` / `BELUM` menyimpan `sumberTransfer = null`.
- **Catatan QS**: string trim, maksimal 500 karakter.
- **Akun**: nama & username unik, password minimal 6 karakter, role harus salah satu `ROLES`.
- **Proyek**: nama unik, maksimal 120 karakter; penghapusan ditolak bila sudah ada pengajuan.
- **Login**: username & password wajib; `safeNext` hanya menerima path internal diawali `/`, bukan `//`, bukan `/login`.

### 9.2 Error Handling (`src/lib/errors.ts`)

`AppError` membawa `status` HTTP; `toErrorResponse(err)` mengembalikan `{ status, message }` aman untuk pengguna (error tak dikenal → `500 "Terjadi kesalahan pada server. Silakan coba lagi."`). Helper:

| Helper | Status | Pesan Default |
| --- | --- | --- |
| `notFound()` | 404 | "Data tidak ditemukan." |
| `forbidden(msg)` | 403 | "Peran Anda tidak diizinkan melakukan aksi ini." |
| `conflict(msg)` | 409 | dipakaiguard status |
| `unprocessable(msg)` | 422 | validasi/domain |

Di Server Actions, `fail(err, back)` mengubah error menjadi redirect `?error=...`. `isRedirectError` memastikan `NEXT_REDIRECT` tidak pernah tertelan oleh `catch`. Error Zod dikonversi ke `unprocessable(err.issues[0].message)`.

---

## 10. Autentikasi & Keamanan

- **Password**: `scrypt` dengan salt acak 16 byte, key 64 byte, format `salt:hash` (hex); verifikasi memakai `timingSafeEqual`.
- **Sesi**: token acak `randomBytes(32).toString("base64url")`; **hanya hash SHA-256** yang disimpan di `CashFlowSession.tokenHash`; token asli ada di cookie `kbs_session` (`httpOnly`, `sameSite: lax`, `path: /`, `maxAge: 30 hari`).
- `getCurrentAccount()` menolak sesi kedaluwarsa atau akun nonaktif. Menonaktifkan akun/reset password langsung menghapus semua sesi akun tersebut.
- **Middleware** (`src/middleware.ts`): pada edge, bila cookie tidak ada → redirect `/login?next=<path>`; menginject header `x-pathname` untuk penandaan nav aktif. Matcher mengecualikan `_next/static`, `_next/image`, `favicon.ico`, dan `api/rekap/export`. Validasi penuh (hash, expiry, aktif, role) tetap di server component & server action.
- **RBAC ditegakkan di server**: `requireRole` (redirect `/login` bila belum login, `403` bila role salah), `requireAccount`, `assertProjectAccess`, `visibleProjectIds`. Tidak ada tombol tersembunyi yang menjadi satu-satunya pengaman.
- **Status guard** `requireStatus` mencegah transisi ilegal/duplikat (mis. approve dua kali → 409).
- **Transaksi atomik**: setiap mutasi + history + activity log berada dalam satu `prisma.$transaction`.
- **Isolasi modul**: tidak ada foreign key/model bersama dengan modul lain; tabel berawalan `CashFlow`.
- **Aman dari open redirect**: `safeNext` pada login; `next` pada `approveDireksi` dipaksa diawali `/`.

---

## 11. Rekap & Export CSV

Hanya pengajuan `DISETUJUI_DIREKSI` yang masuk rekap, difilter opsional oleh tanggal pengajuan (`from`, `to`). Baris yang ditolak Keuangan tidak ikut dihitung.

**Format file `rekap-kas-disetujui-direksi.csv`** (satu file global untuk semua pengajuan yang lolos filter tanggal):

- BOM UTF-8 (`\ufeff`) agar aman dibuka Excel Indonesia
- Delimiter `;`
- Setiap nilai dikutip `"` (escape `"` → `""`)
- Pemisah baris CRLF (`\r\n`)
- Satu baris per pengajuan; kolom:

| # | Kolom |
| --- | --- |
| 1 | Nomor Pengajuan |
| 2 | Tanggal Pengajuan (`yyyy-MM-dd`) |
| 3 | Proyek |
| 4 | Total Disetujui (`Decimal.toFixed(2)`) |
| 5 | Transfer by SMEP |
| 6 | Transfer by Bu Luluk |
| 7 | Transfer by Bu Regina |
| 8 | Transfer by Kantor |

Subtotal per sumber bernilai `0.00` bila tidak ada baris disetujui pada sumber tersebut. Di halaman `/rekap` juga tersedia panel **Detail** per pengajuan (rincian baris disetujui + subtotal sumber) dan tombol **Export Excel / PDF** yang saat ini masih **placeholder** (menampilkan pesan format belum didefinisikan).

---

## 12. Data Demo (Seed)

Perintah: `npm run db:seed` (`tsx prisma/seed.ts`). **Idempoten**: menghapus seluruh tabel `CashFlow*` dalam satu transaksi lalu mengisi ulang.

**Password demo semua akun: `demo1234`**

| Nama | Username | Role |
| --- | --- | --- |
| Super Admin | `superadmin` | SUPERADMIN |
| Andi Saputra | `andi` | ADMIN_PROYEK |
| Siti Rahma | `siti` | ADMIN_PROYEK |
| Budi Santoso | `budi` | KEUANGAN |
| Dewi Lestari | `dewi` | QS |
| Pak Agus Wijaya | `agus` | DIREKSI |

**2 proyek demo**: `Gedung A — Jakarta`, `Jembatan B — Bekasi`.
- Admin Proyek: `andi` & `siti` → Gedung A; `andi` → Jembatan B.
- Anggota default tiap proyek: `dewi` (QS), `budi` (KEUANGAN), `agus` (DIREKSI).

**5 pengajuan demo** (`AKP-000001` … `AKP-000005`, `CashFlowCounter.seq = 5`, tanggal = hari ini saat seed):

| Nomor | Proyek | Status | Isi Singkat |
| --- | --- | --- | --- |
| `AKP-000004` | Gedung A | `DISETUJUI_DIREKSI` | Sewa genset 7,5jt + BBM 2,5jt (SMEP), konsumsi 1,75jt (Bu Luluk), 900rb ditolak |
| `AKP-000003` | Jembatan B | `DIAJUKAN_QS` | Sewa bekisting 15jt (Bu Regina), tukang harian 4jt (Kantor) |
| `AKP-000002` | Gedung A | `MENUNGGU_KEUANGAN` | Material habis pakai 2,5jt, listrik sementara 600rb (belum dicek) |
| `AKP-000001` | Jembatan B | `MENUNGGU_KEUANGAN` | Sewa alat berat 20jt (SMEP, disetujui), klaim tanpa bukti 1jt (ditolak), solar 3jt (belum dicek) |
| `AKP-000005` | Gedung A | `DISETUJUI_QS` | Angkutan material 4,5jt (Kantor), sewa scaffolding 8jt (SMEP) — siap approve Direksi |

Dengan ini seluruh tahap (draft/ajukan, cek sebagian, tolak semua, QS, Direksi, rekap) dapat didemo tanpa mengulang dari nol.

---

## 13. Pengujian

Perintah: `npm run test` (Vitest), `npm run typecheck` (`tsc --noEmit`), `npm run build` (`prisma generate && next build`).

Unit test `src/core/engine/alur-kas/alur-kas.test.ts` mencakup:

1. **Turunan yang dihitung**: `totalOf` = `13250000.00`, `approvedTotal` = `11750000.00`, `subtotalsBySource` membedakan kunci enum (`SMEP`) maupun label UI (`Transfer by SMEP`) dan menghasilkan `0.00` untuk sumber tanpa baris.
2. **`financeOutcome`**: semua ditolak → `DITOLAK_KEUANGAN`; ada disetujui → `ADA_DISETUJUI`; tanpa keputusan → `BELUM_ADA_KEPUTUSAN`.
3. **CSV rekap & penomoran**: delimiter `;`, semua nilai dikutip, CRLF, urutan 8 kolom sesuai `TRANSFER_SOURCES`, dan `formatNomor(6) === "AKP-000006"`.

---

## 14. Konfigurasi, Instalasi & Deploy

### 14.1 Environment

File `.env.example` / `.env`:

```
# Lokal (Postgres dari docker compose diakses dari host):
DATABASE_URL="postgresql://kbs:kbs_dev_password@127.0.0.1:5433/kbs?schema=public"
# Di dalam Docker (service app): host `db` — diatur di docker-compose.yml
```

Port host DB `5433` dipilih karena `5432` dipakai PostgreSQL native Windows. Variabel Compose: `POSTGRES_DB` (`kbs`), `POSTGRES_USER` (`kbs`), `POSTGRES_PASSWORD` (`kbs_dev_password`), `POSTGRES_PORT` (`5433`), `APP_PORT` (`3000`).

### 14.2 Menjalankan Lokal

```bash
npm install                 # postinstall: prisma generate
docker compose up -d db     # mulai PostgreSQL 16
npm run db:push             # sinkronkan schema
npm run db:seed             # isi data demo
npm run dev                 # http://localhost:3000
```

Script lain: `npm run typecheck`, `npm run test`, `npm run build`, `npm run start`.

### 14.3 Docker

`Dockerfile` (multi-stage):
1. `deps` (`node:24-alpine`): salin `package.json`, `package-lock.json`, `prisma/`, jalankan `npm ci || npm install` (postinstall butuh schema).
2. `builder`: salin seluruh source, set `DATABASE_URL` placeholder untuk `prisma generate`, jalankan `npm run build`.
3. `runner`: `NODE_ENV=production`, salin `node_modules`, `.next`, `package.json`, `prisma`, `EXPOSE 3000`, `CMD ["npm", "run", "start"]`.

`docker-compose.yml`:
- `db`: `postgres:16-alpine`, volume `kbs_postgres_data`, healthcheck `pg_isready`.
- `app`: image `alkonusa/kbs:latest`, `depends_on: db: condition: service_healthy`, `DATABASE_URL` memakai host `db:5432`.

```bash
docker compose up -d --build
docker compose exec app npx prisma db push
docker compose exec app npm run db:seed
```

`.dockerignore`: `node_modules`, `.next`, `.env`, `.env.local`, `.git`, `mockup`, `promp_kbs.md`, `*.md`.
`.gitignore`: `node_modules/`, `.next/`, `.env`, `.env.local`, `*.log`, `next-env.d.ts`.

---

## 15. Desain UI & Aksesibilitas

- **Gaya**: Minimalism & Swiss Style, palet industrial slate + safety orange (`--color-primary:#64748B`, `--color-accent:#EA580C`), token di `:root` pada `src/app/globals.css`.
- **Status badge**: hijau untuk disetujui, merah untuk ditolak, kuning/amber untuk menunggu, abu-abu untuk draft. Baris ditolak diberi coretan (`tr.rejected`).
- **Kartu & tabel**: radius 14px, bayangan lembut, tabel responsif, toolbar filter rapi.
- **Aksesibilitas**: `lang="id"`, `:focus-visible` jelas (outline oranye), `min-height: 44px` pada kontrol interaktif, `aria-label` pada input dinamis, `role="alert"`/`role="status"` untuk pesan, `aria-live="polite"` pada total, `aria-current="page"` pada nav aktif, mendukung `prefers-reduced-motion`.
- **Responsif**: breakpoint 640px untuk form baris, `dl.kv`, grid akun demo, header & tabel.

---

## 16. Keputusan Terbuka & Batasan Saat Ini

Berdasarkan `promp_kbs.md` §13 dan implementasi saat ini:

1. **Peran kelima** sudah terisi sebagai `SUPERADMIN` untuk pengelolaan master proyek & akun; perlu dikonfirmasi apakah ini sesuai maksud spesifikasi awal.
2. **Direksi** saat ini hanya tombol "Approve ke Direksi" (satu klik). Apakah perlu tombol "Tidak Setujui", masih terbuka.
3. **Export Excel & PDF** masih placeholder; format nyata (`.xlsx` murni vs CSV berkedok Excel, templat PDF) dan cakupan (per pengajuan vs global) belum ditetapkan. Export CSV global sudah berfungsi penuh.
4. **Tombol Edit** pada detail pengajuan & QS masih `disabled` ("Edit (nanti)"). Perilaku edit (status awal, perubahan nomor/riwayat, apakah mengulang dari Keuangan) belum diputuskan.
5. **Draft**: admin dapat menyimpan draft tanpa nomor; apakah draft boleh diedit/dihapus dan apakah satu proyek boleh punya banyak draft, belum diputuskan.
6. **Notifikasi antar-tahap** belum ada; QS berhubungan dengan Admin via WA secara manual.
7. **Superadmin** dapat melihat seluruh data & rekap, tetapi tidak dapat mengambil keputusan alur (akses mutasi alur dikunci Keuangan/QS/Direksi/Admin Proyek).

---

*Dokumen ini dibuat dari pembacaan langsung seluruh kode sumber di `E:\KBS` (Prisma schema, engine, lib, middleware, server actions, halaman, seed, test, Dockerfile/Compose, dan `promp_kbs.md`).*
