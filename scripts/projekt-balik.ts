/**
 * Package of a client project for the private bucket (functions/api/projekt.ts).
 * Output goes OUTSIDE the repository – it contains client documents and the key.
 *
 *   bun scripts/projekt-balik.ts <zoznam.json> <output folder>
 *
 * zoznam.json: { "slug", "url", "do"?, "casti": [{ "stav", "nazov", "priecinok", "vyber"? }] }
 *   stav      zamerany | buracie | navrh | realizacia | spolocne
 *   slova     optional { "situacia": "situácia" } – diacritics missing in the file names
 *   priecinok folder with PDF files; vyber = regular expression on the file name
 *
 * Writes <output>/<slug>/{pristup.json, obsah.json, subory/…}, the QR code
 * (SVG for print + PNG) and pristup.txt with the link. An existing key is kept,
 * so a printed QR code stays valid when the drawings change. Give --novy-kluc
 * to replace it.
 */
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import { basename, join, resolve } from "node:path";
import { createHash, randomBytes } from "node:crypto";
import QRCode from "qrcode";
import sharp from "sharp";
import * as mupdf from "mupdf";

interface Part {
  stav: string;
  nazov: string;
  priecinok: string;
  vyber?: string;
}
const [listFile, outDir] = process.argv.slice(2).filter((arg) => !arg.startsWith("--"));
if (!listFile || !outDir) throw new Error("bun scripts/projekt-balik.ts <zoznam.json> <output folder>");
if (resolve(outDir).toLowerCase().startsWith(process.cwd().toLowerCase())) throw new Error("The output must be outside the (public) repository.");

const config = JSON.parse(readFileSync(listFile, "utf8")) as { slug: string; url: string; do?: string; slova?: Record<string, string>; casti: Part[] };
const root = join(outDir, config.slug);
const files = join(root, "subory");
rmSync(files, { recursive: true, force: true }); // generated copies only
mkdirSync(files, { recursive: true });

const ascii = (name: string) =>
  name.normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^\w.-]+/g, "-").replace(/-+/g, "-").toLowerCase();

const parts = [];
for (const part of config.casti) {
  const names = readdirSync(part.priecinok)
    .filter((name) => /\.pdf$/i.test(name) && (!part.vyber || new RegExp(part.vyber).test(name)))
    .sort((a, b) => a.localeCompare(b, "sk", { numeric: true }));
  const list = [];
  for (const name of names) {
    const bytes = readFileSync(join(part.priecinok, name));
    const file = `${part.stav}/${ascii(name)}`;
    mkdirSync(join(files, part.stav), { recursive: true });
    writeFileSync(join(files, file), bytes);
    const page = mupdf.Document.openDocument(bytes, "application/pdf").loadPage(0);
    const picture = page.toPixmap(mupdf.Matrix.scale(1.2, 1.2), mupdf.ColorSpace.DeviceRGB, false).asPNG();
    const preview = file.replace(/\.pdf$/, ".webp");
    writeFileSync(join(files, preview), await sharp(picture).resize(640, 453, { fit: "contain", background: "#fff" }).webp({ quality: 78 }).toBuffer());
    // "NAV_01-koordinacna situacia.pdf" → number and title
    const stem = basename(name, ".pdf").replace(/\.pdf$/i, "");
    const match = stem.match(/^((?:[A-Z]+_)*[A-Z]*[\d.]+)[-_ ]+(.*)$/);
    const title = (match?.[2] ?? stem).replace(/_/g, " ").replace(/[a-z]+/gi, (word) => config.slova?.[word.toLowerCase()] ?? word).trim();
    list.push({ subor: file, nahlad: preview, cislo: match?.[1], nazov: title.charAt(0).toUpperCase() + title.slice(1), velkost: bytes.length });
  }
  if (list.length) parts.push({ stav: part.stav, nazov: part.nazov, subory: list });
}

const secret = join(outDir, `${config.slug}-pristup.txt`);
const known = existsSync(secret) && !process.argv.includes("--novy-kluc") ? readFileSync(secret, "utf8").match(/#k=([\w-]+)/)?.[1] : undefined;
const key = known ?? randomBytes(18).toString("base64url");
const link = `${config.url}#k=${key}`;
writeFileSync(secret, `${link}\n`);
writeFileSync(join(root, "pristup.json"), JSON.stringify({ kluce: [{ hash: createHash("sha256").update(key).digest("hex"), pre: "klient", do: config.do }] }));
writeFileSync(join(root, "obsah.json"), JSON.stringify({ aktualizovane: new Date().toLocaleDateString("sk-SK", { timeZone: "Europe/Bratislava" }), casti: parts }));

const qr = { errorCorrectionLevel: "M" as const, margin: 4, color: { dark: "#000000", light: "#ffffff" } };
writeFileSync(join(outDir, `${config.slug}-QR.svg`), await QRCode.toString(link, { ...qr, type: "svg" }));
await QRCode.toFile(join(outDir, `${config.slug}-QR.png`), link, { ...qr, width: 1200 });

const count = parts.reduce((sum, part) => sum + part.subory.length, 0);
const total = parts.flatMap((part) => part.subory).reduce((sum, file) => sum + statSync(join(files, file.subor)).size, 0);
console.log(`${count} documents, ${(total / 1048576).toFixed(1)} MB → ${root}`);
