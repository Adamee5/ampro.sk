/** Colour meaning (design-system skill): blue = Projekcia, green = Energetika, orange = Koľko spáli. */
export type Tone = "projekcia" | "energetika" | "burn" | "neutral";

/** Short page name and colour for the header label and the page hero. */
export const pages: Record<string, { label: string; tone: Tone }> = {
  "/": { label: "Úvod", tone: "neutral" },
  "/konfigurator/": { label: "Projekcia", tone: "projekcia" },
  "/energeticky-certifikat/": { label: "Energetika", tone: "energetika" },
  "/pre-firmy/": { label: "Pre firmy", tone: "projekcia" },
  "/showroom/": { label: "Showroom", tone: "neutral" },
  "/referencie/": { label: "Referencie", tone: "neutral" },
  "/vzdelavanie/": { label: "Vzdelávanie", tone: "neutral" },
  "/zahraj-sa/": { label: "Zahraj sa", tone: "neutral" },
  "/stretnutie/": { label: "Stretnutie", tone: "neutral" },
  "/kontakt/": { label: "Kontakt", tone: "neutral" },
  "/sprievodca/": { label: "Sprievodca", tone: "neutral" },
  "/ako-funguje-tepelne-cerpadlo/": { label: "Tepelné čerpadlo", tone: "energetika" },
  "/ochrana-osobnych-udajov/": { label: "Ochrana údajov", tone: "neutral" },
};

/** "/kontakt" → "/kontakt/" (the site uses trailing slashes). */
export const slashed = (pathname: string) => (pathname === "/" || pathname.endsWith("/") ? pathname : `${pathname}/`);

export interface ReferenceLink {
  href: string;
  label: string;
}

export const withBase = (path: string) => {
  const base = import.meta.env.BASE_URL || "/";
  if (/^([a-z]+:)?\/\//i.test(path) || path.startsWith("mailto:") || path.startsWith("tel:") || path.startsWith("#")) {
    return path;
  }
  const trimmed = path.replace(/^\//, "");
  return base.endsWith("/") ? `${base}${trimmed}` : `${base}/${trimmed}`;
};

export const normalizePath = (value: string) => {
  if (!value) return "/";
  try {
    const base = import.meta.env.BASE_URL || "/";
    const tmp = new URL(value, "http://local");
    let path = tmp.pathname;
    const cleanBase = base.endsWith("/") ? base.slice(0, -1) : base;
    if (cleanBase !== "/" && path.startsWith(cleanBase)) {
      path = path.slice(cleanBase.length) || "/";
    }
    path = path.replace(/^\/en\//, "/").replace(/^\/en$/, "/");
    if (path !== "/" && path.endsWith("/")) {
      path = path.slice(0, -1);
    }
    return path || "/";
  } catch (error) {
    console.warn("Failed to normalize path", value, error);
    return value;
  }
};
