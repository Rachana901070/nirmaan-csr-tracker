// Minimal ZIP reader for the check scripts: reads the central directory and inflates each entry with Node's zlib.
// Only what our own ZIP writer produces (stored or deflated, no ZIP64), plus a CRC check on every entry.
import { crc32, inflateRawSync } from "node:zlib";

export function unzip(buf: Buffer): Map<string, Buffer> {
  const eocd = buf.lastIndexOf(Buffer.from([0x50, 0x4b, 0x05, 0x06]));
  if (eocd < 0) throw new Error("Not a ZIP file (no end of central directory).");
  const count = buf.readUInt16LE(eocd + 10);
  let p = buf.readUInt32LE(eocd + 16);
  const out = new Map<string, Buffer>();
  for (let i = 0; i < count; i++) {
    if (buf.readUInt32LE(p) !== 0x02014b50) throw new Error("Bad central directory entry.");
    const method = buf.readUInt16LE(p + 10);
    const crc = buf.readUInt32LE(p + 16);
    const csize = buf.readUInt32LE(p + 20);
    const nameLen = buf.readUInt16LE(p + 28);
    const extraLen = buf.readUInt16LE(p + 30);
    const commentLen = buf.readUInt16LE(p + 32);
    const local = buf.readUInt32LE(p + 42);
    const name = buf.subarray(p + 46, p + 46 + nameLen).toString("utf8");
    const lNameLen = buf.readUInt16LE(local + 26);
    const lExtraLen = buf.readUInt16LE(local + 28);
    const start = local + 30 + lNameLen + lExtraLen;
    const raw = buf.subarray(start, start + csize);
    const data = method === 8 ? inflateRawSync(raw) : Buffer.from(raw);
    if ((crc32(data) >>> 0) !== crc) throw new Error(`CRC mismatch in ${name}`);
    out.set(name, data);
    p += 46 + nameLen + extraLen + commentLen;
  }
  return out;
}

/** Reads every sheet of an .xlsx written by lib/ops-report/xlsx.ts back into rows of strings (inline strings and numbers). */
export function readWorkbook(buf: Buffer): { names: string[]; sheets: Map<string, string[][]>; raw: Map<string, string> } {
  const files = unzip(buf);
  const text = (n: string) => files.get(n)?.toString("utf8") ?? "";
  const names = [...text("xl/workbook.xml").matchAll(/<sheet name="([^"]*)"/g)].map((m) => unescapeXml(m[1]));
  const sheets = new Map<string, string[][]>();
  const raw = new Map<string, string>();
  names.forEach((name, i) => {
    const xml = text(`xl/worksheets/sheet${i + 1}.xml`);
    raw.set(name, xml);
    const rows: string[][] = [];
    for (const r of xml.matchAll(/<row r="(\d+)">([\s\S]*?)<\/row>/g)) {
      const cells: string[] = [];
      for (const c of r[2].matchAll(/<c r="([A-Z]+)\d+"[^>]*?(?:\/>|>([\s\S]*?)<\/c>)/g)) {
        const col = c[1].split("").reduce((n, ch) => n * 26 + ch.charCodeAt(0) - 64, 0) - 1;
        const body = c[2] ?? "";
        const t = body.match(/<t[^>]*>([\s\S]*?)<\/t>/);
        const v = body.match(/<v>([\s\S]*?)<\/v>/);
        cells[col] = t ? unescapeExcel(unescapeXml(t[1])) : v ? v[1] : "";
      }
      rows.push(Array.from({ length: cells.length }, (_, k) => cells[k] ?? ""));
    }
    sheets.set(name, rows);
  });
  return { names, sheets, raw };
}

function unescapeXml(s: string): string {
  return s.replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&amp;/g, "&");
}
function unescapeExcel(s: string): string {
  return s.replace(/_x([0-9A-Fa-f]{4})_/g, (_, h) => String.fromCharCode(parseInt(h, 16)));
}
