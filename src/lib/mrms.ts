// NOAA MRMS MESH (radar-estimated maximum hail size) decoding and the compact tile format we store.
// Grid: 7000 x 3500 cells of 0.01°, first cell centre 54.995 N, 129.995 W. GRIB2 template 5.41 (PNG-packed).

export const MIN_HAIL_INCHES = 0.5;
export interface HailCell { lat: number; lng: number; inches: number }

/** Product/grid identity verified against NOAA's current MESH Max 1440min GRIB2 product. */
export function isExpectedMeshGrid({ nx, ny, lat1, lon1, scanMode, productTemplate, category, parameter }: {
  nx: number; ny: number; lat1: number; lon1: number; scanMode: number; productTemplate: number; category: number; parameter: number;
}) {
  return nx === 7000 && ny === 3500 && Math.abs(lat1 - 54.995) < 1e-6 && Math.abs(lon1 + 129.995) < 1e-6
    && scanMode === 0 && productTemplate === 0 && category === 3 && parameter === 34;
}

/** GRIB2 section 1 reference time: the source product's valid/reference time, never our download time. */
export function gribReferenceTime(b: Uint8Array): string | null {
  if (b.length < 35) return null;
  const dv = new DataView(b.buffer, b.byteOffset, b.byteLength);
  if (dv.getUint32(0) !== 0x47524942 || dv.getUint32(16) !== 21 || b[20] !== 1) return null;
  const year = dv.getUint16(28), month = b[30]!, day = b[31]!, hour = b[32]!, minute = b[33]!, second = b[34]!;
  const ms = Date.UTC(year, month - 1, day, hour, minute, second);
  const d = new Date(ms);
  if (!Number.isFinite(ms) || d.getUTCFullYear() !== year || d.getUTCMonth() !== month - 1 || d.getUTCDate() !== day || d.getUTCHours() !== hour || d.getUTCMinutes() !== minute || d.getUTCSeconds() !== second) return null;
  return d.toISOString();
}

const toInches = (b: number) => b / 20;
const fromInches = (n: number) => Math.min(255, Math.round(n * 20));

async function inflate(data: Uint8Array, format: "gzip" | "deflate"): Promise<ReadableStream<Uint8Array>> {
  return new Blob([data as BlobPart]).stream().pipeThrough(new DecompressionStream(format)) as ReadableStream<Uint8Array>;
}

async function readAll(stream: ReadableStream<Uint8Array>) {
  const parts: Uint8Array[] = []; let n = 0;
  const r = stream.getReader();
  for (;;) { const { done, value } = await r.read(); if (done) break; parts.push(value); n += value.length; }
  const out = new Uint8Array(n); let o = 0; for (const p of parts) { out.set(p, o); o += p.length; }
  return out;
}

