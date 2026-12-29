# Prompt / Spesifikasi Sistem — Modul Kas Proyek Mingguan (KBS)

> Dokumen ini adalah _prompt pengembangan_ sekaligus spesifikasi lengkap untuk modul **Kas Proyek Mingguan**.
> Referensi visual dan perilaku: `mockup/alur-kas.html` (mockup HTML murni, data di `localStorage`).
> Dokumen pendamping yang sudah ada: `KBS.md` (prinsip isolasi modul).

## Stack Software

1. Next Js typescript
2. database Postgresql
3. docker image + compose
4. tambahan library UI, angka, security
5.

---

## 1. Tujuan Modul

Modul Kas Proyek Mingguan menangani pengajuan kas proyek oleh Admin Proyek, pemeriksaan oleh Keuangan, pemeriksaan oleh QS, persetujuan terakhir oleh Direksi, dan rekap hasil persetujuan yang dapat diekspor ke CSV.

Modul ini **berdiri sendiri** (_standalone_). Dilarang membaca, menulis, atau berelasi dengan PO, `PoPaymentTerm`, budget, Cash In, Cash Out, dan Snapshot. Nama proyek di modul ini adalah master proyek modul sendiri. Yang boleh dipakai bersama hanya infrastruktur aplikasi: auth, RBAC, `ActivityLog`, `toErrorResponse`, dan komponen UI. Di implementasi produksi, tabel baru modul ini berawalan `CashFlow` dan logika murni berada di `src/core/engine/alur-kas/`.

## 2. Status Mockup Saat Ini

- File: `mockup/alur-kas.html`, satu file HTML/CSS/JS tanpa build step.
- Penyimpanan: `localStorage` dengan key `alurKasMockup.v3`.
- **Tanpa RBAC.** Semua halaman dapat dibuka satu orang sebagai penanda jalannya alur: Admin Proyek, Keuangan, QS, dan Direksi adalah _peran halaman_, bukan sesi login. Switch user sengaja tidak dibuat.
- Tombol **Edit** oleh Admin Proyek dan tombol **Export Excel / PDF** adalah placeholder (non-aktif / hanya pesan), belum berfungsi.
- Nominal di mockup adalah angka, bukan `decimal.js`. Aturan uang produksi (wajib `decimal.js`) berlaku saat implementasi nyata, bukan di mockup ini.

## 3. Pengguna (Peran)

| Peran        | Tugas dalam alur                                                                                                                                           |
| ------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Admin Proyek | Membuat pengajuan kas mingguan per proyek miliknya, mengisi baris keterangan + nominal, mengajukan ke Keuangan.                                            |
| Keuangan     | Memeriksa setiap baris: menyetujui (dengan memilih keterangan transfer) atau menolak. Hasil cek yang disetujui diajukan ke QS.                             |
| QS           | Memeriksa read-only hasil cek Keuangan. Menyetujui atau tidak menyetujui pengajuan secara keseluruhan. Koreksi detail disampaikan di luar sistem (via WA). |
| Direksi      | Memberikan approve terakhir. Pengajuan disetujui Direksi menjadi satu-satunya isi rekap.                                                                   |
| Peran kelima | **Belum didefinisikan** (total pengguna disebut 5, baru 4 terpetakan). Jangan diasumsikan; perlu keputusan sebelum implementasi RBAC.                      |

## 4. Alur Status (State Machine)

```
                 ┌─────────────────────────────────────────────┐
                 │                                             │
   (baru) ──► DRAFT ──Ajukan──► MENUNGGU_KEUANGAN ──Simpan──► DIAJUKAN_QS
                                  │    (semua baris ditolak)      │
                                  ▼                               ├─Tidak Setujui─► TIDAK_DISETUJUI_QS (akhir)
                            DITOLAK_KEUANGAN (akhir)              │
                                                                    └─Setujui─► DISETUJUI_QS
                                                                                    │ Approve ke Direksi
                                                                                    ▼
                                                                              DISETUJUI_DIREKSI (akhir, masuk rekap)
```

