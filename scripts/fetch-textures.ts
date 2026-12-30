import fs from 'node:fs';
import path from 'node:path';
import sharp from 'sharp';

const OUT_DIR = path.join(process.cwd(), 'public', 'textures');
const TMP_DIR = path.join(process.cwd(), '.tmp-textures');
const BASE_URL = 'https://www.solarsystemscope.com/textures/download';

interface TextureJob {
  source: string;
  out: string;
  width: number;
  height: number;
  quality: number;
  transform?: 'albedo' | 'bump' | 'night' | 'clouds' | 'normal' | 'specular' | 'milkyway';
}

const JOBS: TextureJob[] = [
  { source: '2k_earth_daymap.jpg', out: 'earth_day.webp', width: 1024, height: 512, quality: 84, transform: 'albedo' },
  { source: '2k_earth_nightmap.jpg', out: 'earth_night.webp', width: 1024, height: 512, quality: 82, transform: 'night' },
  { source: '2k_earth_clouds.jpg', out: 'earth_clouds.webp', width: 1024, height: 512, quality: 82, transform: 'clouds' },
  { source: '2k_earth_normal_map.tif', out: 'earth_normal.webp', width: 1024, height: 512, quality: 82, transform: 'normal' },
  { source: '2k_earth_specular_map.tif', out: 'earth_specular.webp', width: 1024, height: 512, quality: 80, transform: 'specular' },
  { source: '2k_moon.jpg', out: 'moon_albedo.webp', width: 1024, height: 512, quality: 85, transform: 'albedo' },
  { source: '2k_moon.jpg', out: 'moon_bump.webp', width: 1024, height: 512, quality: 82, transform: 'bump' },
  { source: '2k_mars.jpg', out: 'mars_albedo.webp', width: 1024, height: 512, quality: 85, transform: 'albedo' },
  { source: '2k_mars.jpg', out: 'mars_bump.webp', width: 1024, height: 512, quality: 82, transform: 'bump' },
  { source: '2k_sun.jpg', out: 'sun_albedo.webp', width: 1024, height: 512, quality: 85, transform: 'albedo' },
  { source: '2k_mercury.jpg', out: 'mercury_albedo.webp', width: 1024, height: 512, quality: 84, transform: 'albedo' },
  { source: '2k_mercury.jpg', out: 'mercury_bump.webp', width: 1024, height: 512, quality: 80, transform: 'bump' },
  { source: '2k_venus_surface.jpg', out: 'venus_surface.webp', width: 1024, height: 512, quality: 84, transform: 'albedo' },
  { source: '2k_venus_atmosphere.jpg', out: 'venus_clouds.webp', width: 1024, height: 512, quality: 82, transform: 'albedo' },
  { source: '2k_jupiter.jpg', out: 'jupiter_albedo.webp', width: 1024, height: 512, quality: 85, transform: 'albedo' },
  { source: '2k_saturn.jpg', out: 'saturn_albedo.webp', width: 1024, height: 512, quality: 85, transform: 'albedo' },
  { source: '2k_saturn_ring_alpha.png', out: 'saturn_ring.webp', width: 1024, height: 128, quality: 86, transform: 'albedo' },
  { source: '2k_uranus.jpg', out: 'uranus_albedo.webp', width: 1024, height: 512, quality: 84, transform: 'albedo' },
  { source: '2k_neptune.jpg', out: 'neptune_albedo.webp', width: 1024, height: 512, quality: 84, transform: 'albedo' },
  { source: '2k_stars_milky_way.jpg', out: 'stars_milky_way.webp', width: 2048, height: 1024, quality: 82, transform: 'milkyway' },
];

async function downloadFile(filename: string): Promise<string> {
  const localPath = path.join(TMP_DIR, filename);
  if (fs.existsSync(localPath) && fs.statSync(localPath).size > 10_000) {
    return localPath;
  }
  const url = `${BASE_URL}/${filename}`;
  console.log(`Downloading ${filename}...`);
  const res = await fetch(url, {
    headers: { 'User-Agent': 'DobronavtAssetFetcher/1.0' },
  });
  if (!res.ok) {
    throw new Error(`HTTP ${res.status} for ${url}`);
  }
  const buf = Buffer.from(await res.arrayBuffer());
  fs.writeFileSync(localPath, buf);
  return localPath;
}

async function main() {
  fs.mkdirSync(OUT_DIR, { recursive: true });
  fs.mkdirSync(TMP_DIR, { recursive: true });

  const downloaded = new Map<string, string>();
  const uniqueSources = [...new Set(JOBS.map((j) => j.source))];
  for (const src of uniqueSources) {
    const filePath = await downloadFile(src);
    downloaded.set(src, filePath);
  }

  let totalBytes = 0;
  for (const job of JOBS) {
    const srcPath = downloaded.get(job.source)!;
    const outPath = path.join(OUT_DIR, job.out);

    let pipeline = sharp(srcPath).resize(job.width, job.height, { fit: 'fill' });

    if (job.transform === 'bump') {
      pipeline = pipeline.greyscale().sharpen({ sigma: 1.2 }).normalise();
    } else if (job.transform === 'clouds' || job.transform === 'specular') {
      pipeline = pipeline.greyscale();
    } else if (job.transform === 'night') {
      pipeline = pipeline.modulate({ brightness: 1.15, saturation: 1.2 });
    } else if (job.transform === 'milkyway') {
      pipeline = pipeline.modulate({ brightness: 1.05, saturation: 1.1 });
    }

    await pipeline.webp({ quality: job.quality, effort: 5 }).toFile(outPath);
    const size = fs.statSync(outPath).size;
    totalBytes += size;
    console.log(`  ✓ ${job.out} (${(size / 1024).toFixed(1)} KB)`);
  }

  fs.rmSync(TMP_DIR, { recursive: true, force: true });
  console.log(`\n✅ Prepared ${JOBS.length} NASA/SolarSystemScope textures. Total: ${(totalBytes / 1024 / 1024).toFixed(2)} MB`);
}

main().catch((err) => {
  console.error('❌ Texture fetch failed:', err);
  process.exit(1);
});
