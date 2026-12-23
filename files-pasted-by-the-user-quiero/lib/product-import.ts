import { inflateRawSync } from "node:zlib";

function entries(buffer: Buffer) {
  let eocd = -1;
  for (let i = buffer.length - 22; i >= Math.max(0, buffer.length - 65558); i--) if (buffer.readUInt32LE(i) === 0x06054b50) { eocd = i; break; }
  if (eocd < 0) throw new Error("El archivo no parece ser un Excel .xlsx válido.");
  const count = buffer.readUInt16LE(eocd + 10); let offset = buffer.readUInt32LE(eocd + 16);
  const files = new Map<string, Buffer>();
  for (let i = 0; i < count; i++) {
    if (buffer.readUInt32LE(offset) !== 0x02014b50) throw new Error("El archivo Excel está dañado.");
    const method = buffer.readUInt16LE(offset + 10), size = buffer.readUInt32LE(offset + 20), nameLen = buffer.readUInt16LE(offset + 28), extraLen = buffer.readUInt16LE(offset + 30), commentLen = buffer.readUInt16LE(offset + 32), local = buffer.readUInt32LE(offset + 42);
    const name = buffer.toString("utf8", offset + 46, offset + 46 + nameLen); const localName = buffer.readUInt16LE(local + 26), localExtra = buffer.readUInt16LE(local + 28), start = local + 30 + localName + localExtra;
    const packed = buffer.subarray(start, start + size);
    if (name.endsWith(".xml") || name.endsWith(".rels")) files.set(name, method === 0 ? packed : method === 8 ? inflateRawSync(packed) : Buffer.alloc(0));
    offset += 46 + nameLen + extraLen + commentLen;
  }
  return files;
}
const decode = (s: string) => s.replace(/&amp;/g,"&").replace(/&lt;/g,"<").replace(/&gt;/g,">").replace(/&quot;/g,'"').replace(/&apos;/g,"'").replace(/&#(\d+);/g,(_,n)=>String.fromCodePoint(Number(n))).replace(/&#x([\da-f]+);/gi,(_,n)=>String.fromCodePoint(parseInt(n,16)));
export function readProductWorkbook(buffer: Buffer): string[][] {
  const files = entries(buffer), workbook = files.get("xl/workbook.xml")?.toString("utf8"), rels = files.get("xl/_rels/workbook.xml.rels")?.toString("utf8");
  if (!workbook || !rels) throw new Error("No se encontró una hoja de cálculo dentro del archivo.");
  const sheet = workbook.match(/<(?:[\w.-]+:)?sheet\b[^>]*\br:id="([^"]+)"/); if (!sheet) throw new Error("El Excel no contiene hojas.");
  const relation = [...rels.matchAll(/<(?:[\w.-]+:)?Relationship\b([^>]*)\/?\s*>/g)].find(x=>x[1].match(/\bId="([^"]+)"/)?.[1]===sheet[1]);
  const relationTarget = relation?.[1].match(/\bTarget="([^"]+)"/)?.[1];
  if (!relationTarget) throw new Error("No se pudo abrir la primera hoja del Excel.");
  const target = relationTarget.startsWith("/") ? relationTarget.slice(1) : `xl/${relationTarget}`;
  const xml = files.get(target)?.toString("utf8"); if (!xml) throw new Error("No se pudo leer la primera hoja del Excel.");
  const shared = files.get("xl/sharedStrings.xml")?.toString("utf8") || "";
  const strings = [...shared.matchAll(/<(?:[\w.-]+:)?si\b[^>]*>([\s\S]*?)<\/(?:[\w.-]+:)?si>/g)].map(x=>[...x[1].matchAll(/<(?:[\w.-]+:)?t\b[^>]*>([\s\S]*?)<\/(?:[\w.-]+:)?t>/g)].map(t=>decode(t[1])).join(""));
  const rows: string[][] = [];
  for (const row of xml.matchAll(/<(?:[\w.-]+:)?row\b[^>]*>([\s\S]*?)<\/(?:[\w.-]+:)?row>/g)) {
    const cells: string[] = [];
    for (const cell of row[1].matchAll(/<(?:[\w.-]+:)?c\b([^>]*?)(?:\/>|>([\s\S]*?)<\/(?:[\w.-]+:)?c>)/g)) {
      const ref = cell[1].match(/\br="([A-Z]+)\d+"/)?.[1]; if (!ref) continue;
      let col = 0; for (const c of ref) col = col * 26 + c.charCodeAt(0) - 64; col--;
      const content = cell[2] || "";
      const type = cell[1].match(/\bt="([^"]+)"/)?.[1], value = content.match(/<(?:[\w.-]+:)?v>([\s\S]*?)<\/(?:[\w.-]+:)?v>/)?.[1] ?? [...content.matchAll(/<(?:[\w.-]+:)?t\b[^>]*>([\s\S]*?)<\/(?:[\w.-]+:)?t>/g)].map(t=>decode(t[1])).join("");
      cells[col] = type === "s" ? strings[Number(value)] ?? "" : decode(value);
    }
    rows.push(cells);
  }
  return rows;
}
