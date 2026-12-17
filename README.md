# UI/UX Wrapped 2026 — Beyond the Walls

Rapor tahunan memakai Vue 3 dan Vite. Preview lokal menggunakan API dan sumber data spreadsheet yang dikonfigurasi untuk aplikasi.

## Preview lokal dengan data live

```sh
npm install
npm run dev
```

Buka alamat lokal yang dicetak Vercel Dev (biasanya `http://127.0.0.1:4174/`), lalu masuk menggunakan ID dan password rapor. Frontend dan API berjalan bersama secara lokal dan memakai spreadsheet serta database yang dikonfigurasi di `.env.local`.

## Preview live yang sama dengan deploy

`npm run dev:live` adalah alias untuk perintah tersebut. Parameter `?demo=1` tidak mengganti data server.

Konfigurasi lokal ada di `.env.local` dan tidak masuk Git. `DATABASE_URL` harus menunjuk ke database akun yang sudah dipakai proyek, sedangkan ID dan GID kedua spreadsheet disiapkan dari link sumber. Vercel Dev harus tetap tertaut ke proyek `uyux-wrapper`; bila baru checkout, jalankan `vercel link --repo --scope ifatichs-projects` terlebih dahulu.

## Login dan sumber data laporan

API Vercel memakai Node.js, PostgreSQL, hash password scrypt, dan cookie sesi `HttpOnly`, `Secure`, serta `SameSite=Strict`. Anggota masuk dengan ID dan password, tanpa email. Browser tidak menerima password atau token sesi. Endpoint rapor mengambil pemilik dari sesi dan membentuk rapor untuk akun itu; ID dari query tidak dipakai untuk menentukan pemilik.

Spreadsheet Google menjadi sumber data rapor. Vercel membaca CSV kedua spreadsheet di server saat anggota meminta rapor, memakai cache proses selama satu menit, lalu membentuk section dari setiap kolom pertanyaan. Kolom baru otomatis tampil sebagai section tambahan. Email penilai tidak dikirim ke browser. Isi penilaian tidak disalin ke Neon; Neon hanya menyimpan akun, hash password, dan sesi.

Tambahkan `REPORT_TEAM_SHEET_ID`, `REPORT_TEAM_SHEET_GID`, `REPORT_INDIVIDUAL_SHEET_ID`, dan `REPORT_INDIVIDUAL_SHEET_GID` sebagai environment variables Vercel. Jangan commit file environment atau memasukkan kredensial database ke URL publik.

Inisialisasi tabel pada database yang sudah dipilih:

```sh
npm run db:init
```

Buat tiap akun secara manual di terminal interaktif. ID, nama, role, dan password dimasukkan saat diminta; password tidak ditampilkan atau disimpan di source code:

```sh
npm run db:create-account
```

Role yang didukung: `designer`, `researcher`, `illustrator`, `engineer`, dan `member` sebagai role awal sebelum penugasan diketahui. Gunakan password unik minimal 15 karakter. Skrip `npm run db:bootstrap-team` membuat akun anggota awal dan mencetak password unik satu kali; simpan serta bagikan kredensial itu dengan aman. Skrip tidak menyimpan email. Untuk melihat data dari spreadsheet lokal, isi kedua ID/GID dan jalankan `vercel dev`.

## Pemeriksaan lokal

```sh
npm test
npm run build
```

Tes API menggunakan PostgreSQL tiruan di proses lokal; itu memeriksa isolasi sesi dan tidak menggantikan pengujian dengan database dan konfigurasi Vercel sebenarnya.
