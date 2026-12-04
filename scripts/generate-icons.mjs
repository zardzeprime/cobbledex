import fs from 'node:fs';
import path from 'node:path';
import { Resvg } from '@resvg/resvg-js';

const root = path.resolve(process.cwd());
const iconsDir = path.join(root, 'public', 'icons');
fs.mkdirSync(iconsDir, { recursive: true });

const baseSvg = fs.readFileSync(path.join(root, 'public', 'favicon.svg'), 'utf8');

// Maskable version adds safe-zone padding and full-bleed background
const maskableSvg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512">
  <defs>
    <linearGradient id="mbg" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="#111c36" />
      <stop offset="100%" stop-color="#070c18" />
    </linearGradient>
    <linearGradient id="mtop" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="#fb4b5f" />
      <stop offset="100%" stop-color="#d92643" />
    </linearGradient>
    <linearGradient id="mbot" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="#f8fafc" />
      <stop offset="100%" stop-color="#cbd5e1" />
    </linearGradient>
    <linearGradient id="mcore" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="#34d399" />
      <stop offset="100%" stop-color="#06b6d4" />
    </linearGradient>
  </defs>
  <rect width="512" height="512" fill="url(#mbg)" />
  <g transform="translate(51.2, 51.2) scale(0.8)">
    <circle cx="256" cy="264" r="158" fill="#020617" fill-opacity="0.55" />
    <path d="M 98 256 A 158 158 0 0 1 414 256 Z" fill="url(#mtop)" />
    <path d="M 148 186 A 120 120 0 0 1 286 122" fill="none" stroke="#ffffff" stroke-opacity="0.34" stroke-width="16" stroke-linecap="round" />
    <path d="M 98 256 A 158 158 0 0 0 414 256 Z" fill="url(#mbot)" />
    <circle cx="256" cy="256" r="158" fill="none" stroke="#0f172a" stroke-width="18" />
    <rect x="94" y="238" width="324" height="36" fill="#0f172a" />
    <circle cx="256" cy="256" r="56" fill="#0f172a" />
    <circle cx="256" cy="256" r="39" fill="#f8fafc" />
    <rect x="234" y="234" width="44" height="44" rx="10" fill="url(#mcore)" />
    <rect x="244" y="244" width="14" height="14" rx="3" fill="#ffffff" fill-opacity="0.55" />
  </g>
</svg>`;

function renderPng(svg, size, outPath) {
  const resvg = new Resvg(svg, {
    fitTo: { mode: 'width', value: size }
  });
  const pngData = resvg.render();
  fs.writeFileSync(outPath, pngData.asPng());
}

const sizes = [72, 96, 128, 144, 152, 192, 384, 512];
for (const size of sizes) {
  renderPng(baseSvg, size, path.join(iconsDir, `icon-${size}.png`));
}
renderPng(maskableSvg, 192, path.join(iconsDir, 'maskable-192.png'));
renderPng(maskableSvg, 512, path.join(iconsDir, 'maskable-512.png'));
renderPng(maskableSvg, 180, path.join(iconsDir, 'apple-touch-icon.png'));

console.log(`Generated ${sizes.length + 3} PWA icons in ${iconsDir}`);