/** Decodes a gzipped MRMS MESH GRIB2 file and returns hail ≥ min inches grouped into 1° tiles of (dy, dx, size) byte triples. */
export async function decodeMeshTiles(gz: Uint8Array, minInches = MIN_HAIL_INCHES): Promise<{ tiles: Map<string, number[]>; cells: number; validAt: string | null }> {
  const b = await readAll(await inflate(gz, "gzip"));
  const dv = new DataView(b.buffer, b.byteOffset, b.byteLength);
  if (dv.getUint32(0) !== 0x47524942) throw new Error("Not GRIB");
  const validAt = gribReferenceTime(b);
  let i = 16; let nx = 0, ny = 0, lat1 = 0, lon1 = 0, scanMode = -1, productTemplate = -1, category = -1, parameter = -1, R = 0, E = 0, D = 0, png: Uint8Array | null = null;
  while (i < b.length - 4 && dv.getUint32(i) !== 0x37373737) {
    const len = dv.getUint32(i); const sec = b[i + 4];
    if (len < 5 || i + len > b.length - 4) throw new Error("Invalid GRIB section length");
    if (sec === 3) {
      if (len < 72) throw new Error("Invalid GRIB grid section");
      nx = dv.getUint32(i + 30); ny = dv.getUint32(i + 34); lat1 = dv.getUint32(i + 46) / 1e6; lon1 = dv.getUint32(i + 50) / 1e6 - 360; scanMode = b[i + 71]!;
    }
    if (sec === 4) {
      if (len < 11) throw new Error("Invalid GRIB product section");
      productTemplate = dv.getUint16(i + 7); category = b[i + 9]!; parameter = b[i + 10]!;
    }
    if (sec === 5) {
      if (dv.getUint16(i + 9) !== 41) throw new Error("Unsupported GRIB packing");
      R = dv.getFloat32(i + 11); const e = dv.getUint16(i + 15); E = e & 0x8000 ? -(e & 0x7fff) : e; const d = dv.getUint16(i + 17); D = d & 0x8000 ? -(d & 0x7fff) : d;
    }
    if (sec === 7) png = b.subarray(i + 5, i + len);
    i += len;
  }
  if (!png || !isExpectedMeshGrid({ nx, ny, lat1, lon1, scanMode, productTemplate, category, parameter })) throw new Error("Unexpected MRMS product or grid");
  // Collect PNG IDAT chunks and reject truncated or mismatched raster metadata.
  if (png.length < 33 || png[0] !== 137 || String.fromCharCode(...png.subarray(1, 4)) !== "PNG") throw new Error("Invalid GRIB PNG payload");
  const pv = new DataView(png.buffer, png.byteOffset, png.byteLength);
  const idat: Uint8Array[] = []; let j = 8; let bitDepth = 16, pngNx = 0, pngNy = 0;
  while (j < png.length) {
    if (j + 12 > png.length) throw new Error("Truncated PNG chunk");
    const L = pv.getUint32(j); const t = String.fromCharCode(png[j + 4]!, png[j + 5]!, png[j + 6]!, png[j + 7]!);
    if (j + 12 + L > png.length) throw new Error("Invalid PNG chunk length");
    if (t === "IHDR") { bitDepth = png[j + 16]!; pngNx = pv.getUint32(j + 8); pngNy = pv.getUint32(j + 12); }
    if (t === "IDAT") idat.push(png.subarray(j + 8, j + 8 + L));
    j += 12 + L;
  }
  if (bitDepth !== 16 || pngNx !== nx || pngNy !== ny || !idat.length) throw new Error("Unexpected PNG raster");
  const bpp = 2, stride = nx * bpp;
  // Raw MM threshold in packed units: value = (R + X·2^E) / 10^D  (millimetres).
  const scale = Math.pow(2, E), div = Math.pow(10, D);
  const minMm = minInches * 25.4;
  const tiles = new Map<string, number[]>(); let cells = 0;
  let prev = new Uint8Array(stride), cur = new Uint8Array(stride);
  let row = 0, pos = -1, filter = 0; // pos -1 = waiting for filter byte
  const reader = (await inflate(new Uint8Array(await new Blob(idat as BlobPart[]).arrayBuffer()), "deflate")).getReader();
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    for (let k = 0; k < value.length; k++) {
      if (pos < 0) { filter = value[k]!; pos = 0; if (filter > 4) throw new Error("Invalid PNG row filter"); continue; }
      const x = value[k]!;
      const a = pos >= bpp ? cur[pos - bpp]! : 0, up = prev[pos]!, ul = pos >= bpp ? prev[pos - bpp]! : 0;
      let p = 0;
      if (filter === 1) p = a; else if (filter === 2) p = up; else if (filter === 3) p = (a + up) >> 1;
      else if (filter === 4) { const pa = Math.abs(up - ul), pb = Math.abs(a - ul), pc = Math.abs(a + up - 2 * ul); p = pa <= pb && pa <= pc ? a : pb <= pc ? up : ul; }
      cur[pos] = (x + p) & 255;
      if (++pos === stride) {
        const lat = lat1 - row * 0.01;
        for (let c = 0; c < nx; c++) {
          const raw = (cur[c * 2]! << 8) | cur[c * 2 + 1]!;
          if (raw === 0) continue;
          const mm = (R + raw * scale) / div;
          if (mm < minMm) continue;
          const lng = lon1 + c * 0.01;
          const tl = Math.floor(lat), tn = Math.floor(lng);
          const key = `${tl},${tn}`;
          let arr = tiles.get(key); if (!arr) { arr = []; tiles.set(key, arr); }
          arr.push(Math.min(99, Math.floor((lat - tl) * 100 + 1e-6)), Math.min(99, Math.floor((lng - tn) * 100 + 1e-6)), fromInches(mm / 25.4));
          cells++;
        }
        const t = prev; prev = cur; cur = t; pos = -1; row++;
        if (row >= ny) break;
      }
    }
  }
  if (row !== ny || pos !== -1) throw new Error("Incomplete MRMS raster rows");
  return { tiles, cells, validAt };
}