| Status               | Label UI                        | Arti                                                                                 | Langkah berikutnya                                                             |
| -------------------- | ------------------------------- | ------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------ |
| `DRAFT`              | Draft                           | Dibuat admin, belum bernomor, belum terkirim.                                        | Admin mengajukan ke Keuangan.                                                  |
| `MENUNGGU_KEUANGAN`  | Menunggu Keuangan               | Terkirim ke Keuangan, sedang/sudah sebagian dicek per baris.                         | Keuangan menyimpan hasil cek → ke QS, atau semua ditolak → `DITOLAK_KEUANGAN`. |
| `DITOLAK_KEUANGAN`   | Ditolak Keuangan                | Seluruh baris ditolak Keuangan. Akhir.                                               | —                                                                              |
| `DIAJUKAN_QS`        | Di QS — Menunggu Persetujuan    | Hasil cek Keuangan (baris disetujui saja) diteruskan ke QS. Terkunci untuk Keuangan. | QS menyetujui / tidak menyetujui.                                              |
| `TIDAK_DISETUJUI_QS` | Tidak Disetujui QS              | QS tidak menyetujui pengajuan. Akhir.                                                | Koreksi disampaikan via WA, di luar sistem.                                    |
| `DISETUJUI_QS`       | Disetujui QS — Menunggu Direksi | QS menyetujui. Belum masuk rekap.                                                    | Direksi meng-approve dari Daftar Pengajuan.                                    |
| `DISETUJUI_DIREKSI`  | Disetujui Direksi               | Approve terakhir. Satu-satunya status yang masuk rekap.                              | Muncul di Rekap; dapat diekspor.                                               |

Keputusan per baris oleh Keuangan adalah status mini di level item: `null` (belum dicek), `DISETUJUI`, `DITOLAK` (badge **Ditolak**, baris dicoret di tampilan dan dikeluarkan dari semua tahap berikutnya).

## 5. Domain & Data

### 5.1 Sumber Transfer (enum tetap, 4 nilai)

Dipilih **per baris** oleh Keuangan saat menyetujui baris:

1. `Transfer by SMEP`
2. `Transfer by Bu Luluk`
3. `Transfer by Bu Regina`
4. `Transfer by Kantor` (label baru dibanding dokumen awal; selalu tampil sebagai opsi)

### 5.2 Entitas `CashFlowSubmission` (Pengajuan Kas)

- `id`, `number` (`AKP-000001`, terbit saat pengajuan diajukan; draft belum bernomor)
- `projectId` + nama proyek (master modul sendiri)
- `date`: tanggal pengajuan. Diisi bebas oleh admin — tidak ada validasi rentang minggu, cutoff, atau jadwal transfer. Konsep "per minggu" hanya berarti satu pengajuan berisi rincian satu minggu yang ditentukan admin sendiri.
- `status` (lihat §4), `createdAt` (dasar pengurutan daftar: terbaru → terlama)
- `qsNote`: catatan opsional QS yang dicatat dalam riwayat (koreksi rinci tetap via WA)
- `history[]`: `{ at, text }` — jejak setiap perpindahan status

### 5.3 Entitas `CashFlowItem` (Baris Pengajuan)

- `id`, `keterangan` (wajib), `nominal` (Rp, > 0)
- `keputusan`: `null` | `DISETUJUI` | `DITOLAK` (diisi Keuangan)
- `sumberTransfer`: salah satu dari 4 nilai §5.1; wajib terisi bila baris disetujui, dikosongkan bila ditolak

### 5.4 Turunan yang dihitung (tidak disimpan sebagai sumber kebenaran)

- Total pengajuan = jumlah semua baris
- Total disetujui = jumlah baris berkeputusan `DISETUJUI`
- Subtotal per sumber transfer = jumlah baris disetujui per nilai §5.1

## 6. Halaman & Perilaku

### 6.1 Tab "Pengajuan Baru" (Admin Proyek)

- Header: dropdown Proyek + input Tanggal Pengajuan.
- Tabel input dinamis: baris Keterangan + Nominal, tombol tambah/hapus baris.
- Summary total di bawah tabel, terhitung langsung saat mengetik.
- Tombol **Ajukan ke Keuangan** (membuat pengajuan bernomor, status `MENUNGGU_KEUANGAN`) dan **Simpan Draft**.
- Validasi: proyek terpilih, tanggal terisi, minimal satu baris, setiap keterangan terisi, setiap nominal > 0.

### 6.2 Tab "Daftar Pengajuan Proyek"

