/**
 * Self-hosted web fonts: Space Grotesk (headings) and Inter (text).
 *
 * Source: the Fontsource variable packages (OFL, devDependencies). Each
 * family is cut to what the site needs and written to public/fonts/:
 * - `<family>-latin.woff2`     Basic Latin + Latin-1 + punctuation, € …
 * - `<family>-latin-ext.woff2` Latin Extended-A (č ď ľ ĺ ň ŕ š ť ž ě ř ů …)
 * - the weight axis limited to the weights the design system uses.
 *
 * BaseLayout loads both files with matching `unicode-range`, plus metric
 * fallbacks (see the design-system and performance-audit skills).
 * Run after updating the font packages: `bun run fonts`.
 */
import { copyFileSync, readFileSync, writeFileSync } from "node:fs";
import subsetFont from "subset-font";

/** Inclusive code point ranges → the characters subset-font keeps. */
const chars = (...ranges: Array<[number, number]>) =>
  ranges.flatMap(([from, to]) => Array.from({ length: to - from + 1 }, (_, i) => String.fromCodePoint(from + i))).join("");

const LATIN = chars([0x20, 0x7e], [0xa0, 0xff], [0x2010, 0x2027], [0x2030, 0x203a], [0x20ac, 0x20ac], [0x2122, 0x2122], [0x2190, 0x2193], [0x2212, 0x2212]);
const LATIN_EXT = chars([0x100, 0x17f]);

const families = [
  { name: "SpaceGrotesk", pkg: "space-grotesk", wght: { min: 500, max: 700 } },
  { name: "Inter", pkg: "inter", wght: { min: 400, max: 700 } },
] as const;

for (const family of families) {
  const dir = `node_modules/@fontsource-variable/${family.pkg}`;
  for (const [subset, text] of [["latin", LATIN], ["latin-ext", LATIN_EXT]] as const) {
    const source = readFileSync(`${dir}/files/${family.pkg}-${subset}-wght-normal.woff2`);
    const out = await subsetFont(source, text, {
      targetFormat: "woff2",
      variationAxes: { wght: { min: family.wght.min, max: family.wght.max, default: family.wght.min } },
    });
    const file = `public/fonts/${family.name}-${subset}.woff2`;
    writeFileSync(file, out);
    console.log(`${file}  ${(out.length / 1024).toFixed(1)} kB`);
  }
  copyFileSync(`${dir}/LICENSE`, `public/fonts/LICENSE-${family.pkg}.txt`);
}
