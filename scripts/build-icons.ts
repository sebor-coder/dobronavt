import fs from 'node:fs';
import path from 'node:path';
import sharp from 'sharp';

const ROOT = process.cwd();
const SRC_IMAGE = process.argv[2] || path.join(ROOT, 'public', 'icons', 'icon-1024-raw.png');
const OUT_DIR = path.join(ROOT, 'public', 'icons');
const BG_COLOR = '#0B1128';

async function main() {
  if (!fs.existsSync(SRC_IMAGE)) {
    throw new Error(`Source artwork not found: ${SRC_IMAGE}`);
  }
  fs.mkdirSync(OUT_DIR, { recursive: true });

  // Master 1024x1024 opaque PNG-24 (no alpha, no rounded corners)
  const masterBuffer = await sharp(SRC_IMAGE)
    .resize(1024, 1024, { fit: 'cover', position: 'center' })
    .flatten({ background: BG_COLOR })
    .removeAlpha()
    .png({ compressionLevel: 9 })
    .toBuffer();

  await sharp(masterBuffer).toFile(path.join(OUT_DIR, 'icon-1024.png'));

  await sharp(masterBuffer)
    .resize(512, 512)
    .flatten({ background: BG_COLOR })
    .removeAlpha()
    .png({ compressionLevel: 9 })
    .toFile(path.join(OUT_DIR, 'icon-512.png'));

  // Maskable 512x512 with generous safe padding
  const inner = await sharp(masterBuffer).resize(440, 440).toBuffer();
  await sharp({
    create: {
      width: 512,
      height: 512,
      channels: 3,
      background: BG_COLOR,
    },
  })
    .composite([{ input: inner, gravity: 'center' }])
    .png({ compressionLevel: 9 })
    .toFile(path.join(OUT_DIR, 'icon-512-maskable.png'));

  await sharp(masterBuffer)
    .resize(192, 192)
    .flatten({ background: BG_COLOR })
    .removeAlpha()
    .png({ compressionLevel: 9 })
    .toFile(path.join(OUT_DIR, 'icon-192.png'));

  // iPad Home Screen apple-touch-icon (180x180, strictly no alpha!)
  await sharp(masterBuffer)
    .resize(180, 180)
    .flatten({ background: BG_COLOR })
    .removeAlpha()
    .png({ compressionLevel: 9 })
    .toFile(path.join(OUT_DIR, 'apple-touch-icon-180.png'));

  await sharp(masterBuffer)
    .resize(32, 32)
    .flatten({ background: BG_COLOR })
    .removeAlpha()
    .png({ compressionLevel: 9 })
    .toFile(path.join(OUT_DIR, 'favicon-32.png'));

  console.log('✅ Icons generated in public/icons/ (all opaque RGB PNG-24).');
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