- Tabel semua pengajuan, urut `createdAt` terbaru → terlama. Kolom: Nomor, Tanggal Pengajuan, Proyek, Total, Total Disetujui, Status (badge), Aksi.
- Filter status dan proyek.
- Klik nomor membuka **Detail Pengajuan** sesuai peran tahapnya (§6.3–§6.5).
- Baris berstatus `DISETUJUI_QS` menampilkan tombol **Approve ke Direksi** (§7).

### 6.3 Detail — Mode Keuangan (status `MENUNGGU_KEUANGAN`)

- Tabel baris berisi: Keterangan, Nominal, Status baris (badge Belum Dicek / Disetujui / Ditolak), dropdown **Keterangan Transfer** (4 opsi §5.1), tombol **Setujui** dan **Tolak** per baris.
- Menyetujui baris tanpa memilih keterangan transfer → ditolak dengan pesan kesalahan. Baris boleh diubah keputusannya kembali sebelum disimpan.
- Tombol **Simpan Hasil Pengecekan** aktif setelah ada keputusan. Dampaknya:
  - Ada baris disetujui → panel "Hasil Pengecekan Keuangan" muncul: hanya baris yang disetujui, subtotal per sumber, total yang akan diajukan ke QS, jumlah baris ditolak. Tombol **Ajukan ke QS** meneruskan pengajuan (status `DIAJUKAN_QS`). Tombol **Kembali Periksa** menutup panel tanpa mengubah keputusan.
  - Semua baris ditolak → pengajuan berstatus `DITOLAK_KEUANGAN` (akhir), tidak lanjut ke QS.

### 6.4 Tab "Pemeriksaan QS" (status `DIAJUKAN_QS`, read-only)

- Daftar khusus pengajuan di antrean QS, terurut terbaru → terlama.
- Detail bersifat **read-only**: tidak ada input yang dapat diubah, termasuk oleh Keuangan. Sejak status ini, Keuangan tidak dapat mengedit lagi.
- QS mengisi catatan opsional lalu menekan **Setujui** (→ `DISETUJUI_QS`) atau **Tidak Setujui** (→ `TIDAK_DISETUJUI_QS`). Catatan ikut tercatat di riwayat bila diisi.
- Koreksi rinci oleh QS disampaikan ke admin **di luar sistem, via WhatsApp** — bukan fitur komentar sistem.
- Tombol **Edit (nanti)** tampil non-aktif: rencananya tombol inilah satu-satunya jalan admin membuka kembali pengajuan yang sedang di QS. Belum diimplementasikan.

### 6.5 Detail — Mode Read-Only (status lain)

- Isi pengajuan tampil apa adanya. Bila status `DISETUJUI_QS`, tersedia tombol **Approve ke Direksi** (§7) di samping tombol Edit (nanti).
- Daftar riwayat selalu tampil di bawah tabel detail.

### 6.6 Tab "Rekap Pengajuan & Export"

- Isi rekap: **hanya** pengajuan berstatus `DISETUJUI_DIREKSI`, satu baris per pengajuan, urut terbaru → terlama.
- Kolom: Nomor Pengajuan, Tanggal Pengajuan, Proyek, Total Disetujui, Ringkasan per Sumber (subtotal SMEP / Bu Luluk / Bu Regina / Kantor untuk pengajuan itu), Aksi.
- Filter rentang tanggal pengajuan (Dari/Sampai) berlaku untuk tabel dan export.
- Tombol per baris:
  - **Detail** — membuka panel rincian pengajuan: tabel baris yang disetujui (Keterangan, Keterangan Transfer, Nominal), subtotal per sumber, total pengajuan. Baris ditolak Keuangan tidak tampil sebagai isi rekap (hanya disebut jumlahnya bila ada).
  - **Excel** / **PDF** — **placeholder mockup**: klik hanya menampilkan pesan "belum tersedia". Tidak ada file yang dihasilkan.
- Tombol global **Export CSV (.csv)** — berfungsi nyata (lihat §8).
- Total keseluruhan rekap terfilter ditampilkan di bawah tabel.

## 7. Approve Direksi

- Satu klik **Approve ke Direksi** pada pengajuan berstatus `DISETUJUI_QS` (tersedia di Daftar Pengajuan dan di detail read-only-nya) mengubah status menjadi `DISETUJUI_DIREKSI` dan mencatat riwayat "Disetujui Direksi — masuk rekap".
- Tidak ada tombol tolak Direksi, tidak ada nominal berbeda, dan tidak ada tahap transfer/bukti transfer/email setelahnya. **Selesai di sini.**
- **Asumsi yang harus dikonfirmasi** di pengembangan nyata: satu klik memang berarti Direksi menyetujui (bukan "ajukan ke Direksi" lalu Direksi memutuskan terpisah dengan sesi berbeda).

