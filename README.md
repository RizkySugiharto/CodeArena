# CodeArena

**Visual Code Execution, Memory Simulation & Interactive Debugging Arena**

![Horizon 2026](https://img.shields.io/badge/Horizon_2026-Crack_The_EGG-blueviolet?style=flat-square)
![Sub-Tema 2](https://img.shields.io/badge/Sub--Tema_2-Visualisasi_%26_Simulasi-blue?style=flat-square)
![SDG 4](https://img.shields.io/badge/SDG_4-Quality_Education-red?style=flat-square)
![Stack](https://img.shields.io/badge/Stack-HTML_JS_%7C_Hono_v4_%7C_PostgreSQL-success?style=flat-square)
![Deploy](https://img.shields.io/badge/Deploy-Vercel-black?style=flat-square)

> _"Trace the stack. Crack the bug. Master the code."_

**CodeArena** adalah platform pembelajaran pemrograman berbasis web yang mengubah kode statis menjadi arena investigasi memori (_call stack_ & _heap_) dan _debugging_ visual secara _real-time_. Dirancang untuk ekosistem dua arah (**Creator** & **Solver**), CodeArena memadukan kedalaman visualisasi memori dengan serunya tantangan kompetitif secara solo maupun _party_.

---

## Ringkasan & Narasi (The Challenge vs. The Solution)

### Masalah yang Kami Angkat

Bagi mahasiswa baru dan pelajar pemrograman, memahami konsep fundamental seperti _recursion_, _pointer_, struktur data, hingga _memory leak_ sering kali terasa seperti menebak di dalam "kotak hitam". Kode hanya dibaca sebagai teks statis di layar. Sementara itu, alat visualisasi yang ada saat ini umumnya memiliki antarmuka yang kaku, tidak menyediakan mode tantangan interaktif, dan minim bimbingan konseptual.

### Solusi CodeArena

Kami menghadirkan laboratorium _debugging_ interaktif bergaya detektif (**Crack The EGG**) yang berjalan langsung di browser:

- **Visualisasi Memori Instan:** Menelusuri eksekusi kode baris-demi-baris sambil melihat pergerakan _call stack_, alokasi _heap_, dan referensi objek secara langsung.
- **Guest Sandbox Tanpa Friksi:** Pengunjung maupun juri bisa langsung merasakan _"Aha! Moment"_ dalam 10 detik pertama di halaman utama tanpa harus _login_ terlebih dahulu.
- **Dampak SDG 4 (Quality Education):** Memeratakan akses alat peraga pemrograman visual berkualitas tinggi bagi pelajar di mana saja tanpa perlu instalasi _debugger_ lokal yang berat.

---

## Keunggulan Kompetitif (Why CodeArena?)

CodeArena menggabungkan kekuatan visualisasi ala _Python Tutor_ dengan mekanik tantangan ala _Codewars_ dan _LeetCode_, lalu melengkapinya dengan interaksi yang belum dimiliki kompetitor:

| Fitur / Kapabilitas                               | Python Tutor | Codewars / LeetCode |      **CodeArena**       |
| :------------------------------------------------ | :----------: | :-----------------: | :----------------------: |
| Visualisasi _Call Stack_ & _Heap_                 | ✅ (UI Kaku) |         ❌          | ✅ **(Modern & 60 FPS)** |
| **Crime Scene Debugger** (_Drag-to-Fix Pointer_)  |      ❌      |         ❌          |    ✅ **(Eksklusif)**    |
| Mode **Solo Training** + _Cloud Draft Auto-Save_  |      ❌      |         ✅          |            ✅            |
| Mode **Party Multiplayer (1v1 – 5v5)**            |      ❌      |         ❌          |            ✅            |
| Tautan Berbagi Sesi Trace (_Shareable Traces_)    |      ✅      |         ❌          |            ✅            |

---

## Fitur Utama, Mode Permainan & Alasan Pembuatannya

### 1. Visual Execution & Crime Scene Debugger

- **Client-Side Web Worker Tracer:** Menjalankan dan memvisualisasikan eksekusi kode dengan aman dan mulus (60 FPS) langsung di browser, responsif untuk layar desktop maupun _mobile_.
  - _Alasan dibuat:_ Eksekusi kode yang mengandung *infinite loop* atau rekursi berat dapat membekukan antarmuka browser (*UI freeze*) jika dijalankan di *main thread*. Dengan Web Worker, simulasi tetap terisolasi, aman, dan tidak membutuhkan biaya *server* eksekusi jarak jauh sehingga responnya instan.
- **Crime Scene Debugger (`crime_scene_enabled`):** Mekanik khas di mana pengguna memperbaiki _bug_ bukan sekadar mengetik ulang kode, melainkan dengan **menyeret panah _pointer_ langsung di atas kanvas visual** (`pointerPatcher.ts`).
  - _Alasan dibuat:_ Banyak pemula gagal memahami *pointer* dan referensi objek karena hanya melihatnya sebagai teks abstrak. Interaksi fisik *drag-to-fix* di kanvas menciptakan pemahaman spasial (*kinesthetic learning*) sekaligus menghidupkan tema investigasi detektif **Crack The EGG**.
- **Shareable Trace Sessions:** Bagikan tautan hasil penelusuran memori (`shared_traces` via `/api/v1/traces/*`) ke dosen, mentor, atau teman satu tim.
  - _Alasan dibuat:_ Saat mahasiswa bertanya soal *bug*, tangkapan layar (*screenshot*) kode saja sering tidak cukup menjelaskan kondisi memori saat error terjadi. Tautan *trace* memungkinkan mentor langsung melihat urutan eksekusi dan kondisi *stack/heap* secara persis.

### 2. Mode Tantangan & Kolaborasi

- **Singleplayer / Solo Training Mode:** Terinspirasi dari _Codewars_, pengguna terautentikasi dapat berlatih mandiri dengan fitur _Cloud Draft Auto-Saving_ (`PUT /api/v1/cases/:id/draft`), rekomendasi adaptif **"Train Next ->"** (`GET /api/v1/cases/recommended`), progres XP & _streak_ (`solo_solved`), serta membuka solusi komunitas (_"Visualize This Solution"_) setelah berhasil menyelesaikan kasus.
  - _Alasan dibuat:_ Tidak semua pengguna ingin langsung bertanding melawan orang lain. Mode solo memberikan ruang belajar mandiri tanpa tekanan waktu, sementara fitur *Cloud Draft* memastikan progres tidak hilang saat berpindah perangkat dan kunci solusi hanya terbuka setelah berhasil memecahkan masalah agar proses belajar tetap jujur.
- **Multiplayer Party (1v1 hingga 5v5):** Buat ruang tanding atau kolaborasi bersama teman dalam format **1v1, 2v2, 3v3, 4v4, hingga 5v5** dengan sistem undangan langsung.
  - _Alasan dibuat:_ Belajar *debugging* sendirian sering terasa membosankan. Format *party* menumbuhkan semangat kompetitif yang sehat sekaligus kolaborasi tim (seperti *pair programming* atau duel antar kelompok praktikum di kelas).

### 3. Unified Creator Studio & Manajemen Pengguna

- **Peran Terpadu (Creator & Solver):** Satu akun dapat membuat kasus/masalah/tugas (_Public_ atau _Private_), mengundang peserta, sekaligus bertanding sebagai _Solver_.
  - _Alasan dibuat:_ Memisahkan akun "Guru" dan "Murid" secara kaku sering membatasi pembelajaran sebaya (*peer-to-peer learning*). Dengan peran terpadu, dosen bisa membuat tugas kelas, sementara mahasiswa tingkat lanjut juga bisa merancang kasus *bug* untuk melatih adik tingkatnya.
- **Autentikasi, Statistik & Pengaturan:** Login cepat menggunakan **Google OAuth** (`better-auth`), dilengkapi halaman _Statistics_ (melacak performa `SOLO`, `PARTY`, dan `TOURNAMENT`) serta _Settings_ (termasuk kontrol privasi `share_solo_solutions`).
  - _Alasan dibuat:_ Google OAuth memangkas hambatan pendaftaran (*zero-friction onboarding*) agar pelajar bisa langsung masuk dalam hitungan detik. Halaman statistik memberikan umpan balik terukur atas perkembangan kemampuan *debugging* pengguna dari waktu ke waktu.

---

## Arsitektur Sistem & Tech Stack

```text
[ Browser: HTML + JavaScript + Tailwind CSS v4 ]
       │
       ├──► Client-Side Web Worker (Execution Tracer & Crime Scene Canvas)
       │
       ▼ (HTTPS REST API & WebSocket)
[ Backend: Hono Node.js v4 on Vercel ]
       ├──► Auth: Better Auth (Google OAuth)
       ├──► Validation: Zod v4
       └──► Database: PostgreSQL + Drizzle ORM
```

### Manifest Teknologi Utama

- **Frontend:** HTML, JavaScript, Tailwind CSS (`^4.3.5`), HTML5 Canvas / SVG, Web Worker.
- **Backend:** Hono Node.js (`^4.13.23`), Zod (`^4.6.7`), Better Auth (`^1.7.29`).
- **Data & Infrastruktur:** PostgreSQL, Drizzle ORM (`^0.45.4`), dan **Vercel** (Full-stack Deployment).

### Mengapa Memilih Ekosistem JavaScript (JS Tech Stack)?

1. **Satu Bahasa di Seluruh Lapisan (*Unified Full-Stack Language*):** Menggunakan JavaScript/TypeScript dari sisi *frontend* hingga *backend* (Hono Node.js) menghilangkan *context switching* bagi tim pengembang, mempercepat iterasi fitur, dan memungkinkan berbagi skema validasi (`Zod`) antara klien dan server.
2. **Eksekusi Visual 60 FPS Tanpa Instalasi (*Native Browser Capabilities*):** JavaScript adalah satu-satunya bahasa yang berjalan secara *native* di seluruh browser dengan akses langsung ke **HTML5 Canvas/SVG** dan **Web Worker API**. Hal ini krusial agar simulasi *call stack*, *heap*, dan *Crime Scene Debugger* berjalan mulus di laptop maupun ponsel tanpa memerlukan *plugin* tambahan.
3. **Performa Ringan & Siap Serverless dengan Hono v4:** Dibandingkan *framework* backend konvensional yang berat, **Hono v4** memiliki *footprint* sangat kecil, *routing* ultra-cepat, dan dirancang khusus untuk arsitektur *serverless/edge* seperti **Vercel** sehingga *cold start* minimal.
4. **Keamanan & Keandalan Data Modern:** Kombinasi **Better Auth**, **Zod v4**, dan **Drizzle ORM** di ekosistem JS memberikan validasi *input* yang ketat, manajemen sesi OAuth yang aman, serta kueri PostgreSQL yang ringan dan terstruktur.

---

## Panduan Instalasi & Pengembangan Lokal

### Prasyarat

Pastikan perangkat sudah terpasang **Node.js `>= 20.0`** dan **PostgreSQL**.

### Langkah Cepat

1. **Kloning & Instalasi Dependensi**

   ```bash
   git clone https://github.com/<username-tim>/CodeArena.git
   cd CodeArena
   npm install
   ```

2. **Siapkan Variabel Lingkungan (`.env`)**
   Salin `.env.example` menjadi `.env`, lalu isi kredensial berikut:
   - `DATABASE_URL` — Koneksi PostgreSQL
   - `BETTER_AUTH_SECRET` — Kunci rahasia sesi
   - `GOOGLE_CLIENT_ID` & `GOOGLE_CLIENT_SECRET` — Kredensial Google OAuth

3. **Sinkronisasi Skema Database & Jalankan Aplikasi**

   ```bash
   npm run db:push   # Push skema Drizzle ORM ke PostgreSQL
   npm run dev       # Menjalankan server pengembangan (http://localhost:5173)
   ```

4. **Build untuk Produksi**

   ```bash
   npm run build
   ```

---

## Kepatuhan Lomba & Etika Pengembangan

- [x] **Dibangun dari Nol (_From Scratch_):** Seluruh _execution visualizer_, kanvas _Crime Scene Debugger_, dan sistem _Party_ ditulis mandiri tanpa _website builder_ atau template instan.
- [x] **Ready to Use & Responsif:** Di-deploy penuh di **Vercel** dan dioptimalkan untuk layar desktop maupun perangkat seluler.

---

## Tim Pengembang

| Nama                        | GitHub           | Fokus Kontribusi                                                      |
| :-------------------------- | :--------------- | :-------------------------------------------------------------------- |
| **Raihan Rizky Adriansyah** | `Reyy344`        | Frontend, Visual Memory Debugger (_Web Worker_), & Crime Scene Canvas |
| **Rizky Sugiharto**         | `RizkySugiharto` | Backend (Hono v4), Drizzle ORM, WebSocket Party/Tournament, & Vercel  |
| **Mohammad Aqil Athvihaz**  | `Aqil-Atepi`     | UI/UX Design System, User Flow, & Quality Assurance                   |