export const toHex = (bytes: number[]) => "\\x" + bytes.map((n) => n.toString(16).padStart(2, "0")).join("");
export function fromHex(hex: string): Uint8Array {
  const h = hex.startsWith("\\x") ? hex.slice(2) : hex;
  const out = new Uint8Array(h.length / 2);
  for (let i = 0; i < out.length; i++) out[i] = parseInt(h.substr(i * 2, 2), 16);
  return out;
}

/** Expands one stored tile into hail cells (cell centres). */
export function tileCells(tileLat: number, tileLon: number, bytes: Uint8Array): HailCell[] {
  const out: HailCell[] = [];
  for (let i = 0; i + 2 < bytes.length; i += 3) out.push({ lat: tileLat + (bytes[i]! + 0.5) / 100, lng: tileLon + (bytes[i + 1]! + 0.5) / 100, inches: toInches(bytes[i + 2]!) });
  return out;
}

/** 1° tiles that cover a radius (miles) around a point. */
export function tilesAround(lat: number, lng: number, miles: number) {
  if (!Number.isFinite(lat) || !Number.isFinite(lng) || !Number.isFinite(miles) || Math.abs(lat) > 90 || Math.abs(lng) > 180 || miles < 0 || miles > 1000) return [];
  const dLat = miles / 69, dLng = Math.min(180, miles / (69 * Math.max(0.01, Math.cos((lat * Math.PI) / 180))));
  const out: { lat: number; lon: number }[] = [];
  for (let a = Math.floor(lat - dLat); a <= Math.floor(lat + dLat); a++) for (let o = Math.floor(lng - dLng); o <= Math.floor(lng + dLng); o++) {
    if (a >= -90 && a < 90 && o >= -180 && o < 180) out.push({ lat: a, lon: o });
  }
  return out;
}

/** Convective day D runs 12Z D → 12Z D+1; its 24-hour max file is stamped 12:00Z on D+1. */
export function archiveValidAt(day: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(day)) throw new Error("Invalid MRMS archive day");
  const d = new Date(day + "T12:00:00Z");
  if (!Number.isFinite(d.getTime()) || d.toISOString().slice(0, 10) !== day) throw new Error("Invalid MRMS archive day");
  d.setUTCDate(d.getUTCDate() + 1);
  return d.toISOString();
}
export function archiveUrl(day: string) {
  const ymd = archiveValidAt(day).slice(0, 10).replace(/-/g, "");
  return `https://noaa-mrms-pds.s3.amazonaws.com/CONUS/MESH_Max_1440min_00.50/${ymd}/MRMS_MESH_Max_1440min_00.50_${ymd}-120000.grib2.gz`;
}
export const LIVE_URL = "https://mrms.ncep.noaa.gov/2D/MESH_Max_1440min/MRMS_MESH_Max_1440min.latest.grib2.gz";