## 8. Format Export CSV

- Satu file untuk semua pengajuan `DISETUJUI_DIREKSI` yang lolos filter tanggal: `rekap-kas-disetujui-direksi.csv`.
- Encoding BOM UTF-8, delimiter `;`, setiap nilai dikutip `"`, baris dipisah CRLF (aman dibuka Excel Indonesia).
- Kolom: `Nomor Pengajuan | Tanggal Pengajuan | Proyek | Total Disetujui | Transfer by SMEP | Transfer by Bu Luluk | Transfer by Bu Regina | Transfer by Kantor` — satu baris per pengajuan, isinya subtotal per sumber (0 bila tidak ada).
- Export Excel/PDF belum didefinisikan formatnya (placeholder). Keputusan format (`.xlsx` murni vs CSV berkedok Excel, templat PDF) adalah pekerjaan implementasi.

## 9. Aturan Bisnis (Ringkasan Mengikat)

1. Satu pengajuan = rincian pengeluaran satu minggu untuk satu proyek; tanggalnya bebas ditentukan admin.
2. Keterangan transfer dipilih **per baris**, hanya saat Keuangan menyetujui baris itu.
3. Keputusan Keuangan bersifat **per baris** (Setujui/Tolak). Baris ditolak ber-badge, dicoret, dan gugur dari QS, Direksi, dan rekap.
4. Pengajuan diteruskan ke QS hanya berisi baris yang disetujui Keuangan.
5. Setelah diajukan ke QS, pengajuan terkunci untuk Keuangan; QS read-only. Satu-satunya pengecualian yang direncanakan adalah tombol Edit admin (nanti).
6. QS memutuskan **per pengajuan** (Setujui / Tidak Setujui), bukan per baris. Koreksi lewat WA di luar sistem.
7. Rekap hanya memuat pengajuan `DISETUJUI_DIREKSI`. Disetujui QS saja **tidak** cukup.
8. Tidak ada alur lanjutan sesudah Direksi: tidak ada transfer, bukti transfer, email, jadwal Selasa, top-up saldo, BKK/Bon, atau scan dokumen (semuanya memang dihapus dari versi mockup sebelumnya).

## 10. Data Demo (Seed)

Key `localStorage` baru (`v3`) men-seed 5 pengajuan agar semua tahap dapat didemo tanpa mengulang dari nol:

| Nomor        | Status                          | Isi ringkas                                                                |
| ------------ | ------------------------------- | -------------------------------------------------------------------------- |
| `AKP-000005` | Disetujui QS — Menunggu Direksi | 2 baris disetujui (Kantor, SMEP) — siap tombol Approve ke Direksi.         |
| `AKP-000004` | Disetujui Direksi               | 3 baris disetujui (SMEP ×2, Bu Luluk) + 1 baris ditolak — isi rekap & CSV. |
| `AKP-000003` | Di QS                           | 2 baris disetujui Keuangan (Bu Regina, Kantor) — antrean QS.               |
| `AKP-000002` | Menunggu Keuangan               | 2 baris belum dicek.                                                       |
| `AKP-000001` | Menunggu Keuangan               | 1 disetujui (SMEP), 1 ditolak, 1 belum dicek — contoh cek sebagian.        |

Proyek demo: `Gedung A — Jakarta`, `Jembatan B — Bekasi`. Tombol **Reset Data Demo** mengembalikan seed.

## 11. Skenario Uji Penerimaan (Demo Script)

1. Di Pengajuan Baru: tambah 2 baris, pastikan summary berubah; ajukan → nomor terbit, status Menunggu Keuangan di Daftar (paling atas).
2. Di Daftar: buka detailnya (mode Keuangan). Coba Setujui baris tanpa sumber transfer → error. Pilih sumber, Setujui satu baris, Tolak baris lain → badge & coretan sesuai.
3. Simpan Hasil Pengecekan → panel hanya berisi baris disetujui + subtotal per sumber. Ajukan ke QS.
4. Buka tab QS: pengajuan muncul; pastikan tidak ada yang dapat diedit; isi catatan lalu Setujui → status Disetujui QS — Menunggu Direksi.
5. Kembali ke Daftar: klik **Approve ke Direksi** → status Disetujui Direksi.
6. Buka Rekap: pengajuan tampil per baris rekap dengan proyek & tanggal; klik Detail → rincian baris; klik Excel/PDF → pesan placeholder; klik Export CSV → file terunduh, isinya mengikuti filter tanggal.
7. Uji batas: pengajuan yang semua barisnya ditolak Keuangan berakhir `DITOLAK_KEUANGAN` dan tidak pernah muncul di QS maupun rekap.

