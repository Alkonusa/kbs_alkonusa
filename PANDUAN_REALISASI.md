# Panduan Lengkap Modul Realisasi (Laporan Keuangan)
### Panduan langkah-demi-langkah — bahasa sederhana, untuk semua pengguna

> Dokumen ini menjelaskan **cara memakai modul Realisasi** di aplikasi KBS (Kas Proyek Mingguan).
> Dibaca oleh semua role: **Superadmin, Admin Proyek, Keuangan, QS, PM, dan Direksi**.
> Tidak perlu latar belakang IT. Ikuti saja urutan klik-nya.
>
> **Penting:** Modul Realisasi **tidak memakai upload file**. Lampiran bon dan scan ACC **ditunda** (belum ada di sistem). Jangan khawatir bila tidak menemukan tombol upload — memang belum ada.

---

## Daftar Isi

1. [Apa itu Modul Realisasi? (dalam bahasa sehari-hari)](#1-apa-itu-modul-realisasi-dalam-bahasa-sehari-hari)
2. [Istilah yang Dipakai di Sistem](#2-istilah-yang-dipakai-di-sistem)
3. [Siapa Boleh Apa? (Per Role)](#3-siapa-boleh-apa-per-role)
4. [Persiapan: Login](#4-persiapan-login)
5. [Langkah 1 — Superadmin: Tetapkan Perusahaan pada Proyek](#5-langkah-1--superadmin-tetapkan-perusahaan-pada-proyek)
6. [Langkah 2 — Keuangan: Membuat Periode Realisasi](#6-langkah-2--keuangan-membuat-periode-realisasi)
7. [Langkah 3 — Keuangan: Mengisi Saldo Awal](#7-langkah-3--keuangan-mengisi-saldo-awal)
8. [Langkah 4 — Admin Proyek: Menginput Biaya Realisasi](#8-langkah-4--admin-proyek-menginput-biaya-realisasi)
9. [Langkah 5 — Keuangan: Mengoreksi Baris (Disetujui / Ditolak)](#9-langkah-5--keuangan-mengoreksi-baris-disetujui--ditolak)
10. [Langkah 6 — Keuangan: Menandai "Ditransfer"](#10-langkah-6--keuangan-menandai-ditransfer)
11. [Langkah 7 — Keuangan: Potongan Otomatis pada Pengajuan Berikutnya](#11-langkah-7--keuangan-potongan-otomatis-pada-pengajuan-berikutnya)
12. [Langkah 8 — Keuangan/Direksi: Mengunci Periode](#12-langkah-8--keuangandireksi-mengunci-periode)
13. [Melihat Kartu KBS (Saldo Berjalan)](#13-melihat-kartu-kbs-saldo-berjalan)
14. [Export Excel BKK (Laporan Keuangan)](#14-export-excel-bkk-laporan-keuangan)
15. [Contoh Hitungan Nyata (Wajib Dipahami)](#15-contoh-hitungan-nyata-wajib-dipahami)
16. [Checklist Cepat per Role](#16-checklist-cepat-per-role)
17. [Bila Muncul Pesan Error — Apa Artinya dan Apa yang Harus Dilakukan](#17-bila-muncul-pesan-error--apa-artinya-dan-apa-yang-harus-dilakukan)
18. [Pertanyaan Umum (FAQ)](#18-pertanyaan-umum-faq)

---

## 1. Apa itu Modul Realisasi? (dalam bahasa sehari-hari)

Bayangkan **satu dompet kas per proyek** yang ada di lapangan.

- **Uang masuk** ke dompet: dari pengajuan kas yang sudah disetujui Direksi dan benar-benar **ditransfer** (oleh SMEP, Bu Luluk, atau Bu Regina/Kantor).
- **Uang keluar** dari dompet: biaya-biaya nyata di lapangan (material, sewa alat, konsumsi, dan lain-lain) — inilah yang disebut **Realisasi**.
- **Sisa saldo**: uang yang masih ada di dompet setelah uang keluar. Sisa ini **otomatis** menjadi pengurang (potongan) pada pengajuan kas berikutnya, supaya uang yang sama tidak diminta dua kali.
- **Kartu KBS**: buku catatan dompet itu — tanggal, keterangan, uang masuk (Debet), uang keluar (Kredit), dan saldo terakhir setelah tiap baris.
- **Export Excel BKK**: unduhan laporan keuangan dalam format Excel, **satu sheet per perusahaan**, isinya dikelompokkan per proyek. Ini untuk dibagikan/dicetak/diperiksa di luar sistem.

Alur besarnya begini:

```
Pengajuan disetujui Direksi
        │
        ▼
Keuangan menandai "Ditransfer" (tanggal + nominal setelah potongan)
        │
        ▼
Admin menginput biaya nyata (Realisasi) ──► Keuangan mengoreksi (setujui/tolak)
        │
        ▼
Sisa saldo terhitung otomatis ──► menjadi potongan pengajuan berikutnya
        │
        ▼
Kartu KBS & Export Excel BKK memperlihatkan seluruhnya
```

## 2. Istilah yang Dipakai di Sistem

| Istilah di layar | Artinya |
|---|---|
| **Periode** | Rentang tanggal mulai sampai selesai (mis. 1 Januari – 31 Januari). Satu proyek bisa punya banyak periode, bergantian waktunya (tidak boleh tumpang tindih). |
| **Perusahaan** | Perusahaan pemilik proyek. Pilihannya tetap 4: **Interkon, Servo, Inti, PSA Dasa**. Ditetapkan Superadmin lewat Master Proyek. |
| **PRY** | Singkatan proyek pada Export Excel BKK (kolom pertama). Isinya nama proyek. |
| **Saldo Awal** | Uang yang sudah ada di dompet **sebelum** periode dimulai. Periode pertama proyek diisi manual oleh Keuangan. Periode berikutnya **otomatis** memakai sisa saldo periode sebelumnya (boleh dikoreksi manual bila ada selisih). |
| **Transfer / Pengirim** | Uang masuk pengajuan. Pengirimnya hanya 3: **SMEP**, **Bu Luluk**, **Bu Regina (= Kantor)**. "Bu Regina (= Kantor)" artinya transfer lama "Bu Regina" dan "Kantor" **digabung jadi satu**. |
| **Ditransfer** | Status bahwa uang **benar-benar sudah dikirim**. Ditandai manual oleh Keuangan, lengkap dengan **tanggal** dan **nominal setelah potongan**. Belum ditandai = belum dihitung sebagai uang masuk. |
| **Nominal Sebelum Potongan** | Jumlah yang disetujui pada pengajuan (sebelum dipotong sisa saldo). |
| **Nominal Setelah Potongan** | Jumlah yang benar-benar diterima setelah dikurangi potongan sisa saldo. Inilah yang dihitung masuk ke dompet bila ditandai Ditransfer. |
| **Realisasi** | Biaya nyata yang sudah dikeluarkan. Diinput Admin Proyek, lalu dikoreksi Keuangan. |
| **Diajukan** | Nominal yang diinput Admin (biaya menurut Admin). |
| **Disetujui** | Nominal final menurut Keuangan setelah dikoreksi. Yang dipakai untuk menghitung sisa saldo adalah angka **Disetujui**, bukan Diajukan. |
| **Catatan Koreksi** | Penjelasan Keuangan. **Wajib diisi** bila nominal diubah atau baris ditolak. |
| **Kode Akun** | Kode pengelompokan biaya (teks bebas, contoh: `501`). Diisi Admin sebagai teks biasa — belum ada daftar pilihan. |
| **Sisa Saldo** | Saldo Awal + Transfer Ditransfer − Realisasi Disetujui. Tidak boleh negatif. |
| **Potongan** | Bagian dari pengajuan berikutnya yang **tidak perlu dibayar** karena sudah ada sisa saldo. Dihitung otomatis, bukan diketik manual. |
| **Kartu KBS** | Buku catatan saldo berjalan per proyek: Tanggal, Keterangan, Debet (masuk), Kredit (keluar), Saldo. |
| **BKK** | Nama laporan/export-nya (Laporan Keuangan). **Bukan** nomor yang diinput Admin — modul ini memang tanpa nomor BKK. |
| **Terkunci / Kunci Periode** | Periode selesai dan tidak bisa diubah lagi. Hanya Keuangan/Direksi yang mengunci. |

## 3. Siapa Boleh Apa? (Per Role)

| Kegiatan | Superadmin | Admin Proyek | Keuangan | QS | PM (Project Manager) | Direksi |
|---|---|---|---|---|---|---|
| Login & melihat Realisasi proyeknya | ✅ semua proyek | ✅ proyeknya saja | ✅ proyeknya/global | ✅ lihat saja | ✅ lihat saja | ✅ lihat saja |
| Tetapkan perusahaan pada proyek (Master) | ✅ | ❌ | ❌ | ❌ | ❌ | ❌ |
| Buat periode baru | ✅ | ❌ | ✅ | ❌ | ❌ | ❌ |
| Isi/koreksi Saldo Awal | ✅ | ❌ | ✅ | ❌ | ❌ | ❌ |
| Input baris Realisasi (tanggal, kode akun, uraian, nominal) | ✅ | ✅ proyeknya | ❌ | ❌ | ❌ | ❌ |
| Koreksi baris: nominal disetujui + catatan, Setujui/Tolak | ❌ | ❌ | ✅ | ❌ | ❌ | ❌ |
| Menandai "Ditransfer" (+ tanggal, nominal setelah potongan) | ❌ | ❌ | ✅ | ❌ | ❌ | ❌ |
| Tambah transfer manual (data awal) | ❌ | ❌ | ✅ | ❌ | ❌ | ❌ |
| Simpan potongan pada pengajuan | ❌ | ❌ | ✅ (otomatis dari sisa saldo) | ❌ | ❌ | ❌ |
| Kunci periode | ✅ | ❌ | ✅ | ❌ | ❌ | ✅ |
| Export Excel BKK | ✅ | ✅ proyeknya | ✅ | ✅ lihat | ✅ lihat | ✅ |

**Aturan penting untuk semua role:**
- Anda hanya bisa membuka proyek tempat Anda ditugaskan. Bila membuka proyek lain, sistem akan menolak (pesan 403).
- Menu **Realisasi** ada di bilah navigasi atas untuk semua role yang sudah login.
- Tidak ada tombol upload berkas di modul ini (lampiran bon & scan ACC ditunda).

## 4. Persiapan: Login

1. Buka alamat aplikasi KBS di browser.
2. Bila diarahkan ke halaman **Login**, masukkan **Username** dan **Password** Anda.
3. Klik **Masuk**. Anda akan diarahkan ke halaman awal sesuai role Anda.
4. Untuk membuka Realisasi: klik menu **Realisasi** di bagian atas layar.
5. Untuk keluar: klik **Keluar** di kanan atas.

> Lupa password? Hubungi **Superadmin** untuk reset password. Jangan membagikan password ke orang lain.

## 5. Langkah 1 — Superadmin: Tetapkan Perusahaan pada Proyek

*Tanpa langkah ini, proyek tidak muncul pada Export Excel BKK per perusahaan.*

1. Login sebagai **Superadmin**.
2. Klik **Master Proyek**.
3. Pada daftar proyek, klik proyek yang mau ditetapkan perusahaannya (klik nama proyek / tombol ubah pada barisnya). Halaman **Ubah Proyek** terbuka.
4. Pada isian **Nama Proyek**, biarkan apa adanya (jangan diubah kecuali memang mau mengganti nama).
5. Pada isian **Perusahaan**, pilih salah satu: **Interkon**, **Servo**, **Inti**, atau **PSA Dasa**.
   - Bila tidak dipilih, proyek dianggap "belum ditetapkan" dan tidak masuk sheet perusahaan mana pun.
6. Pastikan penugasan Admin Proyek, QS, Keuangan, Direksi (bila ada) tetap terisi seperti sebelumnya.
7. Klik **Simpan Perubahan**.
8. Muncul pesan sukses. Kembali ke daftar — sekarang proyek tersebut punya perusahaan.

**Catatan:**
- Proyek **baru** juga bisa langsung diberi perusahaan pada saat dibuat (form "Tambah Proyek Baru" → isian Perusahaan).
- Mengganti perusahaan yang sudah ditetapkan diperbolehkan; Export berikutnya akan mengikuti perusahaan terbaru. Export lama yang sudah diunduh tidak berubah.

## 6. Langkah 2 — Keuangan: Membuat Periode Realisasi

*Periode adalah "buku" untuk satu rentang tanggal. Buat satu periode, kerjakan isinya, kunci, lalu buat periode berikutnya.*

1. Login sebagai **Keuangan**.
2. Klik menu **Realisasi**.
3. Di bagian bawah halaman ada kartu **Buat Periode Baru**. Isi:
   - **Proyek** — pilih proyek.
   - **Nama periode** — bebas, contoh: `Periode 1` atau `Januari 2026`. Boleh dikosongkan.
   - **Mulai** — tanggal pertama periode (contoh: `01/01/2026`).
   - **Selesai** — tanggal terakhir periode (contoh: `31/01/2026`). Harus **setelah** tanggal Mulai.
   - **Saldo awal (manual/koreksi)** — lihat aturan di bawah.
4. Klik **Buat Periode**. Anda diarahkan ke halaman detail periode tersebut.

**Aturan Saldo Awal saat membuat periode:**
- **Periode pertama** proyek ini → isi saldo awal manual (angka yang benar-benar ada di dompet sebelum periode mulai, contoh: Rp3.568.395). Boleh diketik pada isian tersebut; bila dikosongkan dianggap 0 dan bisa diisi menyusul (lihat Langkah 3).
- **Periode berikutnya** → saldo awal **otomatis** = sisa saldo periode sebelumnya. Kosongkan isian saldo awal agar otomatis. Isi angka hanya bila mau **mengoreksi manual** (ada selisih yang disepakati).

**Aturan tanggal:**
- Periode tidak boleh **tumpang tindih** dengan periode lain pada proyek yang sama. Bila tumpang tindih, muncul pesan error — periksa kembali tanggal Mulai/Selesai.
- Tanggal Mulai harus lebih kecil/ sama dengan tanggal Selesai.

## 7. Langkah 3 — Keuangan: Mengisi Saldo Awal

1. Pada halaman detail periode, bagian **Saldo Awal**, ketik angka saldo awal yang benar pada isian **Saldo awal (manual/koreksi)**.
2. Klik **Simpan Saldo Awal**.
3. Angka pada kartu **Ringkasan → Saldo awal** berubah, dan sisa saldo ikut berubah.

> Mengubah saldo awal hanya bisa bila periode **belum dikunci**.

## 8. Langkah 4 — Admin Proyek: Menginput Biaya Realisasi

*Di sinilah biaya nyata lapangan dicatat. Keuangan akan memeriksa dan mengoreksi sesudahnya.*

1. Login sebagai **Admin Proyek** (proyek yang ditugaskan pada Anda).
2. Klik menu **Realisasi**.
3. Klik proyek Anda, lalu klik **Buka Periode** pada periode yang sedang berjalan / yang mau diisi.
4. Pada kartu **Input Realisasi (Admin)**, isi:
   - **Tanggal (opsional)** — tanggal biaya terjadi. Boleh dikosongkan bila tidak tahu persis; lebih baik diisi agar Kartu KBS rapi.
   - **Kode Akun** — teks bebas, contoh: `501` (material), `502` (sewa), `503` (konsumsi). Wajib diisi.
   - **Uraian** — keterangan biaya, contoh: `Beli semen 50 sak`. Wajib diisi.
   - **Nominal Diajukan** — jumlah biaya menurut Anda. Harus lebih dari 0.
5. Klik **Tambah Baris**.
6. Baris baru muncul pada tabel **Baris Realisasi & Koreksi** dengan status **BELUM**.
7. Ulangi untuk setiap biaya. **Tidak ada nomor BKK dan tidak ada upload bon** — memang tidak diminta di tahap ini.

**Yang boleh/tidak oleh Admin:** Admin hanya menginput baris baru pada proyeknya dan periode yang belum dikunci. Admin **tidak** bisa mengubah nominal disetujui, menandai transfer, atau membuat periode.

## 9. Langkah 5 — Keuangan: Mengoreksi Baris (Disetujui / Ditolak)

*Keuangan memeriksa satu per satu baris Admin: angka boleh diubah, baris boleh ditolak, selalu dengan catatan bila ada perubahan.*

1. Login sebagai **Keuangan**.
2. Buka **Realisasi** → proyek → periode.
3. Pada tabel **Baris Realisasi & Koreksi**, setiap baris punya kolom koreksi di kanan:
   - **Status** — pilih `BELUM`, `DISETUJUI`, atau `DITOLAK`.
   - **Nominal disetujui** — ketik angka final (bila disetujui). Boleh sama dengan diajukan, boleh lebih kecil/lebih besar sesuai pemeriksaan.
   - **Catatan koreksi** — **wajib diisi** bila: baris **Ditolak**, atau nominal disetujui **berbeda** dari nominal diajukan. Contoh catatan: `Mengikuti kuitansi Rp...`, `Tidak ada bukti — ditolak`.
4. Klik **Simpan** pada baris tersebut.
5. Hasilnya langsung terlihat:
   - Baris **DISETUJUI** masuk hitungan realisasi (angka disetujui yang dipakai).
   - Baris **DITOLAK** tercoret dan **tidak** mengurangi saldo — hanya sebagai catatan.
   - Baris **BELUM** belum dihitung sama sekali.
6. Sistem menolak koreksi yang membuat **sisa saldo negatif** (biaya disetujui melebihi uang yang ada). Bila muncul pesan itu, kecilkan nominal disetujui atau tolak barisnya.

> Koreksi hanya bisa sebelum periode dikunci. Setelah dikunci, tidak ada perubahan.

## 10. Langkah 6 — Keuangan: Menandai "Ditransfer"

*Status ini menyatakan uang pengajuan benar-benar sudah dikirim ke proyek. Tanpa tanda ini, uang belum dihitung masuk.*

Ada dua sumber baris transfer:
- **Otomatis dari pengajuan** — muncul setelah Keuangan menyimpan potongan pada pengajuan (Langkah 7). Nominal sebelum & setelah potongan sudah terisi; Keuangan tinggal melengkapinya.
- **Manual (data awal)** — untuk saldo/transfer lama sebelum sistem berjalan. Ditambah lewat form **Tambah Transfer Manual**.

**Cara menandai transfer yang sudah ada:**

1. Pada halaman detail periode, bagian **Transfer per Pengirim**, cari baris transfernya.
2. Pada kolom **Tandai Ditransfer** isi:
   - **Tanggal transfer** — tanggal uang benar-benar dikirim (wajib bila ditandai Ditransfer).
   - **Nominal setelah potongan** — jumlah yang benar-benar diterima proyek (sudah dikurangi potongan).
   - **Status** — pilih **Ditransfer**.
3. Klik **Simpan**.
4. Nominal setelah potongan langsung masuk ke **Ringkasan → Transfer ditransfer** dan ke **Kartu KBS** (sisi Debet/masuk).

**Cara menambah transfer manual (data awal):**

1. Pada form **Tambah Transfer Manual** (bagian bawah tabel transfer):
   - **Pengirim** — SMEP / Bu Luluk / Bu Regina (= Kantor).
   - **Tanggal** — tanggal transfer.
   - **Nominal (data awal)** — jumlahnya.
   - **Status** — **Ditransfer** (langsung terhitung) atau **Belum**.
   - **Catatan** — keterangan tambahan (contoh: `Saldo lama sebelum sistem`).
2. Klik **Tambah Transfer Manual**.

**Perhatian:**
- Nominal setelah potongan **tidak boleh lebih besar** dari nominal sebelum potongan.
- Satu pengajuan tidak bisa ditransfer dua kali; sistem menolak duplikasi.
- Transfer yang **belum** ditandai Ditransfer tidak menambah saldo dan tidak muncul di Kartu KBS.

## 11. Langkah 7 — Keuangan: Potongan Otomatis pada Pengajuan Berikutnya

*Ini jantung modul ini: sisa saldo dipakai sebagai potongan, dan tidak bisa dipakai dua kali.*

Konteksnya alur pengajuan kas yang sudah ada: Admin → PM → Keuangan → QS → Direksi. Pada tahap Keuangan (status pengajuan **DISETUJUI_QS**), dulu Keuangan mengetik manual angka sisa saldo. **Sekarang angka itu diambil otomatis dari sisa saldo Realisasi.**

1. Buka pengajuan pada status **DISETUJUI_QS** (dari Daftar Pengajuan).
2. Pada panel **Potongan Sisa Saldo KBS**, sistem menampilkan sisa saldo dari Realisasi (per pengirim; Bu Regina dan Kantor lama sudah digabung).
3. Klik **Simpan Potongan Sisa Saldo**.
4. Sistem menghitung otomatis:
   - Potongan = bagian terkecil antara sisa saldo yang tersedia dan total yang disetujui pada pengajuan.
   - Potongan per pengirim tidak melebihi subtotal disetujui pengirim itu.
   - **Total diterima = Total disetujui − Total potongan.**
5. Setelah tersimpan:
   - Sisa saldo tersebut **tertandai terpakai** untuk pengajuan itu — pengajuan lain **tidak bisa** memakai sisa yang sama.
   - Sebuah baris **Transfer** dibuat dari pengajuan ini (status **Belum Ditransfer**). Keuangan menandainya pada Langkah 6 setelah uang benar-benar dikirim (tanggal + nominal setelah potongan).
6. Direksi baru bisa **Approve** setelah potongan tersimpan.

**Contoh:** sisa saldo SMEP ada Rp7.280.695, pengajuan baru yang disetujui SMEP Rp16.500.000 → potongan Rp7.280.695 → yang diterima/ditransfer Rp9.219.305. (Penjelasan angka ada di Bagian 15.)

> Bila proyek belum punya periode Realisasi, sistem masih memakai isian manual lama sebagai cadangan, agar pengajuan lama tetap jalan.

## 12. Langkah 8 — Keuangan/Direksi: Mengunci Periode

1. Pastikan semua baris sudah dikoreksi (tidak ada yang tertinggal BELUM, kecuali memang ditunda dengan sadar) dan semua transfer sudah ditandai benar.
2. Klik **Kunci Periode** pada halaman detail periode.
3. Setelah terkunci:
   - Tidak bisa menambah baris, mengubah koreksi, mengubah saldo awal, atau menandai transfer pada periode itu.
   - Buat **periode berikutnya** untuk kegiatan selanjutnya. Saldo awal periode berikutnya otomatis = sisa saldo periode yang baru dikunci ini.

## 13. Melihat Kartu KBS (Saldo Berjalan)

1. Buka **Realisasi** → proyek → periode.
2. Gulir ke kartu **Kartu KBS — {nama proyek}**.
3. Kolomnya:
   - **Tanggal** — tanggal saldo awal (kosong), tanggal transfer, atau tanggal biaya.
   - **Keterangan** — `Saldo Awal`, `Ditransfer — {pengirim}`, atau `{Kode Akun} — {Uraian}`.
   - **Debet** — uang **masuk** (saldo awal & transfer ditransfer).
   - **Kredit** — uang **keluar** (realisasi disetujui).
   - **Saldo Berjalan** — sisa setelah baris itu. Baris terakhir = sisa saldo periode.
4. Baris yang belum ditransfer / belum disetujui / ditolak **tidak tampil** di kartu — kartu hanya menampilkan kejadian yang sudah sah.

## 14. Export Excel BKK (Laporan Keuangan)

*Untuk dibagikan ke atasan atau disimpan sebagai arsip. Isinya sama persis dengan Kartu KBS.*

1. Buka menu **Realisasi**.
2. Pada kartu **Export Excel BKK**, isi filter:
   - **Perusahaan** — **Interkon / Servo / Inti / PSA Dasa**, atau **Semua** (= satu sheet untuk tiap perusahaan yang punya proyek).
   - **Dari / Sampai** — rentang tanggal (boleh dikosongkan = semua).
3. Klik **Unduh Excel BKK**. File `bkk-laporan-keuangan.xlsx` terunduh.
4. Buka file-nya:
   - **Satu sheet per perusahaan.** Nama sheet = nama perusahaan.
   - Di dalam sheet, data **dikelompokkan per proyek** (ada baris judul proyek).
   - Kolomnya persis: **PRY | Tgl | Uraian | Debet | Kredit | Saldo**.
   - Baris header bisa difilter (auto-filter), tampilan dibekukan di header (freeze) — tinggal gulir/mengetik.

> Proyek yang belum ditetapkan perusahaannya (Langkah 1) tidak akan muncul di export mana pun. Itu disengaja, agar tidak salah sheet.

## 15. Contoh Hitungan Nyata (Wajib Dipahami)

### Contoh A — Sisa saldo satu periode

| Komponen | Nilai |
|---|---|
| Saldo awal | Rp3.568.395 |
| Ditambah transfer ditransfer (SMEP) | Rp15.000.000 |
| Dikurangi realisasi disetujui | −Rp11.287.700 |
| **Sisa saldo** | **Rp7.280.695** |

Rumusnya selalu:

```
Sisa Saldo = Saldo Awal + Transfer Ditransfer − Realisasi Disetujui
           = 3.568.395 + 15.000.000 − 11.287.700
           = 7.280.695
```

### Contoh B — Sisa saldo menjadi potongan pengajuan berikutnya

| Komponen | Nilai |
|---|---|
| Total disetujui pengajuan baru (SMEP) | Rp16.500.000 |
| Dikurangi potongan (= sisa saldo dari Contoh A) | −Rp7.280.695 |
| **Diterima / ditransfer** | **Rp9.219.305** |

```
Total Diterima = 16.500.000 − 7.280.695 = 9.219.305
```

Setelah potongan ini tersimpan, sisa Rp7.280.695 **tidak bisa dipakai lagi** oleh pengajuan lain. Itulah jaminan "tidak terpakai dua kali".

## 16. Checklist Cepat per Role

### Superadmin
- [ ] Tetapkan **Perusahaan** pada setiap proyek (Master Proyek → ubah proyek → Perusahaan → Simpan).
- [ ] Pastikan akun Admin Proyek, Keuangan, QS, PM, Direksi terdaftar pada proyek yang benar.

### Admin Proyek
- [ ] Buka **Realisasi** → proyek saya → periode yang berjalan.
- [ ] Input tiap biaya: Tanggal (bila tahu), Kode Akun, Uraian, Nominal Diajukan → **Tambah Baris**.
- [ ] Jangan menunggu nomor BKK / upload bon — memang tidak ada di tahap ini.
- [ ] Serahkan pemeriksaan ke Keuangan (mereka yang mengoreksi).

### Keuangan
- [ ] Buat **periode** baru (tanggal mulai–selesai, tidak tumpang tindih).
- [ ] Isi **Saldo Awal** di periode pertama; periode berikutnya biarkan otomatis (isi manual hanya bila koreksi).
- [ ] Koreksi tiap baris: status + nominal disetujui + catatan bila berubah/ditolak → **Simpan**.
- [ ] Tandai **Ditransfer** pada tiap transfer: tanggal + nominal setelah potongan.
- [ ] Pada pengajuan `DISETUJUI_QS`: **Simpan Potongan** (otomatis dari sisa saldo) → lalu Direksi approve.
- [ ] Bila periode selesai: **Kunci Periode**.

### QS
- [ ] Cukup **melihat** Realisasi dan Kartu KBS proyek Anda (read-only).
- [ ] Tidak ada input/koreksi yang perlu Anda lakukan di modul ini.

### PM (Project Manager)
- [ ] Cukup **melihat** Realisasi dan Kartu KBS proyek Anda (read-only).

### Direksi
- [ ] **Melihat** Realisasi, Kartu KBS, dan mengunduh **Export Excel BKK** untuk pemeriksaan.
- [ ] Boleh **mengunci periode** bersama Keuangan bila sudah final.
- [ ] Approve pengajuan hanya setelah potongan tersimpan oleh Keuangan.

## 17. Bila Muncul Pesan Error — Apa Artinya dan Apa yang Harus Dilakukan

| Pesan yang muncul | Artinya | Yang harus dilakukan |
|---|---|---|
| "Periode tumpang tindih…" | Rentang tanggal periode baru menabrak periode lain pada proyek yang sama. | Periksa tanggal Mulai/Selesai; sesuaikan agar tidak overlap. |
| "Tanggal selesai harus setelah tanggal mulai." | Tanggal Selesai lebih kecil dari Mulai. | Betulkan urutan tanggalnya. |
| "Catatan wajib diisi bila baris ditolak / nominal berubah." | Anda mengubah nominal atau menolak baris tanpa catatan. | Isi **Catatan Koreksi** (alasan singkat), lalu Simpan lagi. |
| "Nominal disetujui wajib diisi." | Status DiSETUJUI dipilih tapi nominalnya kosong. | Ketik nominal disetujui. |
| "Koreksi menyebabkan sisa saldo negatif." | Biaya yang disetujui melebihi uang yang tersedia. | Kecilkan nominal disetujui, atau Tolak baris, atau periksa apakah transfernya sudah ditandai Ditransfer. |
| "Tanggal wajib diisi bila ditandai Ditransfer." | Status Ditransfer dipilih tapi tanggal transfer kosong. | Isi tanggal transfernya. |
| "Nominal setelah potongan tidak boleh melebihi nominal sebelum potongan." | Angka setelah potongan lebih besar dari sebelum potongan. | Periksa kembali angka transfernya (setelah potongan harus ≤ sebelum potongan). |
| "Periode sudah dikunci." | Periode sudah final, tidak bisa diubah. | Buat periode berikutnya untuk perubahan baru. |
| "Sisa saldo pengajuan ini sudah terpakai." | Potongan pengajuan ini sudah pernah tersimpan (anti dobel). | Jangan simpan ulang; buka kembali pengajuan untuk melihat potongan yang ada. |
| "Anda bukan Admin Proyek / anggota tim untuk proyek ini." (403) | Anda membuka proyek yang bukan penugasan Anda. | Minta Superadmin menugaskan Anda ke proyek itu, atau buka proyek Anda sendiri. |
| "Proyek wajib dipilih / Kode akun wajib diisi / Uraian wajib diisi / Nominal harus lebih dari 0." | Ada isian wajib yang kosong/salah. | Lengkapi isian yang ditunjuk pesan tersebut. |

## 18. Pertanyaan Umum (FAQ)

**1. Di mana saya mengunggah bon / scan ACC?**
Belum ada. Lampiran bon dan scan ACC **ditunda** sesuai keputusan. Modul ini hanya mencatat tanggal, kode akun, uraian, nominal, dan koreksi Keuangan.

**2. Di mana nomor BKK?**
Tidak diinput di modul ini. "BKK" hanya nama laporan pada Export Excel. Admin cukup menginput tanggal (opsional), kode akun, uraian, dan nominal.

**3. Berapa pengirim transfernya?**
Tiga: **SMEP**, **Bu Luluk**, **Bu Regina (= Kantor)**. Yang dulu disebut "Kantor" sekarang digabung ke Bu Regina. Di pengajuan lama, baris "Kantor" akan tampil sebagai bagian Bu Regina.

**4. Apa beda "Diajukan" dan "Disetujui"?**
Diajukan = angka Admin. Disetujui = angka final Keuangan setelah koreksi. Sisa saldo selalu memakai angka **Disetujui**.

**5. Kapan uang dihitung masuk?**
Hanya setelah Keuangan menandai **Ditransfer** lengkap dengan tanggal dan nominal setelah potongan. Belum ditandai = belum masuk hitungan dan belum tampil di Kartu KBS.

**6. Bisakah saldo awal periode berikutnya diubah manual?**
Bisa. Secara otomatis nilainya = sisa saldo periode sebelumnya. Bila ada selisih yang disepakati, Keuangan boleh mengisinya manual (koreksi) saat membuat/mengubah periode — selama periode belum dikunci.

**7. Mengapa sisa saldo tidak bisa dipakai dua kali?**
Karena begitu potongan disimpan, sistem mencatatnya sebagai **terpakai** untuk pengajuan itu di dalam lock database. Pengajuan lain hanya melihat sisa yang belum terpakai.

**8. Proyek saya tidak muncul di Export Excel BKK. Kenapa?**
Kemungkinan besar perusahaannya belum ditetapkan. Superadmin perlu menetapkan perusahaan proyek lewat Master Proyek (Langkah 1).

**9. Periode sudah dikunci, ternyata ada kesalahan. Bagaimana?**
Periode terkunci tidak bisa diubah. Catat koreksinya pada periode berikutnya (saldo awal boleh dikoreksi manual), atau minta bantuan Superadmin/Keuangan sesuai prosedur perusahaan Anda.

**10. Saya kehilangan baris / tidak menemukan tombol. Apa yang harus saya periksa?**
Biasanya salah proyek atau salah periode, atau periode sudah dikunci, atau role Anda memang tidak punya izin untuk aksi itu (lihat tabel Bagian 3). Pastikan Anda membuka menu **Realisasi** → proyek penugasan Anda → periode yang benar dan belum terkunci.

---

*Dokumen ini adalah panduan pemakaian modul Realisasi (Laporan Keuangan) aplikasi KBS. Untuk panduan alur pengajuan kas secara keseluruhan, rujuk `DOKUMENTASI_SISTEM.md`.*
