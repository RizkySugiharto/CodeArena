# CodeArena

**Visual Code Execution, Memory Simulation & Interactive Debugging Arena**

![Horizon 2026](https://img.shields.io/badge/Horizon_2026-Crack_The_EGG-blueviolet?style=flat-square)
![Sub-Tema 2](https://img.shields.io/badge/Sub--Tema_2-Visualisasi_%26_Simulasi-blue?style=flat-square)
![SDG 4](https://img.shields.io/badge/SDG_4-Quality_Education-red?style=flat-square)
![Stack](https://img.shields.io/badge/Stack-React_TS_%7C_Hono_v4_%7C_PostgreSQL-success?style=flat-square)
![Deploy](https://img.shields.io/badge/Deploy-Vercel-black?style=flat-square)

> _"Trace the stack. Crack the bug. Master the code."_

**CodeArena** adalah platform pembelajaran pemrograman berbasis web yang mengubah kode statis menjadi arena investigasi memori (_call stack_ & _heap_) dan _debugging_ visual secara _real-time_. Dirancang untuk ekosistem dua arah (**Creator** & **Solver**), CodeArena memadukan kedalaman visualisasi memori dengan serunya tantangan kompetitif secara solo, _party_, maupun turnamen.

---

## Ringkasan & Narasi (The Challenge vs. The Solution)

### Masalah yang Kami Angkat

Bagi mahasiswa baru dan pelajar pemrograman, memahami konsep fundamental seperti _recursion_, _pointer_, struktur data, hingga _memory leak_ sering kali terasa seperti menebak di dalam "kotak hitam". Kode hanya dibaca sebagai teks statis di layar. Sementara itu, alat visualisasi yang ada saat ini umumnya memiliki antarmuka yang kaku, tidak menyediakan mode tantangan interaktif, dan minim bimbingan konseptual otomatis.

### Solusi CodeArena

Kami menghadirkan laboratorium _debugging_ interaktif bergaya detektif (**Crack The EGG**) yang berjalan langsung di browser:

- **Visualisasi Memori Instan:** Menelusuri eksekusi kode baris-demi-baris sambil melihat pergerakan _call stack_, alokasi _heap_, dan referensi objek secara langsung.
- **Guest Sandbox Tanpa Friksi:** Pengunjung maupun juri bisa langsung merasakan _"Aha! Moment"_ dalam 10 detik pertama di halaman utama tanpa harus _login_ terlebih dahulu.
- **Dampak SDG 4 (Quality Education):** Memeratakan akses alat peraga pemrograman visual berkualitas tinggi bagi pelajar di mana saja tanpa perlu instalasi _debugger_ lokal yang berat.

---

## Keunggulan Kompetitif (Why CodeArena?)

CodeArena menggabungkan kekuatan visualisasi ala _Python Tutor_ dengan mekanik tantangan ala _Codewars_ dan _LeetCode_, lalu melengkapinya dengan interaksi yang belum dimiliki kompetitor:

| Fitur / Kapabilitas                                 | Python Tutor | Codewars / LeetCode |      **CodeArena**       |
| :-------------------------------------------------- | :----------: | :-----------------: | :----------------------: |
| Visualisasi _Call Stack_ & _Heap_                   | ✅ (UI Kaku) |         ❌          | ✅ **(Modern & 60 FPS)** |
| **Crime Scene Debugger** (_Drag-to-Fix Pointer_)    |      ❌      |         ❌          |    ✅ **(Eksklusif)**    |
| Mode **Solo Training** + _Cloud Draft Auto-Save_    |      ❌      |         ✅          |            ✅            |
| Mode **Party Multiplayer (1v1 – 5v5)**              |      ❌      |         ❌          |            ✅            |
| **Turnamen** (Hingga 100 Pemain, Public/Private)    |      ❌      |    ✅ (Terbatas)    |            ✅            |
| **AI Flow Explanation** dengan _Ethical Guardrails_ |      ❌      |         ❌          |            ✅            |
| Tautan Berbagi Sesi Trace (_Shareable Traces_)      |      ✅      |         ❌          |            ✅            |

---

## Fitur Utama & Mode Permainan

### 1. Visual Execution & Crime Scene Debugger

- **Client-Side Web Worker Tracer:** Menjalankan dan memvisualisasikan eksekusi kode dengan aman dan mulus (60 FPS) langsung di browser, responsif untuk layar desktop maupun _mobile_.
- **Crime Scene Debugger (`crime_scene_enabled`):** Mekanik khas di mana pengguna memperbaiki _bug_ bukan sekadar mengetik ulang kode, melainkan dengan **menyeret panah _pointer_ langsung di atas kanvas visual** (`pointerPatcher.ts`).
- **Shareable Trace Sessions:** Bagikan tautan hasil penelusuran memori (`shared_traces` via `/api/v1/traces/*`) ke dosen, mentor, atau teman satu tim.
- **AI Step-by-Step Flow Assistant:** Didukung `@google/genai` pada `/api/v1/ai/explain-step` dengan _Redis caching_ untuk menjelaskan alur eksekusi secara konseptual tanpa langsung membocorkan kunci jawaban.

### 2. Mode Tantangan & Kolaborasi

- **Singleplayer / Solo Training Mode:** Terinspirasi dari _Codewars_, pengguna terautentikasi dapat berlatih mandiri dengan fitur _Cloud Draft Auto-Saving_ (`PUT /api/v1/cases/:id/draft`), rekomendasi adaptif **"Train Next ->"** (`GET /api/v1/cases/recommended`), progres XP & _streak_ (`solo_solved`), serta membuka solusi komunitas (_"Visualize This Solution"_) setelah berhasil menyelesaikan kasus.
- **Multiplayer Party (1v1 hingga 5v5):** Buat ruang tanding atau kolaborasi bersama teman dalam format **1v1, 2v2, 3v3, 4v4, hingga 5v5** dengan sistem undangan langsung.
- **Tournaments (Maks. 100 Pemain):** Selenggarakan atau ikuti kompetisi pemrograman berskala besar, baik secara terbuka (**Public**) maupun tertutup (**Private** dengan undangan).

### 3. Unified Creator Studio & Manajemen Pengguna

- **Peran Terpadu (Creator & Solver):** Satu akun dapat membuat kasus/masalah/tugas (_Public_ atau _Private_), mengundang peserta, sekaligus bertanding sebagai _Solver_.
- **Autentikasi, Statistik & Pengaturan:** Login cepat menggunakan **Google OAuth** (`better-auth`), dilengkapi halaman _Statistics_ (melacak performa `SOLO`, `PARTY`, dan `TOURNAMENT`) serta _Settings_ (termasuk kontrol privasi `share_solo_solutions`).

---

## Arsitektur Sistem & Tech Stack

```text
[ Browser: React + TypeScript + Tailwind CSS v4 ]
       │
       ├──► Client-Side Web Worker (Execution Tracer & Crime Scene Canvas)
       │
       ▼ (HTTPS REST API & WebSocket)
[ Backend: Hono Node.js v4 on Vercel ]
       ├──► Auth: Better Auth (Google OAuth)
       ├──► Validation: Zod v4
       ├──► Database: PostgreSQL + Drizzle ORM
       └──► Cache & AI: Redis + @google/genai (with Ethical Guardrails)
```

### Manifest Teknologi Utama

- **Frontend:** React, TypeScript, Tailwind CSS (`^4.3.5`), HTML5 Canvas / SVG, Web Worker.
- **Backend:** Hono Node.js (`^4.13.23`), Zod (`^4.6.7`), Better Auth (`^1.7.29`).
- **Data & Infrastruktur:** PostgreSQL, Drizzle ORM (`^0.45.4`), Redis, `@google/genai`, dan **Vercel** (Full-stack Deployment).

---

## Panduan Instalasi & Pengembangan Lokal

### Prasyarat

Pastikan perangkat sudah terpasang **Node.js `>= 20.0`**, **PostgreSQL**, dan **Redis**.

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
   - `REDIS_URL` — Koneksi Redis untuk _caching_
   - `BETTER_AUTH_SECRET` — Kunci rahasia sesi
   - `GOOGLE_CLIENT_ID` & `GOOGLE_CLIENT_SECRET` — Kredensial Google OAuth
   - `GEMINI_API_KEY` — API Key untuk fitur _AI Flow Explanation_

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

- [x] **Dibangun dari Nol (_From Scratch_):** Seluruh _execution visualizer_, kanvas _Crime Scene Debugger_, sistem _Party_, dan _Tournament_ ditulis mandiri tanpa _website builder_ atau template instan.
- [x] **Ethical AI Guardrails:** Fitur AI hanya bertindak sebagai asisten penjelas alur eksekusi langkah-demi-langkah, bukan mesin inti permainan, dan dilindungi _guardrails_ agar tetap menjaga nilai edukasi.
- [x] **Ready to Use & Responsif:** Di-deploy penuh di **Vercel** dan dioptimalkan untuk layar desktop maupun perangkat seluler.

---

## Tim Pengembang

| Nama                        | GitHub           | Fokus Kontribusi                                                      |
| :-------------------------- | :--------------- | :-------------------------------------------------------------------- |
| **Raihan Rizky Adriansyah** | `Reyy344`        | Frontend, Visual Memory Debugger (_Web Worker_), & Crime Scene Canvas |
| **Rizky Sugiharto**         | `RizkySugiharto` | Backend (Hono v4), Drizzle ORM, WebSocket Party/Tournament, & Vercel  |
| **Mohammad Aqil Athvihaz**  | `Aqil-Atepi`     | UI/UX Design System, User Flow, & Quality Assurance                   |
