/**
 * Makes src/app/figures.woff2: the ten digits of Kumbh Sans, all of one width.
 *
 * Kumbh Sans has no tabular figures, so the columns of a table would not line up. This takes the outlines of its
 * own digits, in every weight, and gives them one common width. Everything else on the page stays Kumbh Sans.
 * Kumbh Sans is under the SIL Open Font License, and so is the result; the notice travels in the file.
 *
 *   npm run build
 *   node scripts/figures.mjs            finds the font in out/, writes the new one, prints its widths
 */
import fs from "node:fs";
import path from "node:path";
import zlib from "node:zlib";

const target = "src/app/figures.woff2";
const digits = "0123456789";
const known = "cmap head hhea hmtx maxp name OS/2 post cvt_ fpgm glyf loca prep CFF_ VORG EBDT EBLC gasp hdmx kern LTSH PCLT VDMX vhea vmtx BASE GDEF GPOS GSUB EBSC JSTF MATH CBDT CBLC COLR CPAL SVG_ sbix acnt avar bdat bloc bsln cvar fdsc feat fmtx fvar gvar hsty just lcar mort morx opbd prop trak Zapf Silf Glat Gloc Feat Sill".split(" ").map((tag) => tag.replace("_", " "));

/* ---------- Reading ---------- */

/** The tables of a WOFF2 file, still with their outlines packed. */
function readWoff2(file) {
  const bytes = fs.readFileSync(file);
  if (bytes.toString("latin1", 0, 4) !== "wOF2") throw new Error(`${file} is no WOFF2 font`);
  let at = 48;
  const base128 = () => {
    for (let value = 0; ; ) {
      const next = bytes[at++];
      value = value * 128 + (next & 127);
      if (!(next & 128)) return value;
    }
  };
  const list = [];
  for (let index = 0; index < bytes.readUInt16BE(12); index++) {
    const flags = bytes[at++];
    let tag = known[flags & 63];
    if ((flags & 63) === 63) {
      tag = bytes.toString("latin1", at, at + 4);
      at += 4;
    }
    const length = base128();
    const packed = tag === "glyf" || tag === "loca" ? flags >> 6 !== 3 : flags >> 6 !== 0;
    list.push({ tag, stored: packed ? base128() : length });
  }
  const data = zlib.brotliDecompressSync(bytes.subarray(at, at + bytes.readUInt32BE(20)));
  const tables = {};
  let from = 0;
  for (const { tag, stored } of list) {
    tables[tag] = data.subarray(from, from + stored);
    from += stored;
  }
  return tables;
}

/** Walks through one of the streams that the packed outlines consist of. */
class Stream {
  constructor(data) {
    this.data = data;
    this.at = 0;
  }
  byte() {
    return this.data[this.at++];
  }
  int16() {
    this.at += 2;
    return this.data.readInt16BE(this.at - 2);
  }
  count() {
    const first = this.byte();
    if (first === 253) return this.byte() * 256 + this.byte();
    if (first === 255) return this.byte() + 253;
    if (first === 254) return this.byte() + 506;
    return first;
  }
}

/** The outlines of the simple glyphs. Letters made of other letters are passed over. */
function readOutlines(packed) {
  const glyphs = packed.readUInt16BE(4);
  let from = 36;
  const [contours, points, flags, triplets, parts, boxes, hints] = [8, 12, 16, 20, 24, 28, 32].map((place) => {
    const size = packed.readUInt32BE(place);
    from += size;
    return new Stream(packed.subarray(from - size, from));
  });
  void boxes;
  void hints;
  const signed = (flag, value) => (flag & 1 ? value : -value);
  const step = () => {
    const raw = flags.byte();
    const flag = raw & 127;
    const on = raw < 128;
    const a = triplets.byte();
    if (flag < 10) return { on, dx: 0, dy: signed(flag, ((flag & 14) << 7) + a) };
    if (flag < 20) return { on, dx: signed(flag, (((flag - 10) & 14) << 7) + a), dy: 0 };
    if (flag < 84) return { on, dx: signed(flag, 1 + ((flag - 20) & 48) + (a >> 4)), dy: signed(flag >> 1, 1 + (((flag - 20) & 12) << 2) + (a & 15)) };
    const b = triplets.byte();
    if (flag < 120) return { on, dx: signed(flag, 1 + (Math.floor((flag - 84) / 12) << 8) + a), dy: signed(flag >> 1, 1 + ((((flag - 84) % 12) >> 2) << 8) + b) };
    const c = triplets.byte();
    if (flag < 124) return { on, dx: signed(flag, (a << 4) + (b >> 4)), dy: signed(flag >> 1, ((b & 15) << 8) + c) };
    return { on, dx: signed(flag, (a << 8) + b), dy: signed(flag >> 1, (c << 8) + triplets.byte()) };
  };
  return Array.from({ length: glyphs }, () => {
    const count = contours.int16();
    if (count === 0) return null;
    if (count < 0) {
      let more = true;
      let hinted = false;
      while (more) {
        const kind = parts.int16();
        parts.at += 2 + (kind & 1 ? 4 : 2) + (kind & 8 ? 2 : kind & 64 ? 4 : kind & 128 ? 8 : 0);
        more = (kind & 32) !== 0;
        hinted ||= (kind & 256) !== 0;
      }
      if (hinted) triplets.count();
      return null;
    }
    const sizes = Array.from({ length: count }, () => points.count());
    let [x, y] = [0, 0];
    const outline = sizes.map((size) =>
      Array.from({ length: size }, () => {
        const { on, dx, dy } = step();
        x += dx;
        y += dy;
        return { on, x, y };
      }),
    );
    triplets.count();
    return outline;
  });
}

