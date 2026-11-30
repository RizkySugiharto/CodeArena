import React, { useEffect, useRef } from "react";
import { FcGoogle } from "react-icons/fc";

interface CodeArenaLoginProps {
  onGoogleSignIn?: () => void;
}

const CHARSET =
  "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789";

const MatrixBackground: React.FC = () => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    let animationFrameId: number;
    const columnSpacing = 68; // Jarak horizontal antar kolom karakter
    const rowHeight = 24; // Jarak vertikal antar karakter
    const fontSize = 15;

    let columns = 0;
    let drops: number[] = [];

    const initCanvas = () => {
      canvas.width = window.innerWidth;
      canvas.height = window.innerHeight;

      columns = Math.floor(canvas.width / columnSpacing) + 1;
      const maxRows = Math.ceil(canvas.height / rowHeight);

      // Mulai dari posisi acak agar layar langsung terisi saat pertama render
      drops = Array.from({ length: columns }, () =>
        Math.floor(Math.random() * maxRows),
      );

      // Isi background awal dengan hijau sangat gelap
      ctx.fillStyle = "#021205";
      ctx.fillRect(0, 0, canvas.width, canvas.height);
    };

    initCanvas();
    window.addEventListener("resize", initCanvas);

    let lastTime = 0;
    const fpsInterval = 65; // Kecepatan jatuh karakter (ms per frame)

    const draw = (currentTime: number) => {
      animationFrameId = requestAnimationFrame(draw);

      const elapsed = currentTime - lastTime;
      if (elapsed < fpsInterval) return;
      lastTime = currentTime - (elapsed % fpsInterval);

      // Efek trail/memudar lembut
      ctx.fillStyle = "rgba(2, 18, 5, 0.14)";
      ctx.fillRect(0, 0, canvas.width, canvas.height);

      ctx.font = `600 ${fontSize}px "JetBrains Mono", "Fira Code", monospace`;
      ctx.textAlign = "center";

      for (let i = 0; i < drops.length; i++) {
        const char = CHARSET[Math.floor(Math.random() * CHARSET.length)];
        const x = i * columnSpacing + columnSpacing / 2;
        const y = drops[i] * rowHeight;

        // Glow hijau neon
        ctx.shadowColor = "rgba(0, 255, 65, 0.5)";
        ctx.shadowBlur = 6;
        ctx.fillStyle = "#00e639";
        ctx.fillText(char, x, y);

        // Reset shadow agar fillRect berikutnya tetap bersih
        ctx.shadowBlur = 0;

        if (y > canvas.height && Math.random() > 0.96) {
          drops[i] = 0;
        }
        drops[i]++;
      }
    };

    animationFrameId = requestAnimationFrame(draw);

    return () => {
      cancelAnimationFrame(animationFrameId);
      window.removeEventListener("resize", initCanvas);
    };
  }, []);

  return (
    <canvas
      ref={canvasRef}
      className="fixed inset-0 h-full w-full bg-[#021205]"
      aria-hidden="true"
    />
  );
};

export const LoginPage: React.FC<CodeArenaLoginProps> = ({
  onGoogleSignIn,
}) => {
  return (
    <div className="relative flex min-h-screen w-full items-center justify-center overflow-hidden bg-[#021205] px-4">
      <MatrixBackground />

      <div className="relative z-10 w-full max-w-[360px] rounded-2xl bg-black px-9 py-11 shadow-[0_0_60px_rgba(0,0,0,0.95)]">
        <h1 className="select-none text-center text-2xl font-bold italic tracking-[0.28em] text-[#00ff41] drop-shadow-[0_0_10px_rgba(0,255,65,0.45)]">
          CODE/ARENA
        </h1>

        <div className="my-6 h-[1px] w-full bg-[#00ff41]/55" />
        <button
          type="button"
          onClick={onGoogleSignIn}
          className="flex w-full cursor-pointer items-center justify-center gap-3 rounded-full bg-white px-5 py-3 text-neutral-900 shadow-md transition-all duration-200 hover:scale-[1.02] hover:bg-neutral-100 active:scale-[0.98]"
        >
          <FcGoogle className="h-5 w-5 shrink-0" />
          <span className="font-mono text-[11px] font-bold uppercase tracking-[0.18em] text-neutral-900">
            SIGN IN WITH GOOGLE
          </span>
        </button>
      </div>
    </div>
  );
};
