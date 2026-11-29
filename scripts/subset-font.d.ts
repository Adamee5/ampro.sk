// subset-font ships no types; only what scripts/fonts.ts uses.
declare module "subset-font" {
  interface Options {
    targetFormat?: "woff2" | "woff" | "sfnt" | "truetype";
    variationAxes?: Record<string, number | { min: number; max: number; default?: number }>;
  }
  export default function subsetFont(font: Uint8Array, text: string, options?: Options): Promise<Uint8Array>;
}