/** The glyph of each digit, from a character map of format 4. */
function readGlyphs(cmap) {
  for (let index = 0; index < cmap.readUInt16BE(2); index++) {
    const map = cmap.subarray(cmap.readUInt32BE(4 + index * 8 + 4));
    if (map.readUInt16BE(0) !== 4) continue;
    const segments = map.readUInt16BE(6) / 2;
    const cell = (row, segment) => 14 + row * segments * 2 + (row ? 2 : 0) + segment * 2;
    return [...digits].map((digit) => {
      const code = digit.charCodeAt(0);
      for (let segment = 0; segment < segments; segment++) {
        if (map.readUInt16BE(cell(0, segment)) < code || map.readUInt16BE(cell(1, segment)) > code) continue;
        const delta = map.readUInt16BE(cell(2, segment));
        const place = cell(3, segment);
        const range = map.readUInt16BE(place);
        const glyph = range ? map.readUInt16BE(place + range + (code - map.readUInt16BE(cell(1, segment))) * 2) : code;
        return (glyph + delta) & 65535;
      }
      throw new Error(`No glyph for ${digit}`);
    });
  }
  throw new Error("No character map of format 4");
}

/** How the width of a glyph changes with the weight: one number for each region of the variation store. */
function readWidthChange(hvar, glyph) {
  const store = hvar.subarray(hvar.readUInt32BE(4));
  let [outer, inner] = [0, glyph];
  const mapAt = hvar.readUInt32BE(8);
  if (mapAt) {
    const map = hvar.subarray(mapAt);
    const [format, count] = [map[1], map.readUInt16BE(2)];
    const size = ((format >> 4) & 3) + 1;
    const entry = map.readUIntBE(4 + Math.min(glyph, count - 1) * size, size);
    const bits = (format & 15) + 1;
    outer = entry >> bits;
    inner = entry & ((1 << bits) - 1);
  }
  const data = store.subarray(store.readUInt32BE(8 + outer * 4));
  const [words, regions] = [data.readUInt16BE(2), data.readUInt16BE(4)];
  const rows = 6 + regions * 2;
  const row = rows + inner * (words * 2 + (regions - words));
  const change = Array.from({ length: regions }, (_, index) => (index < words ? data.readInt16BE(row + index * 2) : data.readInt8(row + words * 2 + index - words)));
  return { change, used: Array.from({ length: regions }, (_, index) => data.readUInt16BE(6 + index * 2)), regions: store.subarray(store.readUInt32BE(2)) };
}

/* ---------- Writing ---------- */

const u8 = (...values) => Buffer.from(values.map((value) => value & 255));
const u16 = (...values) => {
  const data = Buffer.alloc(values.length * 2);
  values.forEach((value, index) => data.writeUInt16BE(value & 65535, index * 2));
  return data;
};
const u32 = (...values) => {
  const data = Buffer.alloc(values.length * 4);
  values.forEach((value, index) => data.writeUInt32BE(value >>> 0, index * 4));
  return data;
};
const padded = (data, to = 4) => Buffer.concat([data, Buffer.alloc((to - (data.length % to)) % to)]);

