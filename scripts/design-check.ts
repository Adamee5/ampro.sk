/**
 * Design-system check – part of `bun run verify` (and CI). Fails when the
 * code leaves the design system (.agents/skills/design-system/SKILL.md):
 *
 * 1. A Tailwind default font size (text-xs … text-9xl) – the scale is only
 *    text-micro, text-small, text-body, text-lead, text-h3, text-h2, text-h1,
 *    text-display.
 * 2. An arbitrary font size (text-[0.7rem], text-[length:…], text-(length:…)).
 * 3. `font-size` (CSS property or SVG attribute) or a `font:` shorthand with
 *    a size anywhere outside the token file public/styles/tailwind.source.css.
 * 4. A heading that ends with a full stop: `title` / `eyebrow` fields in the
 *    CMS content (src/data/content) and literal <h1>–<h3> text in templates.
 * 5. Text contrast below 4.5:1 for the token pairs, in the dark and the light
 *    theme (computed from the OKLCH values in the token file).
 *
 * Run: `bun run design:check`. Prints file:line for every problem.
 */
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join, relative, sep } from "node:path";

const TOKENS = "public/styles/tailwind.source.css";
const problems: string[] = [];
const report = (file: string, line: number, message: string) => problems.push(`${file.split(sep).join("/")}:${line}  ${message}`);

const walk = (dir: string, exts: string[]): string[] =>
  readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) return walk(path, exts);
    return exts.some((ext) => name.endsWith(ext)) ? [path] : [];
  });

const lineOf = (text: string, index: number) => text.slice(0, index).split("\n").length;

