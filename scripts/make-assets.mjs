// Generates the Open Graph image (public/og.png).
// Run with: node scripts/make-assets.mjs
// Uses sharp, which is installed alongside Next.js.
import { mkdir } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import sharp from "sharp";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
await mkdir(path.join(root, "public"), { recursive: true });

const W = 1200;
const H = 630;

// A falling balance curve for a 30-year loan at 6%.
const points = [];
const i = 0.005;
const n = 360;
for (let k = 0; k <= n; k += 6) {
  const balance = (Math.pow(1 + i, n) - Math.pow(1 + i, k)) / (Math.pow(1 + i, n) - 1);
  points.push([640 + (k / n) * 480, 420 - balance * 230]);
}
const curve = points.map(([x, y], index) => `${index ? "L" : "M"}${x.toFixed(1)} ${y.toFixed(1)}`).join("");

let rules = "";
for (let y = 60; y < H; y += 38) rules += `<line x1="0" x2="${W}" y1="${y}" y2="${y}" stroke="#fff" stroke-opacity=".05"/>`;

let bars = "";
for (let b = 0; b < 12; b++) {
  const x = 648 + b * 40;
  const interest = 78 * (1 - b / 13);
  const principal = 24 + b * 5.5;
  bars += `<rect x="${x}" y="${570 - principal}" width="22" height="${principal}" fill="#6aa5ff"/><rect x="${x}" y="${570 - principal - 3 - interest}" width="22" height="${interest}" rx="4" fill="#f58a4f"/>`;
}

const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">
  <defs>
    <linearGradient id="bg" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#16265f"/><stop offset="1" stop-color="#0b1233"/></linearGradient>
    <linearGradient id="wash" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#6aa5ff" stop-opacity=".35"/><stop offset="1" stop-color="#6aa5ff" stop-opacity="0"/></linearGradient>
  </defs>
  <rect width="${W}" height="${H}" fill="url(#bg)"/>
  ${rules}
  <g transform="translate(72 70) scale(2.25)">
    <rect width="32" height="32" rx="9" fill="#3a5fe0"/>
    <path d="M6.5 9.5c5.5.3 11 3.4 13.5 10.5" stroke="#fff" stroke-opacity=".45" stroke-width="1.8" fill="none" stroke-linecap="round"/>
    <circle cx="14.5" cy="14.5" r="6.75" stroke="#fff" stroke-width="2.4" fill="none"/>
    <path d="m19.6 19.6 5.4 5.4" stroke="#fff" stroke-width="2.8" stroke-linecap="round"/>
    <path d="M10.4 12.3c2.9.5 5.6 2.2 7.2 5" stroke="#fff" stroke-width="1.9" fill="none" stroke-linecap="round"/>
  </g>
  <text x="164" y="122" font-family="Georgia, 'Times New Roman', serif" font-size="44" font-weight="700" fill="#fff">LoanLens</text>
  <text x="72" y="262" font-family="Georgia, 'Times New Roman', serif" font-size="62" font-weight="700" fill="#fff">Every payment of</text>
  <text x="72" y="338" font-family="Georgia, 'Times New Roman', serif" font-size="62" font-weight="700" fill="#fff">a loan, laid out</text>
  <text x="72" y="414" font-family="Georgia, 'Times New Roman', serif" font-size="62" font-weight="700" font-style="italic" fill="#8fb4ff">to the cent.</text>
  <text x="72" y="492" font-family="Arial, Helvetica, sans-serif" font-size="25" fill="#c5cff0">Free loan and mortgage calculator with a full</text>
  <text x="72" y="526" font-family="Arial, Helvetica, sans-serif" font-size="25" fill="#c5cff0">amortization schedule. Runs in your browser.</text>
  <path d="${curve}L1120 420L640 420Z" fill="url(#wash)"/>
  <path d="${curve}" fill="none" stroke="#8fb4ff" stroke-width="5" stroke-linecap="round"/>
  <g opacity=".92">${bars}</g>
  <text x="1128" y="118" text-anchor="end" font-family="'Courier New', monospace" font-size="52" font-weight="700" fill="#fff">1,199.10</text>
  <text x="1128" y="150" text-anchor="end" font-family="Arial, Helvetica, sans-serif" font-size="22" fill="#c5cff0">200,000 · 6% · 30 years · per month</text>
</svg>`;

await sharp(Buffer.from(svg)).png({ compressionLevel: 9 }).toFile(path.join(root, "public", "og.png"));
console.log("Wrote public/og.png");