## 12. Catatan Implementasi Produksi (Di Luar Mockup)

Bagian ini bukan perilaku mockup, melainkan pagar yang wajib dipatuhi saat modul ini dibangun di aplikasi utama (lihat `AGENTS.md` & `KBS.md`):

- Stack aplikasi: Next.js App Router, TypeScript `strict`, PostgreSQL + Prisma v6, `zod`, `vitest`.
- Uang wajib `decimal.js` (dilarang `number` JS untuk kalkulasi nominal). Tanggal wajib `date-fns`.
- Logika murni di `src/core/engine/alur-kas/` tanpa impor `react`/`next`/`@prisma/client`; tabel baru berawalan `CashFlow`; modul terisolasi penuh dari PO/budget/Cash In/Cash Out/Snapshot.
- RBAC ditegakkan di server (Admin Proyek hanya proyeknya sendiri; Keuangan hanya pada status yang benar; QS read-only; Direksi hanya `Approve ke Direksi`), semua mutasi dalam transaksi + `ActivityLog`, error via `toErrorResponse` (403/404/409/422 sesuai kasus), UI Bahasa Indonesia.
- Nomor pengajuan harus unik dan aman dari race condition (penomoran di mockup sekadar counter lokal — tidak boleh ditiru apa adanya).

## 13. Keputusan yang Masih Terbuka

1. Peran kelima (§3) apa dan aksesnya apa.
2. Apakah Direksi perlu tombol Tidak Setujui, atau approve satu klik cukup (§7).
3. Format nyata Export Excel dan PDF (§8), dan apakah per pengajuan atau global.
4. Perilaku tombol Edit admin (nanti): membuka di status apa, apakah nomor/riwayat berubah, dan apakah pengajuan harus mengulang alur dari Keuangan.
5. Apakah draft boleh diedit/dihapus admin, dan apakah satu proyek boleh memiliki banyak draft.
6. Notifikasi antar-tahap (saat ini tidak ada; QS berhubungan via WA secara manual).

## 14. Prompt Pengembangan (Siap Tempel)

> Bangun modul **Kas Proyek Mingguan (KBS)** sesuai `promp_kbs.md` dan `mockup/alur-kas.html`. Modul berdiri sendiri: tabel berawalan `CashFlow`, logika murni di `src/core/engine/alur-kas/`, tanpa relasi ke PO, `PoPaymentTerm`, budget, Cash In, Cash Out, dan Snapshot. Alur status: `DRAFT → MENUNGGU_KEUANGAN → DIAJUKAN_QS → DISETUJUI_QS → DISETUJUI_DIREKSI`, dengan cabang akhir `DITOLAK_KEUANGAN` (semua baris ditolak Keuangan) dan `TIDAK_DISETUJUI_QS`. Admin Proyek membuat pengajuan mingguan berisi baris keterangan + nominal dengan tanggal bebas. Keuangan menyetujui/menolak **per baris** dan wajib memilih keterangan transfer per baris disetujui (`Transfer by SMEP`, `Transfer by Bu Luluk`, `Transfer by Bu Regina`, `Transfer by Kantor`); baris ditolak ber-badge dan gugur. Baris yang disetujui diteruskan ke QS; QS read-only dan memutuskan per pengajuan. Direksi meng-approve pengajuan `DISETUJUI_QS` dari daftar menjadi `DISETUJUI_DIREKSI`. Rekap hanya untuk `DISETUJUI_DIREKSI`, satu baris per pengajuan (nomor, tanggal, proyek, total, subtotal per sumber), dengan detail baris per pengajuan dan export CSV (delimiter `;`, BOM). Export Excel/PDF dan tombol Edit admin direncanakan menyusul. Terapkan standar proyek: `decimal.js` untuk uang, `date-fns`, RBAC + guard status di server, `ActivityLog` dalam transaksi yang sama, `toErrorResponse`, UI Bahasa Indonesia.
