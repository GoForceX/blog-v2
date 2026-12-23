interface RGB {
  r: number;
  g: number;
  b: number;
}

interface Ripple {
  x: number;
  y: number;
  start: number;
  maxRadius: number;
  duration: number;
  bandWidth: number;
  intensity: number;
}

const GRID_SPACING = 24;
const BASE_RADIUS = 1;
const MAX_RIPPLE_RADIUS = 2.3;
const MOVE_SPAWN_DISTANCE = 32;
const MAX_RIPPLES = 16;

const MOVE_RIPPLE = {
  maxRadius: 115,
  duration: 540,
  bandWidth: 34,
  intensity: 0.36,
};

const CLICK_RIPPLE = {
  maxRadius: 300,
  duration: 840,
  bandWidth: 56,
  intensity: 0.95,
};

function parseCssColor(value: string, fallback: RGB): RGB {
  const hex = value.trim();
  if (hex.startsWith("#")) {
    const clean = hex.slice(1);
    const full =
      clean.length === 3
        ? clean
            .split("")
            .map(c => c + c)
            .join("")
        : clean;
    if (full.length === 6) {
      const n = Number.parseInt(full, 16);
      if (!Number.isNaN(n)) {
        return { r: (n >> 16) & 255, g: (n >> 8) & 255, b: n & 255 };
      }
    }
  }
  const rgbMatch = hex.match(/rgba?\((\d+)[,\s]+(\d+)[,\s]+(\d+)/);
  if (rgbMatch) {
    return {
      r: Number(rgbMatch[1]),
      g: Number(rgbMatch[2]),
      b: Number(rgbMatch[3]),
    };
  }
  return fallback;
}

function initDotGrid(): void {
  const win = window as unknown as { __dotGridBound?: boolean };
  if (win.__dotGridBound) return;

  const canvas = document.getElementById(
    "bg-dots-canvas"
  ) as HTMLCanvasElement | null;
  if (!canvas) return;

  const ctx = canvas.getContext("2d");
  if (!ctx) return;

  win.__dotGridBound = true;

  const reducedMotion = window.matchMedia(
    "(prefers-reduced-motion: reduce)"
  ).matches;
  const finePointer = window.matchMedia("(pointer: fine)").matches;

  let width = 0;
  let height = 0;
  let dpr = 1;
  let fgColor: RGB = { r: 40, g: 39, b: 40 };
  let accentColor: RGB = { r: 0, g: 108, b: 172 };

  let lastMoveX = -9999;
  let lastMoveY = -9999;
  const ripples: Ripple[] = [];
  let rafId = 0;

  function syncThemeColors(): void {
    const styles = getComputedStyle(document.documentElement);
    fgColor = parseCssColor(styles.getPropertyValue("--foreground"), fgColor);
    accentColor = parseCssColor(
      styles.getPropertyValue("--accent"),
      accentColor
    );
  }

  function resize(): void {
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    width = window.innerWidth;
    height = window.innerHeight;
    canvas!.width = Math.floor(width * dpr);
    canvas!.height = Math.floor(height * dpr);
    ctx!.setTransform(dpr, 0, 0, dpr, 0, 0);
    drawFrame(performance.now());
  }

  function drawFrame(now: number): void {
    ctx!.clearRect(0, 0, width, height);

    const cols = Math.ceil(width / GRID_SPACING) + 1;
    const rows = Math.ceil(height / GRID_SPACING) + 1;
    const offsetX = ((width % GRID_SPACING) / 2) | 0;
    const offsetY = ((height % GRID_SPACING) / 2) | 0;

    for (let i = ripples.length - 1; i >= 0; i--) {
      if (now - ripples[i].start > ripples[i].duration) {
        ripples.splice(i, 1);
      }
    }

    const cx = width * 0.5;
    const cy = height * 0.42;
    const maxEdgeDist = Math.hypot(cx, height * 0.65) || 1;
    const hasRipples = !reducedMotion && ripples.length > 0;

    for (let row = 0; row < rows; row++) {
      const y = offsetY + row * GRID_SPACING;
      for (let col = 0; col < cols; col++) {
        const x = offsetX + col * GRID_SPACING;

        const edgeRatio = Math.min(Math.hypot(x - cx, y - cy) / maxEdgeDist, 1);
        const baseAlpha = 0.14 * (1 - 0.55 * edgeRatio * edgeRatio);

        let energy = 0;

        if (hasRipples) {
          for (const rp of ripples) {
            const progress = (now - rp.start) / rp.duration;
            if (progress < 0 || progress > 1) continue;
            const eased = 1 - (1 - progress) * (1 - progress);
            const currentRadius = eased * rp.maxRadius;
            const dist = Math.hypot(x - rp.x, y - rp.y);
            const band = Math.abs(dist - currentRadius);
            if (band < rp.bandWidth) {
              const ring = 1 - band / rp.bandWidth;
              const fade = 1 - progress;
              energy = Math.max(energy, ring * ring * fade * rp.intensity);
            }
          }
        }

        const r = Math.round(
          fgColor.r + (accentColor.r - fgColor.r) * energy
        );
        const g = Math.round(
          fgColor.g + (accentColor.g - fgColor.g) * energy
        );
        const b = Math.round(
          fgColor.b + (accentColor.b - fgColor.b) * energy
        );
        const alpha = baseAlpha + (0.8 - baseAlpha) * energy;
        const radius =
          BASE_RADIUS + (MAX_RIPPLE_RADIUS - BASE_RADIUS) * energy;

        ctx!.fillStyle = `rgba(${r}, ${g}, ${b}, ${alpha.toFixed(3)})`;
        ctx!.beginPath();
        ctx!.arc(x, y, radius, 0, Math.PI * 2);
        ctx!.fill();
      }
    }
  }

  function spawnRipple(
    x: number,
    y: number,
    preset: typeof MOVE_RIPPLE
  ): void {
    if (ripples.length >= MAX_RIPPLES) {
      ripples.shift();
    }
    ripples.push({
      x,
      y,
      start: performance.now(),
      ...preset,
    });
    if (!rafId) {
      rafId = requestAnimationFrame(tick);
    }
  }

  function tick(now: number): void {
    rafId = 0;
    drawFrame(now);
    if (!reducedMotion && ripples.length > 0) {
      rafId = requestAnimationFrame(tick);
    }
  }

  syncThemeColors();
  resize();

  window.addEventListener("resize", resize, { passive: true });

  const observer = new MutationObserver(() => {
    syncThemeColors();
    drawFrame(performance.now());
  });
  observer.observe(document.documentElement, {
    attributes: true,
    attributeFilter: ["data-theme"],
  });

  if (!reducedMotion) {
    if (finePointer) {
      window.addEventListener(
        "pointermove",
        e => {
          const dist = Math.hypot(e.clientX - lastMoveX, e.clientY - lastMoveY);
          if (dist >= MOVE_SPAWN_DISTANCE) {
            lastMoveX = e.clientX;
            lastMoveY = e.clientY;
            spawnRipple(e.clientX, e.clientY, MOVE_RIPPLE);
          }
        },
        { passive: true }
      );
    }

    window.addEventListener(
      "pointerdown",
      e => {
        spawnRipple(e.clientX, e.clientY, CLICK_RIPPLE);
      },
      { passive: true }
    );
  }
}

initDotGrid();