// 1–3: font sizes ------------------------------------------------------------
const DEFAULT_SIZE = /(?<![\w-])(?:[a-z0-9-]+:)*text-(?:xs|sm|base|lg|xl|[2-9]xl)(?![\w-])/g;
const ARBITRARY_SIZE = /(?<![\w-])(?:[a-z0-9-]+:)*text-(?:\[(?:length:|[\d.]|clamp\(|calc\(|min\(|max\()[^\]]*\]|\(length:[^)]*\))/g;
const FONT_SIZE = /font-size\s*[:=]/g;
const FONT_SHORTHAND = /(?<![\w-])font\s*:\s*[^;"'}]*\d(?:px|rem|em|%|pt|vw)/g;

const sources = [
  ...walk("src", [".astro", ".ts", ".tsx", ".js", ".css"]),
  ...walk("public/styles", [".css"]).filter((file) => !file.endsWith("tailwind.css")),
];

for (const file of sources) {
  const text = readFileSync(file, "utf8");
  const rel = relative(".", file);
  const isTokens = rel.split(sep).join("/") === TOKENS;
  for (const match of text.matchAll(DEFAULT_SIZE)) {
    report(rel, lineOf(text, match.index), `Tailwind default size "${match[0]}" – use text-micro/small/body/lead/h3/h2/h1/display`);
  }
  for (const match of text.matchAll(ARBITRARY_SIZE)) {
    report(rel, lineOf(text, match.index), `arbitrary font size "${match[0]}" – use a named step`);
  }
  if (isTokens) continue;
  for (const match of text.matchAll(FONT_SIZE)) {
    report(rel, lineOf(text, match.index), `font-size outside ${TOKENS} – use a text-* step class (SVG: a diagram-* utility)`);
  }
  for (const match of text.matchAll(FONT_SHORTHAND)) {
    report(rel, lineOf(text, match.index), `"font:" shorthand with a size – use font-family/font-weight and a text-* class`);
  }
}

// 4: headings without a full stop ----------------------------------------------
const HEADING_KEYS = new Set(["title", "eyebrow", "heading", "formTitle", "successTitle"]);
const endsWithStop = (value: string) => /[^.]\.$/.test(value.trim());

const checkJson = (file: string, value: unknown, text: string, path: string[] = []) => {
  if (Array.isArray(value)) value.forEach((item, i) => checkJson(file, item, text, [...path, String(i)]));
  else if (value && typeof value === "object") {
    for (const [key, item] of Object.entries(value)) {
      // seo.title is the browser-tab title, not a heading on the page.
      if (typeof item === "string" && HEADING_KEYS.has(key) && path.at(-1) !== "seo" && endsWithStop(item)) {
        const index = text.indexOf(JSON.stringify(item));
        report(file, index >= 0 ? lineOf(text, index) : 1, `heading "${path.concat(key).join(".")}" ends with a full stop: "${item}"`);
      }
      checkJson(file, item, text, [...path, key]);
    }
  }
};
for (const file of walk("src/data/content", [".json"])) {
  const text = readFileSync(file, "utf8");
  checkJson(relative(".", file), JSON.parse(text), text);
}
for (const file of walk("src", [".astro"])) {
  const text = readFileSync(file, "utf8");
  for (const match of text.matchAll(/<(h[1-3])\b[^>]*>([^<{]*[^.<{])\.\s*<\/\1>/g)) {
    report(relative(".", file), lineOf(text, match.index), `<${match[1]}> ends with a full stop: "${match[2].trim()}."`);
  }
  for (const match of text.matchAll(/<(?:SectionIntro|PageHero|CtaBand)\b[^>]*\btitle="([^"]*[^."])\."/g)) {
    report(relative(".", file), lineOf(text, match.index), `heading title ends with a full stop: "${match[1]}."`);
  }
}

// 5: contrast of the token pairs in both themes -----------------------------------
const tokenText = readFileSync(TOKENS, "utf8");
const block = (selector: RegExp) => {
  const start = tokenText.search(selector);
  if (start < 0) return "";
  const open = tokenText.indexOf("{", start);
  let depth = 0;
  for (let i = open; i < tokenText.length; i++) {
    if (tokenText[i] === "{") depth++;
    if (tokenText[i] === "}" && --depth === 0) return tokenText.slice(open + 1, i);
  }
  return "";
};
const colours = (css: string) =>
  Object.fromEntries([...css.matchAll(/--color-([\w-]+):\s*(oklch\([^)]*\))/g)].map((m) => [m[1], m[2]]));
const dark = colours(block(/@theme\b/));
const light = { ...dark, ...colours(block(/\[data-theme="light"\]\s*\{/)) };

/** oklch(L C H) → relative luminance (WCAG). Alpha colours are skipped. */
const luminance = (value: string) => {
  const parts = value.replace(/oklch\(|\)/g, "").split(/\s+/).filter(Boolean);
  if (parts.includes("/")) return null;
  const [L, C, H] = parts.map(Number);
  const h = ((H || 0) * Math.PI) / 180;
  const a = C * Math.cos(h);
  const b = C * Math.sin(h);
  const l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3;
  const m = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3;
  const s = (L - 0.0894841775 * a - 1.291485548 * b) ** 3;
  const clamp = (x: number) => Math.min(1, Math.max(0, x));
  const r = clamp(4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s);
  const g = clamp(-1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s);
  const bl = clamp(-0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s);
  return 0.2126 * r + 0.7152 * g + 0.0722 * bl;
};
const ratio = (x: number, y: number) => (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05);

const surfaces = ["background", "surface", "surface-alt", "surface-elevated"];
const pairs: Array<[string, string]> = [
  ...["foreground", "muted", "subtle", "primary", "energy", "burn", "danger"].flatMap((text) => surfaces.map((bg) => [text, bg] as [string, string])),
  ...["primary", "foreground", "muted"].map((text) => [text, "primary-deep"] as [string, string]),
  ...["energy", "foreground", "muted"].map((text) => [text, "energy-deep"] as [string, string]),
  ...["burn", "foreground", "muted"].map((text) => [text, "burn-deep"] as [string, string]),
  ["foreground", "primary-deep-hover"],
  ["foreground", "energy-deep-hover"],
  ["on-primary", "primary"],
  ["on-energy", "energy"],
  ["on-burn", "burn"],
  ["on-action", "action"],
  ["on-action", "action-hover"],
  ["on-ink", "ink"],
  ["on-ink-muted", "ink"],
  ["footer-text", "footer-bg"],
];
const tokenLine = (name: string) => lineOf(tokenText, Math.max(0, tokenText.indexOf(`--color-${name}:`)));

for (const [theme, palette] of [["dark", dark], ["light", light]] as const) {
  for (const [text, bg] of pairs) {
    if (!palette[text] || !palette[bg]) {
      report(TOKENS, 1, `missing token --color-${palette[text] ? bg : text} (${theme})`);
      continue;
    }
    const a = luminance(palette[text]);
    const b = luminance(palette[bg]);
    if (a === null || b === null) continue;
    const value = ratio(a, b);
    if (value < 4.5) report(TOKENS, tokenLine(text), `${theme}: ${text} on ${bg} is ${value.toFixed(2)}:1 (needs 4.5:1)`);
  }
}

if (problems.length) {
  console.error(`Design check failed – ${problems.length} problem(s):\n`);
  for (const problem of problems) console.error(`  ${problem}`);
  console.error("\nRules: .agents/skills/design-system/SKILL.md");
  process.exit(1);
}
console.log(`Design check passed: ${sources.length} files, type scale, headings and ${pairs.length * 2} contrast pairs.`);
