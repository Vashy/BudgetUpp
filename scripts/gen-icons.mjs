// Rasterize the SVG icon into the PNGs Android Chrome needs for a real PWA install.
// Run: node scripts/gen-icons.mjs   (or: npm run icons)
import sharp from 'sharp'
import { readFile } from 'node:fs/promises'

const svg = await readFile(new URL('../public/icons/icon-512.svg', import.meta.url))

const out = [
  { file: 'icon-192.png', size: 192 },
  { file: 'icon-512.png', size: 512 },
  { file: 'icon-512-maskable.png', size: 512 },
]

for (const { file, size } of out) {
  await sharp(svg, { density: 384 })
    .resize(size, size)
    .png()
    .toFile(new URL(`../public/icons/${file}`, import.meta.url).pathname)
  console.log('✓', file)
}
