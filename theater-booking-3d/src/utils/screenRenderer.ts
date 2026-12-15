import { ScreenTheme } from "../types/theater";

interface Star {
  x: number;
  y: number;
  z: number;
  size: number;
}

const STARS: Star[] = Array.from({ length: 85 }, (_, i) => ({
  x: ((i * 7919) % 1000) / 1000 - 0.5,
  y: ((i * 6271) % 1000) / 1000 - 0.5,
  z: ((i * 3571) % 1000) / 1000,
  size: 0.7 + ((i * 13) % 2),
}));

const RAIN_DROPS = Array.from({ length: 42 }, (_, i) => ({
  x: (i * 4219) % 640,
  y: (i * 1973) % 300,
  len: 10 + (i % 14),
  speed: 8 + (i % 5),
}));

export function renderScreenFrame(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  timeSec: number,
  theme: ScreenTheme,
  movieTitle: string,
  showCalibrationGrid: boolean
): { bounceColorHex: string } {
  ctx.save();
  let bounceColorHex = "#60a5fa";

  if (theme === "scifi") {
    bounceColorHex = "#38bdf8";
    const bg = ctx.createRadialGradient(
      width * 0.5,
      height * 0.75,
      width * 0.05,
      width * 0.5,
      height * 0.5,
      width * 0.85
    );
    bg.addColorStop(0, "#0b2e4d");
    bg.addColorStop(0.5, "#061324");
    bg.addColorStop(1, "#02050c");
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, width, height);

    STARS.forEach((s, idx) => {
      const drift = (s.z + timeSec * 0.03) % 1;
      const sx = width * 0.5 + (s.x / (0.28 + drift)) * width * 0.52;
      const sy = height * 0.42 + (s.y / (0.28 + drift)) * height * 0.52;
      if (sx < 0 || sx > width || sy < 0 || sy > height) return;
      const alpha = Math.min(0.85, 0.2 + (1 - drift) * 0.65);
      ctx.fillStyle =
        idx % 7 === 0 ? `rgba(147, 197, 253, ${alpha})` : `rgba(241, 245, 249, ${alpha})`;
      ctx.beginPath();
      ctx.arc(sx, sy, s.size * (1.1 - drift * 0.4), 0, Math.PI * 2);
      ctx.fill();
    });

    const planetY = height * 1.48;
    const planetR = width * 0.68;
    const atm = ctx.createRadialGradient(
      width * 0.5,
      planetY,
      planetR * 0.94,
      width * 0.5,
      planetY,
      planetR * 1.06
    );
    atm.addColorStop(0, "rgba(14, 165, 233, 0)");
    atm.addColorStop(0.45, "rgba(56, 189, 248, 0.78)");
    atm.addColorStop(0.75, "rgba(212, 168, 83, 0.35)");
    atm.addColorStop(1, "rgba(2, 6, 23, 0)");
    ctx.fillStyle = atm;
    ctx.beginPath();
    ctx.arc(width * 0.5, planetY, planetR * 1.06, Math.PI, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = "#030712";
    ctx.beginPath();
    ctx.arc(width * 0.5, planetY, planetR * 0.985, Math.PI, Math.PI * 2);
    ctx.fill();

    const flareX = width * (0.5 + Math.sin(timeSec * 0.3) * 0.1);
    const flareY = height * 0.69;
    const sunGrad = ctx.createRadialGradient(flareX, flareY, 1, flareX, flareY, 70);
    sunGrad.addColorStop(0, "rgba(255, 255, 255, 0.9)");
    sunGrad.addColorStop(0.25, "rgba(147, 197, 253, 0.55)");
    sunGrad.addColorStop(1, "rgba(56, 189, 248, 0)");
    ctx.fillStyle = sunGrad;
    ctx.fillRect(0, 0, width, height);
  } else if (theme === "cyberpunk") {
    bounceColorHex = "#d4a853";
    const bg = ctx.createLinearGradient(0, 0, 0, height);
    bg.addColorStop(0, "#110818");
    bg.addColorStop(0.6, "#1f0e26");
    bg.addColorStop(1, "#09080f");
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, width, height);

    const moonGrad = ctx.createRadialGradient(
      width * 0.5,
      height * 0.42,
      6,
      width * 0.5,
      height * 0.42,
      105
    );
    moonGrad.addColorStop(0, "rgba(231, 196, 122, 0.85)");
    moonGrad.addColorStop(0.5, "rgba(217, 119, 6, 0.35)");
    moonGrad.addColorStop(1, "rgba(217, 119, 6, 0)");
    ctx.fillStyle = moonGrad;
    ctx.beginPath();
    ctx.arc(width * 0.5, height * 0.42, 105, 0, Math.PI * 2);
    ctx.fill();

    const buildings = [
      { x: 25, w: 48, h: 125 },
      { x: 82, w: 60, h: 165 },
      { x: 152, w: 44, h: 105 },
      { x: 205, w: 66, h: 185 },
      { x: 380, w: 62, h: 170 },
      { x: 452, w: 48, h: 130 },
      { x: 510, w: 68, h: 190 },
      { x: 586, w: 42, h: 115 },
    ];
    buildings.forEach((b, i) => {
      const top = height - b.h;
      ctx.fillStyle = "#07070c";
      ctx.fillRect(b.x, top, b.w, b.h);
      ctx.fillStyle = i % 2 === 0 ? "rgba(212, 168, 83, 0.55)" : "rgba(147, 197, 253, 0.45)";
      ctx.fillRect(b.x + 6, top + 10, b.w - 12, 3);
    });

    ctx.strokeStyle = "rgba(226, 232, 240, 0.22)";
    ctx.lineWidth = 1;
    RAIN_DROPS.forEach((r) => {
      const ry = (r.y + timeSec * r.speed * 26) % height;
      ctx.beginPath();
      ctx.moveTo(r.x, ry);
      ctx.lineTo(r.x - 3, ry + r.len);
      ctx.stroke();
    });
  } else if (theme === "coastal") {
    bounceColorHex = "#fb923c";
    const sky = ctx.createLinearGradient(0, 0, 0, height * 0.65);
    sky.addColorStop(0, "#1c1917");
    sky.addColorStop(0.5, "#7c2d12");
    sky.addColorStop(1, "#fdba74");
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, width, height * 0.65);

    const sunX = width * 0.5;
    const sunY = height * 0.56 + Math.sin(timeSec * 0.3) * 4;
    const sun = ctx.createRadialGradient(sunX, sunY, 5, sunX, sunY, 85);
    sun.addColorStop(0, "#fffbeb");
    sun.addColorStop(0.35, "rgba(253, 224, 71, 0.78)");
    sun.addColorStop(1, "rgba(251, 146, 60, 0)");
    ctx.fillStyle = sun;
    ctx.beginPath();
    ctx.arc(sunX, sunY, 85, 0, Math.PI * 2);
    ctx.fill();

    const sea = ctx.createLinearGradient(0, height * 0.62, 0, height);
    sea.addColorStop(0, "#431407");
    sea.addColorStop(0.45, "#09090b");
    sea.addColorStop(1, "#050507");
    ctx.fillStyle = sea;
    ctx.fillRect(0, height * 0.62, width, height * 0.38);

    for (let row = 0; row < 10; row++) {
      const y = height * 0.65 + row * 9;
      const w = Math.max(14, 120 - row * 7 + Math.sin(timeSec * 1.8 + row) * 14);
      ctx.fillStyle = `rgba(253, 224, 71, ${0.38 - row * 0.025})`;
      ctx.fillRect(sunX - w / 2 + Math.sin(timeSec * 1.2 + row) * 8, y, w, 2);
    }
  } else {
    bounceColorHex = "#34d399";
    const bg = ctx.createRadialGradient(
      width * 0.5,
      height * 0.5,
      20,
      width * 0.5,
      height * 0.5,
      width * 0.7
    );
    bg.addColorStop(0, "#064e3b");
    bg.addColorStop(0.55, "#022c22");
    bg.addColorStop(1, "#030712");
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, width, height);

    ctx.save();
    ctx.translate(width * 0.5, height * 0.48);
    [70, 48, 28].forEach((r, idx) => {
      ctx.save();
      ctx.rotate(timeSec * (idx % 2 === 0 ? 0.35 : -0.5));
      ctx.strokeStyle = idx === 1 ? "#6ee7b7" : "rgba(110, 231, 183, 0.45)";
      ctx.lineWidth = idx === 1 ? 2.5 : 1.5;
      ctx.setLineDash([14, 8]);
      ctx.beginPath();
      ctx.arc(0, 0, r, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    });
    ctx.restore();
  }

  // Subtle vignette
  const vig = ctx.createRadialGradient(
    width * 0.5,
    height * 0.5,
    width * 0.25,
    width * 0.5,
    height * 0.5,
    width * 0.75
  );
  vig.addColorStop(0, "rgba(0,0,0,0)");
  vig.addColorStop(1, "rgba(0,0,0,0.58)");
  ctx.fillStyle = vig;
  ctx.fillRect(0, 0, width, height);

  // Clean film title
  ctx.textAlign = "center";
  ctx.fillStyle = "rgba(255, 255, 255, 0.9)";
  ctx.font = '600 22px "Inter", sans-serif';
  ctx.shadowColor = "rgba(0,0,0,0.75)";
  ctx.shadowBlur = 10;
  ctx.fillText(movieTitle, width * 0.5, height * 0.5);

  if (showCalibrationGrid) {
    ctx.shadowBlur = 0;
    ctx.strokeStyle = "rgba(212, 168, 83, 0.65)";
    ctx.lineWidth = 1.5;
    ctx.setLineDash([6, 5]);
    ctx.strokeRect(24, 32, width - 48, height - 64);
    ctx.setLineDash([]);
    ctx.beginPath();
    ctx.moveTo(width * 0.5 - 12, height * 0.5);
    ctx.lineTo(width * 0.5 + 12, height * 0.5);
    ctx.moveTo(width * 0.5, height * 0.5 - 12);
    ctx.lineTo(width * 0.5, height * 0.5 + 12);
    ctx.stroke();
  }

  ctx.restore();
  return { bounceColorHex };
}