function writeOutline(outline) {
  if (!outline) return Buffer.alloc(0);
  const points = outline.flat();
  const [xs, ys] = [points.map((one) => one.x), points.map((one) => one.y)];
  let end = -1;
  const ends = outline.map((contour) => (end += contour.length));
  const coordinates = (values) => u16(...values.map((value, index) => value - (index ? values[index - 1] : 0)));
  return padded(Buffer.concat([u16(outline.length, Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys), ...ends, 0), u8(...points.map((one) => (one.on ? 1 : 0))), coordinates(xs), coordinates(ys)]));
}

/** The changes of the outlines with the weight, copied glyph by glyph. */
function writeChanges(gvar, glyphs) {
  const [axes, shared, sharedAt, , flags, dataAt] = [gvar.readUInt16BE(4), gvar.readUInt16BE(6), gvar.readUInt32BE(8), gvar.readUInt16BE(12), gvar.readUInt16BE(14), gvar.readUInt32BE(16)];
  const place = (glyph) => dataAt + (flags & 1 ? gvar.readUInt32BE(20 + glyph * 4) : gvar.readUInt16BE(20 + glyph * 2) * 2);
  const parts = [Buffer.alloc(0), ...glyphs.map((glyph) => padded(gvar.subarray(place(glyph), place(glyph + 1))))];
  const tuples = gvar.subarray(sharedAt, sharedAt + shared * axes * 2);
  let sum = 0;
  const offsets = [0, ...parts.map((part) => (sum += part.length))];
  const head = 20 + offsets.length * 4;
  return Buffer.concat([u16(1, 0, axes, shared), u32(head), u16(parts.length, 1), u32(head + tuples.length), u32(...offsets), tuples, ...parts]);
}

/** Every digit gets wider in the same way, or they would only line up in one weight. */
function writeWidthChange({ change, used, regions }, count) {
  const list = regions.subarray(0, 4 + regions.readUInt16BE(0) * regions.readUInt16BE(2) * 6);
  const rows = Buffer.concat([u16(count, change.length, change.length, ...used), ...Array.from({ length: count }, () => u16(...change))]);
  const store = Buffer.concat([u16(1), u32(12), u16(1), u32(12 + list.length), list, rows]);
  return Buffer.concat([u16(1, 0), u32(20, 0, 0, 0), store]);
}

function writeNames(old) {
  const text = (wanted) => {
    for (let index = 0; index < old.readUInt16BE(2); index++) {
      const at = 6 + index * 12;
      if (old.readUInt16BE(at + 6) !== wanted) continue;
      const from = old.readUInt16BE(4) + old.readUInt16BE(at + 10);
      return Buffer.from(old.subarray(from, from + old.readUInt16BE(at + 8))).swap16().toString("utf16le");
    }
    return "";
  };
  const names = [
    [0, text(0)],
    [1, "Kumbh Sans Figures"],
    [2, "Regular"],
    [3, "Kumbh Sans Figures 1"],
    [4, "Kumbh Sans Figures"],
    [6, "KumbhSansFigures"],
    [13, "This Font Software is licensed under the SIL Open Font License, Version 1.1."],
    [14, "https://scripts.sil.org/OFL"],
    [257, "Weight"],
  ];
  const words = names.map(([, words]) => Buffer.from(words, "utf16le").swap16());
  let from = 0;
  const records = names.map(([id], index) => {
    from += words[index].length;
    return u16(3, 1, 0x409, id, words[index].length, from - words[index].length);
  });
  return Buffer.concat([u16(0, names.length, 6 + names.length * 12), ...records, ...words]);
}

const characters = () => {
  const [first, last] = [digits.charCodeAt(0), digits.charCodeAt(9)];
  const map = u16(4, 32, 0, 4, 4, 1, 0, last, 65535, 0, first, 65535, 1 - first, 1, 0, 0);
  return Buffer.concat([u16(0, 1, 3, 1), u32(12), map]);
};

function checksum(data) {
  let sum = 0;
  const full = padded(data);
  for (let at = 0; at < full.length; at += 4) sum = (sum + full.readUInt32BE(at)) >>> 0;
  return sum;
}

