import * as THREE from 'three';
import type { ProceduralTextureId } from '@/types';

export type ExtendedProceduralTextureId =
  | ProceduralTextureId
  | 'earth_clouds'
  | 'earth_night';

const TEX_WIDTH = 512;
const TEX_HEIGHT = 256;

/** Deterministic seeded PRNG (Mulberry32) */
function createRng(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function hash2Periodic(ix: number, iy: number, periodX: number, seed: number): number {
  const x = ((ix % periodX) + periodX) % periodX;
  const y = iy;
  let h = Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(seed, 1442695041);
  h = (h ^ (h >>> 13)) >>> 0;
  h = Math.imul(h, 1274126177) >>> 0;
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

function smoothstep(t: number): number {
  return t * t * (3 - 2 * t);
}

/** Seamless horizontal value noise for equirectangular planet textures */
function valueNoisePeriodic(
  u: number,
  v: number,
  freqX: number,
  freqY: number,
  seed: number
): number {
  const x = u * freqX;
  const y = v * freqY;
  const x0 = Math.floor(x);
  const y0 = Math.floor(y);
  const fx = smoothstep(x - x0);
  const fy = smoothstep(y - y0);

  const a = hash2Periodic(x0, y0, freqX, seed);
  const b = hash2Periodic(x0 + 1, y0, freqX, seed);
  const c = hash2Periodic(x0, y0 + 1, freqX, seed);
  const d = hash2Periodic(x0 + 1, y0 + 1, freqX, seed);

  const ab = a + (b - a) * fx;
  const cd = c + (d - c) * fx;
  return ab + (cd - ab) * fy;
}

function fbmPeriodic(
  u: number,
  v: number,
  baseFreqX: number,
  baseFreqY: number,
  octaves: number,
  seed: number
): number {
  let sum = 0;
  let amp = 0.5;
  let norm = 0;
  let fx = baseFreqX;
  let fy = baseFreqY;
  for (let i = 0; i < octaves; i++) {
    sum += valueNoisePeriodic(u, v, fx, fy, seed + i * 97) * amp;
    norm += amp;
    amp *= 0.5;
    fx *= 2;
    fy *= 2;
  }
  return sum / norm;
}

function clampByte(n: number): number {
  return n < 0 ? 0 : n > 255 ? 255 : Math.round(n);
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

function mixRgb(
  c1: [number, number, number],
  c2: [number, number, number],
  t: number
): [number, number, number] {
  const k = Math.max(0, Math.min(1, t));
  return [lerp(c1[0], c2[0], k), lerp(c1[1], c2[1], k), lerp(c1[2], c2[2], k)];
}

function hexToRgb(hex: string): [number, number, number] {
  const clean = hex.replace('#', '');
  const n = parseInt(clean, 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

function makeCanvas(): { canvas: HTMLCanvasElement; ctx: CanvasRenderingContext2D } {
  const canvas = document.createElement('canvas');
  canvas.width = TEX_WIDTH;
  canvas.height = TEX_HEIGHT;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Could not acquire 2D canvas context for procedural planet texture.');
  }
  return { canvas, ctx };
}

function earthElevation(u: number, v: number): number {
  const n1 = fbmPeriodic(u, v, 4, 2, 5, 101);
  const n2 = fbmPeriodic(u + 0.37, v + 0.19, 8, 4, 3, 211);
  const warp = (n2 - 0.5) * 0.22;
  return fbmPeriodic(u + warp * 0.4, v, 5, 3, 4, 307) * 0.72 + n1 * 0.28;
}

function generateEarth(ctx: CanvasRenderingContext2D): void {
  const img = ctx.createImageData(TEX_WIDTH, TEX_HEIGHT);
  const data = img.data;

  const deepOcean = hexToRgb('#0E3B78');
  const midOcean = hexToRgb('#1A6BC7');
  const shelf = hexToRgb('#30B2D4');
  const beach = hexToRgb('#C8B07B');
  const forest = hexToRgb('#4D9E63');
  const deepForest = hexToRgb('#2F7A4D');
  const desert = hexToRgb('#C9AD74');
  const mountain = hexToRgb('#8D8170');
  const ice = hexToRgb('#EEF4FF');

  for (let y = 0; y < TEX_HEIGHT; y++) {
    const v = (y + 0.5) / TEX_HEIGHT;
    const lat = Math.abs(v - 0.5) * 2; // 0 equator .. 1 pole
    for (let x = 0; x < TEX_WIDTH; x++) {
      const u = x / TEX_WIDTH;
      const e = earthElevation(u, v);
      const moisture = fbmPeriodic(u + 0.12, v, 6, 3, 3, 503);
      const polarFactor = Math.max(0, Math.min(1, (lat - 0.80 + (e - 0.5) * 0.18) / 0.12));

      let rgb: [number, number, number];
      if (e < 0.515) {
        const depthT = Math.max(0, Math.min(1, (e - 0.22) / 0.295));
        rgb = mixRgb(deepOcean, midOcean, Math.pow(depthT, 0.85));
        if (e > 0.46) {
          const coastT = (e - 0.46) / 0.055;
          rgb = mixRgb(rgb, shelf, coastT * 0.85);
        }
      } else {
        const h = (e - 0.515) / 0.485;
        // Subtropical dry ochre belt
        const dryBelt = Math.exp(-Math.pow((lat - 0.34) / 0.16, 2));
        const aridity = Math.max(0, Math.min(1, dryBelt * 0.72 + (1 - moisture) * 0.48 - 0.22));
        const lush = mixRgb(forest, deepForest, moisture * 0.7);
        rgb = mixRgb(lush, desert, aridity * 0.82);

        if (h < 0.06) {
          rgb = mixRgb(beach, rgb, h / 0.06);
        } else if (h > 0.48) {
          rgb = mixRgb(rgb, mountain, Math.min(1, (h - 0.48) / 0.35));
        }
        if (h > 0.74) {
          rgb = mixRgb(rgb, ice, Math.min(1, (h - 0.74) / 0.18));
        }
      }

      if (polarFactor > 0) {
        rgb = mixRgb(rgb, ice, polarFactor * 0.94);
      }

      const idx = (y * TEX_WIDTH + x) * 4;
      data[idx] = clampByte(rgb[0]);
      data[idx + 1] = clampByte(rgb[1]);
      data[idx + 2] = clampByte(rgb[2]);
      data[idx + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
}

function generateEarthClouds(ctx: CanvasRenderingContext2D): void {
  const img = ctx.createImageData(TEX_WIDTH, TEX_HEIGHT);
  const data = img.data;

  for (let y = 0; y < TEX_HEIGHT; y++) {
    const v = (y + 0.5) / TEX_HEIGHT;
    const swirlBias = Math.sin(v * Math.PI * 5) * 0.06;
    for (let x = 0; x < TEX_WIDTH; x++) {
      const u = x / TEX_WIDTH;
      const n1 = fbmPeriodic(u + swirlBias, v, 6, 4, 4, 709);
      const n2 = fbmPeriodic(u - swirlBias * 0.6 + 0.23, v, 10, 6, 3, 811);
      const density = n1 * 0.68 + n2 * 0.32;
      const band = 0.88 + Math.cos(v * Math.PI * 4) * 0.12;
      const alphaRaw = (density * band - 0.50) / 0.26;
      const alpha = Math.max(0, Math.min(1, alphaRaw));

      const idx = (y * TEX_WIDTH + x) * 4;
      data[idx] = 242;
      data[idx + 1] = 247;
      data[idx + 2] = 255;
      data[idx + 3] = clampByte(alpha * 195);
    }
  }
  ctx.putImageData(img, 0, 0);
}

function generateEarthNight(ctx: CanvasRenderingContext2D): void {
  const img = ctx.createImageData(TEX_WIDTH, TEX_HEIGHT);
  const data = img.data;
  const rng = createRng(99173);

  const nightBase = hexToRgb('#091026');
  const nightLand = hexToRgb('#111A36');

  for (let y = 0; y < TEX_HEIGHT; y++) {
    const v = (y + 0.5) / TEX_HEIGHT;
    const lat = Math.abs(v - 0.5) * 2;
    for (let x = 0; x < TEX_WIDTH; x++) {
      const u = x / TEX_WIDTH;
      const e = earthElevation(u, v);
      const isLand = e > 0.525;
      const rgb = isLand ? nightLand : nightBase;
      const idx = (y * TEX_WIDTH + x) * 4;
      data[idx] = rgb[0];
      data[idx + 1] = rgb[1];
      data[idx + 2] = rgb[2];
      data[idx + 3] = 255;

      if (isLand && lat < 0.72) {
        const urban = fbmPeriodic(u, v, 14, 7, 2, 1301);
        if (urban > 0.64 && rng() < 0.28) {
          const glow = 0.6 + rng() * 0.4;
          data[idx] = clampByte(255 * glow);
          data[idx + 1] = clampByte(206 * glow);
          data[idx + 2] = clampByte(115 * glow);
        }
      }
    }
  }
  ctx.putImageData(img, 0, 0);
}

function drawCrater(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  r: number,
  rays: boolean,
  rng: () => number
): void {
  // Optional bright ejecta rays for hero craters
  if (rays) {
    const rayCount = 9 + Math.floor(rng() * 5);
    ctx.save();
    for (let i = 0; i < rayCount; i++) {
      const ang = (i / rayCount) * Math.PI * 2 + (rng() - 0.5) * 0.35;
      const len = r * (2.3 + rng() * 2.4);
      const grad = ctx.createLinearGradient(
        cx,
        cy,
        cx + Math.cos(ang) * len,
        cy + Math.sin(ang) * len
      );
      grad.addColorStop(0, 'rgba(232, 236, 244, 0.28)');
      grad.addColorStop(1, 'rgba(232, 236, 244, 0)');
      ctx.strokeStyle = grad;
      ctx.lineWidth = Math.max(1.2, r * 0.22);
      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(ang) * r * 0.9, cy + Math.sin(ang) * r * 0.9);
      ctx.lineTo(cx + Math.cos(ang) * len, cy + Math.sin(ang) * len);
      ctx.stroke();
    }
    ctx.restore();
  }

  // Sunlit rim highlight
  const rimGrad = ctx.createRadialGradient(cx - r * 0.2, cy - r * 0.2, r * 0.65, cx, cy, r * 1.18);
  rimGrad.addColorStop(0, 'rgba(222, 226, 232, 0.42)');
  rimGrad.addColorStop(0.55, 'rgba(210, 214, 222, 0.20)');
  rimGrad.addColorStop(1, 'rgba(210, 214, 222, 0)');
  ctx.fillStyle = rimGrad;
  ctx.beginPath();
  ctx.arc(cx, cy, r * 1.18, 0, Math.PI * 2);
  ctx.fill();

  // Inner crater shadow and floor
  const floorGrad = ctx.createRadialGradient(cx - r * 0.16, cy - r * 0.16, r * 0.08, cx, cy, r);
  floorGrad.addColorStop(0, 'rgba(130, 136, 146, 0.55)');
  floorGrad.addColorStop(0.75, 'rgba(84, 89, 98, 0.62)');
  floorGrad.addColorStop(1, 'rgba(68, 72, 82, 0.0)');
  ctx.fillStyle = floorGrad;
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.fill();

  // Bright opposite inner lip
  ctx.strokeStyle = 'rgba(226, 230, 238, 0.45)';
  ctx.lineWidth = Math.max(1, r * 0.1);
  ctx.beginPath();
  ctx.arc(cx, cy, r * 0.9, Math.PI * 0.85, Math.PI * 1.75);
  ctx.stroke();
}

function generateMoon(ctx: CanvasRenderingContext2D): void {
  const img = ctx.createImageData(TEX_WIDTH, TEX_HEIGHT);
  const data = img.data;

  const highlands = hexToRgb('#C2C6CC');
  const brightDust = hexToRgb('#D4D8DF');
  const maria = hexToRgb('#6B717C');
  const deepMaria = hexToRgb('#595F6A');

  for (let y = 0; y < TEX_HEIGHT; y++) {
    const v = (y + 0.5) / TEX_HEIGHT;
    for (let x = 0; x < TEX_WIDTH; x++) {
      const u = x / TEX_WIDTH;
      const mareNoise = fbmPeriodic(u, v, 3, 2, 4, 419);
      const detail = fbmPeriodic(u + 0.41, v, 14, 7, 3, 521);
      const micro = fbmPeriodic(u, v + 0.31, 28, 14, 2, 613);

      let rgb = mixRgb(highlands, brightDust, detail * 0.55);
      // Dark basalt maria mostly on near-equatorial belt
      const mareMask = Math.max(0, Math.min(1, (0.48 - mareNoise) / 0.11));
      const latMask = 1 - Math.pow(Math.abs(v - 0.5) * 2, 3);
      const m = mareMask * latMask;
      const basalt = mixRgb(maria, deepMaria, micro * 0.7);
      rgb = mixRgb(rgb, basalt, m * 0.92);

      const grain = (micro - 0.5) * 18;
      const idx = (y * TEX_WIDTH + x) * 4;
      data[idx] = clampByte(rgb[0] + grain);
      data[idx + 1] = clampByte(rgb[1] + grain);
      data[idx + 2] = clampByte(rgb[2] + grain);
      data[idx + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);

  // Layer crisp craters seamlessly wrapped horizontally
  const rng = createRng(4049);
  const craterCount = 56;
  for (let i = 0; i < craterCount; i++) {
    const cx = rng() * TEX_WIDTH;
    const cy = 20 + rng() * (TEX_HEIGHT - 40);
    const tier = rng();
    const r = tier > 0.88 ? 14 + rng() * 14 : tier > 0.55 ? 6 + rng() * 9 : 2.5 + rng() * 4.5;
    const rays = tier > 0.92;
    drawCrater(ctx, cx, cy, r, rays, rng);
    if (cx < r * 4.5) drawCrater(ctx, cx + TEX_WIDTH, cy, r, rays, rng);
    if (cx > TEX_WIDTH - r * 4.5) drawCrater(ctx, cx - TEX_WIDTH, cy, r, rays, rng);
  }
}

function generateSun(ctx: CanvasRenderingContext2D): void {
  const img = ctx.createImageData(TEX_WIDTH, TEX_HEIGHT);
  const data = img.data;

  const coreHot = hexToRgb('#FFF5B8');
  const gold = hexToRgb('#FFB534');
  const orange = hexToRgb('#EE641C');
  const deepSpot = hexToRgb('#A83610');

  for (let y = 0; y < TEX_HEIGHT; y++) {
    const v = (y + 0.5) / TEX_HEIGHT;
    const lat = Math.abs(v - 0.5) * 2;
    for (let x = 0; x < TEX_WIDTH; x++) {
      const u = x / TEX_WIDTH;
      const cellA = fbmPeriodic(u, v, 10, 5, 4, 151);
      const cellB = fbmPeriodic(u + 0.19, v + 0.08, 22, 11, 3, 257);
      const swirl = fbmPeriodic(u + (cellA - 0.5) * 0.08, v, 6, 3, 3, 389);

      // Rich granulation without blowing out to pure white
      const granules = cellA * 0.48 + cellB * 0.34 + swirl * 0.18;
      let rgb: [number, number, number];
      if (granules < 0.48) {
        rgb = mixRgb(orange, gold, granules / 0.48);
      } else {
        rgb = mixRgb(gold, coreHot, Math.min(1, (granules - 0.48) / 0.44) * 0.86);
      }

      // Subtle darker solar spot belts near ±15–35° latitude
      const spotBelt = Math.exp(-Math.pow((lat - 0.32) / 0.18, 2));
      const spotNoise = fbmPeriodic(u + 0.55, v, 8, 4, 2, 919);
      if (spotBelt > 0.4 && spotNoise > 0.77) {
        const s = Math.min(1, (spotNoise - 0.77) / 0.09) * spotBelt;
        rgb = mixRgb(rgb, deepSpot, s * 0.72);
      }

      const idx = (y * TEX_WIDTH + x) * 4;
      data[idx] = clampByte(rgb[0]);
      data[idx + 1] = clampByte(rgb[1]);
      data[idx + 2] = clampByte(rgb[2]);
      data[idx + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
}

function generateMars(ctx: CanvasRenderingContext2D): void {
  const img = ctx.createImageData(TEX_WIDTH, TEX_HEIGHT);
  const data = img.data;

  const terra = hexToRgb('#C95D3A');
  const brightDust = hexToRgb('#DE7E52');
  const syrtis = hexToRgb('#6E3428');
  const darkRock = hexToRgb('#542920');
  const polarCap = hexToRgb('#F2E6E2');

  for (let y = 0; y < TEX_HEIGHT; y++) {
    const v = (y + 0.5) / TEX_HEIGHT;
    const lat = Math.abs(v - 0.5) * 2;
    for (let x = 0; x < TEX_WIDTH; x++) {
      const u = x / TEX_WIDTH;
      const n1 = fbmPeriodic(u, v, 4, 2, 4, 733);
      const n2 = fbmPeriodic(u + 0.27, v + 0.13, 12, 6, 3, 863);
      const dust = fbmPeriodic(u + (n2 - 0.5) * 0.05, v, 8, 4, 2, 977);

      let rgb = mixRgb(terra, brightDust, dust * 0.65);

      // Darker Syrtis/basalt plains
      const basaltMask = Math.max(0, Math.min(1, (0.48 - n1) / 0.14));
      rgb = mixRgb(rgb, mixRgb(syrtis, darkRock, n2 * 0.5), basaltMask * 0.85);

      // Pinkish-white polar ice caps
      const capEdge = 0.87 + (n2 - 0.5) * 0.07;
      if (lat > capEdge) {
        const t = Math.min(1, (lat - capEdge) / 0.06);
        rgb = mixRgb(rgb, polarCap, t * 0.95);
      }

      const idx = (y * TEX_WIDTH + x) * 4;
      data[idx] = clampByte(rgb[0]);
      data[idx + 1] = clampByte(rgb[1]);
      data[idx + 2] = clampByte(rgb[2]);
      data[idx + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);

  // Olympus Mons volcanic dome hint
  const ox = TEX_WIDTH * 0.28;
  const oy = TEX_HEIGHT * 0.37;
  const olympusGrad = ctx.createRadialGradient(ox, oy, 3, ox, oy, 26);
  olympusGrad.addColorStop(0, 'rgba(232, 148, 102, 0.55)');
  olympusGrad.addColorStop(0.28, 'rgba(185, 88, 56, 0.42)');
  olympusGrad.addColorStop(0.75, 'rgba(130, 56, 38, 0.22)');
  olympusGrad.addColorStop(1, 'rgba(130, 56, 38, 0)');
  ctx.fillStyle = olympusGrad;
  ctx.beginPath();
  ctx.arc(ox, oy, 26, 0, Math.PI * 2);
  ctx.fill();

  // Caldera dot
  ctx.fillStyle = 'rgba(92, 38, 28, 0.65)';
  ctx.beginPath();
  ctx.arc(ox, oy, 3.2, 0, Math.PI * 2);
  ctx.fill();

  // Valles Marineris canyon streak across equatorial belt
  ctx.save();
  ctx.strokeStyle = 'rgba(84, 34, 24, 0.62)';
  ctx.lineWidth = 4.2;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(TEX_WIDTH * 0.44, TEX_HEIGHT * 0.54);
  ctx.bezierCurveTo(
    TEX_WIDTH * 0.50,
    TEX_HEIGHT * 0.56,
    TEX_WIDTH * 0.57,
    TEX_HEIGHT * 0.53,
    TEX_WIDTH * 0.65,
    TEX_HEIGHT * 0.57
  );
  ctx.stroke();

  ctx.strokeStyle = 'rgba(218, 128, 86, 0.28)';
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(TEX_WIDTH * 0.445, TEX_HEIGHT * 0.528);
  ctx.bezierCurveTo(
    TEX_WIDTH * 0.505,
    TEX_HEIGHT * 0.548,
    TEX_WIDTH * 0.575,
    TEX_HEIGHT * 0.518,
    TEX_WIDTH * 0.648,
    TEX_HEIGHT * 0.558
  );
  ctx.stroke();
  ctx.restore();
}

function generateMercury(ctx: CanvasRenderingContext2D): void {
  const img = ctx.createImageData(TEX_WIDTH, TEX_HEIGHT);
  const data = img.data;
  const cLight = hexToRgb('#B8AEA2');
  const cMid = hexToRgb('#8C837A');
  const cDark = hexToRgb('#5F5852');

  for (let y = 0; y < TEX_HEIGHT; y++) {
    const v = (y + 0.5) / TEX_HEIGHT;
    for (let x = 0; x < TEX_WIDTH; x++) {
      const u = x / TEX_WIDTH;
      const n = fbmPeriodic(u, v, 8, 4, 4, 311);
      const rgb = n > 0.55 ? mixRgb(cMid, cLight, (n - 0.55) / 0.45) : mixRgb(cDark, cMid, n / 0.55);
      const idx = (y * TEX_WIDTH + x) * 4;
      data[idx] = clampByte(rgb[0]);
      data[idx + 1] = clampByte(rgb[1]);
      data[idx + 2] = clampByte(rgb[2]);
      data[idx + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  const rng = createRng(4111);
  for (let i = 0; i < 42; i++) {
    drawCrater(ctx, rng() * TEX_WIDTH, 16 + rng() * (TEX_HEIGHT - 32), 3 + rng() * 14, i % 6 === 0, rng);
  }
}

function generateVenus(ctx: CanvasRenderingContext2D): void {
  const img = ctx.createImageData(TEX_WIDTH, TEX_HEIGHT);
  const data = img.data;
  const cLight = hexToRgb('#F6E0A8');
  const cMid = hexToRgb('#DDA85B');
  const cDark = hexToRgb('#A86F32');

  for (let y = 0; y < TEX_HEIGHT; y++) {
    const v = (y + 0.5) / TEX_HEIGHT;
    for (let x = 0; x < TEX_WIDTH; x++) {
      const u = x / TEX_WIDTH;
      const swirl = fbmPeriodic(u, v, 4, 6, 4, 521) * 0.14;
      const band = Math.sin((v + swirl) * Math.PI * 8) * 0.5 + 0.5;
      const rgb = mixRgb(mixRgb(cDark, cMid, band), cLight, Math.pow(band, 2) * 0.55);
      const idx = (y * TEX_WIDTH + x) * 4;
      data[idx] = clampByte(rgb[0]);
      data[idx + 1] = clampByte(rgb[1]);
      data[idx + 2] = clampByte(rgb[2]);
      data[idx + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
}

function generateJupiter(ctx: CanvasRenderingContext2D): void {
  const img = ctx.createImageData(TEX_WIDTH, TEX_HEIGHT);
  const data = img.data;
  const cCream = hexToRgb('#F1E2CB');
  const cOchre = hexToRgb('#D49B6A');
  const cRust = hexToRgb('#A6613F');
  const cBrown = hexToRgb('#6E4937');

  for (let y = 0; y < TEX_HEIGHT; y++) {
    const v = (y + 0.5) / TEX_HEIGHT;
    for (let x = 0; x < TEX_WIDTH; x++) {
      const u = x / TEX_WIDTH;
      const turb = fbmPeriodic(u, v, 6, 10, 4, 809) * 0.05;
      const b = Math.sin((v + turb) * Math.PI * 18) * 0.5 + 0.5;
      const b2 = Math.cos((v - turb * 0.8) * Math.PI * 9) * 0.5 + 0.5;
      const base = mixRgb(cRust, cOchre, b);
      const rgb = mixRgb(mixRgb(cBrown, base, 0.72), cCream, b2 * 0.45);
      const idx = (y * TEX_WIDTH + x) * 4;
      data[idx] = clampByte(rgb[0]);
      data[idx + 1] = clampByte(rgb[1]);
      data[idx + 2] = clampByte(rgb[2]);
      data[idx + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);

  // Great Red Spot
  ctx.save();
  ctx.fillStyle = '#C95638';
  ctx.beginPath();
  ctx.ellipse(TEX_WIDTH * 0.62, TEX_HEIGHT * 0.64, 34, 18, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#E67A50';
  ctx.beginPath();
  ctx.ellipse(TEX_WIDTH * 0.62, TEX_HEIGHT * 0.64, 21, 10, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function generateUranus(ctx: CanvasRenderingContext2D): void {
  const img = ctx.createImageData(TEX_WIDTH, TEX_HEIGHT);
  const data = img.data;
  const cTop = hexToRgb('#BCEFF5');
  const cMid = hexToRgb('#7FD5E3');
  const cPole = hexToRgb('#59AEC2');

  for (let y = 0; y < TEX_HEIGHT; y++) {
    const v = (y + 0.5) / TEX_HEIGHT;
    for (let x = 0; x < TEX_WIDTH; x++) {
      const u = x / TEX_WIDTH;
      const soft = fbmPeriodic(u, v, 3, 4, 2, 911) * 0.05;
      const band = Math.cos((v - 0.5 + soft) * Math.PI * 2) * 0.5 + 0.5;
      const rgb = mixRgb(mixRgb(cPole, cMid, band), cTop, Math.pow(band, 2) * 0.45);
      const idx = (y * TEX_WIDTH + x) * 4;
      data[idx] = clampByte(rgb[0]);
      data[idx + 1] = clampByte(rgb[1]);
      data[idx + 2] = clampByte(rgb[2]);
      data[idx + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
}

function generateNeptune(ctx: CanvasRenderingContext2D): void {
  const img = ctx.createImageData(TEX_WIDTH, TEX_HEIGHT);
  const data = img.data;
  const cDeep = hexToRgb('#1E44A8');
  const cMid = hexToRgb('#2D63D9');
  const cBright = hexToRgb('#74B8FF');

  for (let y = 0; y < TEX_HEIGHT; y++) {
    const v = (y + 0.5) / TEX_HEIGHT;
    for (let x = 0; x < TEX_WIDTH; x++) {
      const u = x / TEX_WIDTH;
      const turb = fbmPeriodic(u, v, 5, 8, 3, 1021) * 0.06;
      const band = Math.sin((v + turb) * Math.PI * 10) * 0.5 + 0.5;
      const streak = Math.pow(Math.max(0, Math.sin((u * 3 + v * 12 + turb * 5) * Math.PI)), 10);
      const rgb = mixRgb(mixRgb(cDeep, cMid, band), cBright, streak * 0.65);
      const idx = (y * TEX_WIDTH + x) * 4;
      data[idx] = clampByte(rgb[0]);
      data[idx + 1] = clampByte(rgb[1]);
      data[idx + 2] = clampByte(rgb[2]);
      data[idx + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
}

function generateSaturn(ctx: CanvasRenderingContext2D): void {
  const img = ctx.createImageData(TEX_WIDTH, TEX_HEIGHT);
  const data = img.data;
  const cLight = hexToRgb('#F2E2BE');
  const cMid = hexToRgb('#D9BA82');
  const cDark = hexToRgb('#A98856');

  for (let y = 0; y < TEX_HEIGHT; y++) {
    const v = (y + 0.5) / TEX_HEIGHT;
    for (let x = 0; x < TEX_WIDTH; x++) {
      const u = x / TEX_WIDTH;
      const wave = fbmPeriodic(u, v, 4, 8, 3, 607) * 0.04;
      const band = Math.sin((v + wave) * Math.PI * 14) * 0.5 + 0.5;
      const soft = Math.cos((v - 0.5) * Math.PI * 3) * 0.5 + 0.5;
      const rgb = mixRgb(mixRgb(cDark, cMid, band), cLight, soft * 0.45);
      const idx = (y * TEX_WIDTH + x) * 4;
      data[idx] = clampByte(rgb[0]);
      data[idx + 1] = clampByte(rgb[1]);
      data[idx + 2] = clampByte(rgb[2]);
      data[idx + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
}

function generateBlackHole(ctx: CanvasRenderingContext2D): void {
  const grad = ctx.createRadialGradient(
    TEX_WIDTH * 0.5,
    TEX_HEIGHT * 0.5,
    10,
    TEX_WIDTH * 0.5,
    TEX_HEIGHT * 0.5,
    TEX_WIDTH * 0.55
  );
  grad.addColorStop(0, '#04050C');
  grad.addColorStop(0.75, '#090A16');
  grad.addColorStop(1, '#1A1228');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, TEX_WIDTH, TEX_HEIGHT);
}

function generateNebula(ctx: CanvasRenderingContext2D): void {
  const img = ctx.createImageData(TEX_WIDTH, TEX_HEIGHT);
  const data = img.data;
  const cTeal = hexToRgb('#38D9F5');
  const cPink = hexToRgb('#E85EA8');
  const cPurple = hexToRgb('#4C2E99');
  const cGold = hexToRgb('#FFD07A');

  for (let y = 0; y < TEX_HEIGHT; y++) {
    const v = (y + 0.5) / TEX_HEIGHT;
    for (let x = 0; x < TEX_WIDTH; x++) {
      const u = x / TEX_WIDTH;
      const n1 = fbmPeriodic(u, v, 4, 4, 4, 1511);
      const n2 = fbmPeriodic(u + 0.3, v + 0.2, 6, 4, 3, 1627);
      const base = mixRgb(cPurple, cPink, smoothstep(n1));
      const mid = mixRgb(base, cTeal, smoothstep(n2 * 1.15 - 0.15));
      const rgb = mixRgb(mid, cGold, Math.pow(n1 * n2, 2.2) * 0.9);
      const idx = (y * TEX_WIDTH + x) * 4;
      data[idx] = clampByte(rgb[0]);
      data[idx + 1] = clampByte(rgb[1]);
      data[idx + 2] = clampByte(rgb[2]);
      data[idx + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
}

function generateExoplanet(ctx: CanvasRenderingContext2D): void {
  const img = ctx.createImageData(TEX_WIDTH, TEX_HEIGHT);
  const data = img.data;
  const cDeep = hexToRgb('#0E5E7A');
  const cLagoon = hexToRgb('#2AC7B8');
  const cLand = hexToRgb('#59C97E');
  const cGold = hexToRgb('#D9BE78');

  for (let y = 0; y < TEX_HEIGHT; y++) {
    const v = (y + 0.5) / TEX_HEIGHT;
    for (let x = 0; x < TEX_WIDTH; x++) {
      const u = x / TEX_WIDTH;
      const h = fbmPeriodic(u, v, 5, 3, 4, 1777);
      let rgb: [number, number, number];
      if (h < 0.48) rgb = mixRgb(cDeep, cLagoon, h / 0.48);
      else if (h < 0.62) rgb = mixRgb(cLagoon, cLand, (h - 0.48) / 0.14);
      else rgb = mixRgb(cLand, cGold, (h - 0.62) / 0.38);
      const idx = (y * TEX_WIDTH + x) * 4;
      data[idx] = clampByte(rgb[0]);
      data[idx + 1] = clampByte(rgb[1]);
      data[idx + 2] = clampByte(rgb[2]);
      data[idx + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
}

function generateGalaxy(ctx: CanvasRenderingContext2D): void {
  const img = ctx.createImageData(TEX_WIDTH, TEX_HEIGHT);
  const data = img.data;
  const cCore = hexToRgb('#FFF0B8');
  const cBlue = hexToRgb('#529BFF');
  const cViolet = hexToRgb('#221E54');

  for (let y = 0; y < TEX_HEIGHT; y++) {
    const v = (y + 0.5) / TEX_HEIGHT;
    const ny = (v - 0.5) * 2;
    for (let x = 0; x < TEX_WIDTH; x++) {
      const u = x / TEX_WIDTH;
      const n = fbmPeriodic(u, v, 6, 4, 3, 1901);
      const eq = Math.exp(-(ny * ny) * 6.5);
      const rgb = mixRgb(mixRgb(cViolet, cBlue, n * 0.8), cCore, eq * n * 0.9);
      const idx = (y * TEX_WIDTH + x) * 4;
      data[idx] = clampByte(rgb[0]);
      data[idx + 1] = clampByte(rgb[1]);
      data[idx + 2] = clampByte(rgb[2]);
      data[idx + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
}

function generateGenericRock(ctx: CanvasRenderingContext2D): void {
  const img = ctx.createImageData(TEX_WIDTH, TEX_HEIGHT);
  const data = img.data;
  const baseA = hexToRgb('#9E9A93');
  const baseB = hexToRgb('#6E6A65');

  for (let y = 0; y < TEX_HEIGHT; y++) {
    const v = (y + 0.5) / TEX_HEIGHT;
    for (let x = 0; x < TEX_WIDTH; x++) {
      const u = x / TEX_WIDTH;
      const n = fbmPeriodic(u, v, 8, 4, 4, 1201);
      const rgb = mixRgb(baseB, baseA, n);
      const idx = (y * TEX_WIDTH + x) * 4;
      data[idx] = clampByte(rgb[0]);
      data[idx + 1] = clampByte(rgb[1]);
      data[idx + 2] = clampByte(rgb[2]);
      data[idx + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);

  const rng = createRng(7703);
  for (let i = 0; i < 24; i++) {
    drawCrater(ctx, rng() * TEX_WIDTH, 20 + rng() * (TEX_HEIGHT - 40), 4 + rng() * 11, false, rng);
  }
}

function generateGenericGas(ctx: CanvasRenderingContext2D): void {
  const img = ctx.createImageData(TEX_WIDTH, TEX_HEIGHT);
  const data = img.data;
  const c1 = hexToRgb('#2E4C80');
  const c2 = hexToRgb('#4FD8F7');
  const c3 = hexToRgb('#1E2A57');

  for (let y = 0; y < TEX_HEIGHT; y++) {
    const v = (y + 0.5) / TEX_HEIGHT;
    for (let x = 0; x < TEX_WIDTH; x++) {
      const u = x / TEX_WIDTH;
      const turb = fbmPeriodic(u, v, 6, 4, 3, 1409) * 0.08;
      const stripe = Math.sin((v + turb) * Math.PI * 10) * 0.5 + 0.5;
      const rgb = mixRgb(mixRgb(c3, c1, stripe), c2, Math.pow(stripe, 3) * 0.45);
      const idx = (y * TEX_WIDTH + x) * 4;
      data[idx] = clampByte(rgb[0]);
      data[idx + 1] = clampByte(rgb[1]);
      data[idx + 2] = clampByte(rgb[2]);
      data[idx + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
}

/**
 * Generates a deterministic 512×256 sRGB CanvasTexture marked as shared
 * so scene cleanup does not dispose cached textures prematurely.
 */
export function generateProceduralTexture(id: ExtendedProceduralTextureId): THREE.CanvasTexture {
  const { canvas, ctx } = makeCanvas();

  switch (id) {
    case 'earth':
      generateEarth(ctx);
      break;
    case 'earth_clouds':
      generateEarthClouds(ctx);
      break;
    case 'earth_night':
      generateEarthNight(ctx);
      break;
    case 'moon':
      generateMoon(ctx);
      break;
    case 'sun':
      generateSun(ctx);
      break;
    case 'mars':
      generateMars(ctx);
      break;
    case 'mercury':
      generateMercury(ctx);
      break;
    case 'venus':
      generateVenus(ctx);
      break;
    case 'jupiter':
      generateJupiter(ctx);
      break;
    case 'saturn':
      generateSaturn(ctx);
      break;
    case 'uranus':
      generateUranus(ctx);
      break;
    case 'neptune':
      generateNeptune(ctx);
      break;
    case 'black_hole':
      generateBlackHole(ctx);
      break;
    case 'nebula':
      generateNebula(ctx);
      break;
    case 'exoplanet':
      generateExoplanet(ctx);
      break;
    case 'galaxy':
      generateGalaxy(ctx);
      break;
    case 'generic_rock':
      generateGenericRock(ctx);
      break;
    case 'generic_gas':
      generateGenericGas(ctx);
      break;
  }

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.ClampToEdgeWrapping;
  texture.minFilter = THREE.LinearMipmapLinearFilter;
  texture.magFilter = THREE.LinearFilter;
  texture.anisotropy = 4;
  texture.needsUpdate = true;
  texture.userData = { shared: true, proceduralId: id };
  return texture;
}