/** Packs the tables. The outlines stay as they are: there are only ten of them. */
function writeWoff2(tables) {
  const order = Object.keys(tables).sort();
  // The font has a sum over the whole file in it, as if it were not packed.
  tables.head.writeUInt32BE(0, 8);
  let place = 12 + order.length * 16;
  const search = 2 ** Math.floor(Math.log2(order.length)) * 16;
  const directory = [u32(0x00010000), u16(order.length, search, Math.log2(search / 16), order.length * 16 - search)];
  for (const tag of order) {
    directory.push(Buffer.from(tag, "latin1"), u32(checksum(tables[tag]), place, tables[tag].length));
    place += padded(tables[tag]).length;
  }
  tables.head.writeUInt32BE((0xb1b0afba - checksum(Buffer.concat([...directory, ...order.map((tag) => padded(tables[tag]))]))) >>> 0, 8);

  const base128 = (value) => {
    const bytes = [value & 127];
    for (let rest = value >> 7; rest; rest >>= 7) bytes.unshift((rest & 127) | 128);
    return u8(...bytes);
  };
  /** A short number for the usual tables, the name itself for the others. 192: these outlines are not packed. */
  const named = (tag) => (known.includes(tag) ? u8(known.indexOf(tag) | (tag === "glyf" || tag === "loca" ? 192 : 0)) : Buffer.concat([u8(63), Buffer.from(tag, "latin1")]));
  const list = Buffer.concat(order.map((tag) => Buffer.concat([named(tag), base128(tables[tag].length)])));
  const packed = zlib.brotliCompressSync(Buffer.concat(order.map((tag) => tables[tag])), { params: { [zlib.constants.BROTLI_PARAM_QUALITY]: 11, [zlib.constants.BROTLI_PARAM_MODE]: zlib.constants.BROTLI_MODE_FONT } });
  const body = padded(Buffer.concat([list, packed]));
  return Buffer.concat([Buffer.from("wOF2"), u32(0x00010000, 48 + body.length), u16(order.length, 0), u32(place, packed.length), u16(1, 0), u32(0, 0, 0, 0, 0), body]);
}

/* ---------- The digits ---------- */

function findKumbh(folder = "out/_next/static/media") {
  for (const name of fs.readdirSync(folder)) {
    if (!name.endsWith(".woff2")) continue;
    const file = path.join(folder, name);
    try {
      readGlyphs(readWoff2(file).cmap);
      return file;
    } catch {
      // Another part of the font, without digits.
    }
  }
  throw new Error(`No font with digits in ${folder}. Run "npm run build" first.`);
}

const source = readWoff2(process.argv[2] ?? findKumbh());
const glyphs = readGlyphs(source.cmap);
const outlines = readOutlines(source.glyf);
const measured = source.hhea.readUInt16BE(34);
const widthOf = (glyph) => source.hmtx.readUInt16BE(Math.min(glyph, measured - 1) * 4);
const widths = glyphs.map(widthOf);
// The common width is that of the zero and a little more, so that the wide four has air as well.
const width = Math.round(widths[0] + (Math.max(...widths) - widths[0]) * 0.4);

const drawn = glyphs.map((glyph, index) => {
  if (!outlines[glyph]) throw new Error(`The digit ${index} has no outline of its own`);
  const shift = Math.round((width - widths[index]) / 2);
  return outlines[glyph].map((contour) => contour.map((point) => ({ ...point, x: point.x + shift })));
});
const parts = [Buffer.alloc(0), ...drawn.map(writeOutline)];
let sum = 0;
const loca = u32(0, ...parts.map((part) => (sum += part.length)));
const lefts = drawn.map((outline) => Math.min(...outline.flat().map((point) => point.x)));

const head = Buffer.from(source.head);
head.writeInt16BE(1, 50);
const hhea = Buffer.from(source.hhea);
hhea.writeUInt16BE(width, 10);
hhea.writeUInt16BE(parts.length, 34);
const maxp = Buffer.from(source.maxp);
maxp.writeUInt16BE(parts.length, 4);
const fvar = Buffer.from(source.fvar.subarray(0, source.fvar.readUInt16BE(4) + source.fvar.readUInt16BE(8) * 20));
fvar.writeUInt16BE(0, 12);

const font = writeWoff2({
  "OS/2": Buffer.from(source["OS/2"]),
  HVAR: writeWidthChange(readWidthChange(source.HVAR, glyphs[0]), parts.length),
  cmap: characters(),
  fvar,
  glyf: Buffer.concat(parts),
  gvar: writeChanges(source.gvar, glyphs),
  head,
  hhea,
  hmtx: Buffer.concat([u16(width, 0), ...lefts.map((left) => u16(width, left))]),
  loca,
  maxp,
  name: writeNames(source.name),
  post: Buffer.concat([u32(0x00030000), source.post.subarray(4, 32)]),
});
fs.writeFileSync(target, font);
console.log(`${target}: ${font.length} bytes, every digit ${width} units wide (before: ${widths.join(", ")})`);
