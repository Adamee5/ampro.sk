/**
 * Single source of site content.
 *
 * Everything editable lives in `src/data/content/*.json`, which Decap CMS
 * (`/admin/`) reads and writes. This module only composes those files into
 * one typed object and derives convenience fields (address, phones, …), so
 * components never import JSON directly.
 */
import settings from "./content/settings.json";
import home from "./content/home.json";
import projectsPage from "./content/projects.json";
import contact from "./content/contact.json";
import pricing from "./content/pricing.json";
import guide from "./content/guide.json";
import b2b from "./content/b2b.json";

export interface GalleryImage {
  /** Image set base path, e.g. /gallery/projekty/<slug>/<slug>-01 (see src/lib/image-set.ts). */
  src: string;
  alt?: string;
  hidden?: boolean;
  /** Focus point in percent, kept in frame when tiles crop the photo. */
  focus?: { x: number; y: number };
}

export interface Project {
  order?: number;
  slug: string;
  title: string;
  /** Short line under the title, e.g. "Rodinný dom, Žilina · 2026". */
  subtitle?: string;
  /** Description in Markdown (bold, italics, lists, links) from the CMS editor. */
  text: string;
  images: GalleryImage[];
  /** Kept in the CMS but not published. */
  hidden?: boolean;
}

// One file per project (CMS folder collection "Referencie"), sorted by `order`.
const projects = Object.values(
  import.meta.glob<Project>("./content/projects/*.json", { eager: true, import: "default" }),
).sort((a, b) => (a.order ?? 99) - (b.order ?? 99) || a.title.localeCompare(b.title, settings.language));

export interface Education {
  order?: number;
  slug: string;
  title: string;
  issuer?: string;
  date?: string;
  text?: string;
  images: GalleryImage[];
  /** Optional PDF uploaded in the CMS (public path). */
  pdf?: string;
  hidden?: boolean;
}

// One file per course or lecture (CMS collection "Vzdelávanie"); none yet is fine.
const education = Object.values(
  import.meta.glob<Education>("./content/vzdelavanie/*.json", { eager: true, import: "default" }),
)
  .filter((entry) => !entry.hidden)
  .map((entry) => ({ ...entry, images: entry.images ?? [] }))
  .sort((a, b) => (a.order ?? 99) - (b.order ?? 99) || a.title.localeCompare(b.title, settings.language));

const company = settings.company;
const address = `${company.street}, ${company.postalCode} ${company.city}`;

export const site = {
  name: settings.name,
  /** Name shown next to the logo in the header; falls back to `name`. */
  headerName: settings.headerName || settings.name,
  tagline: settings.tagline,
  language: settings.language,
  siteUrl: (import.meta.env.PUBLIC_SITE_URL || import.meta.env.SITE || "https://www.ampro.sk").replace(/\/$/, ""),
  description: settings.description,
  keywords: settings.keywords,
  googleSiteVerification: settings.googleSiteVerification,
  gtmId: settings.analytics.gtmId,
  turnstileSiteKey: settings.antispam.turnstileSiteKey,
  nav: [
    { href: "/konfigurator/", label: "Projekcia" },
    { href: "/energeticky-certifikat/", label: "Energetika" },
    { href: "/pre-firmy/", label: "Pre firmy" },
    { href: "/showroom/", label: "Showroom" },
    { href: "/referencie/", label: "Referencie" },
    { href: "/vzdelavanie/", label: "Vzdelávanie" },
    { href: "/zahraj-sa/", label: "Zahraj sa" },
    { href: "/stretnutie/", label: "Stretnutie" },
    { href: "/kontakt/", label: "Kontakt" },
  ],
  social: settings.social,
  credentials: settings.credentials,
  company: {
    ...company,
    address,
    phones: company.contacts.map((person) => person.phone).filter(Boolean),
    emails: company.contacts.map((person) => person.email).filter(Boolean),
  },
  home,
  projectsPage,
  education,
  projects: projects.filter((project) => !project.hidden).map((project) => ({ ...project, images: project.images ?? [] })),
  contactPage: contact,
  pricing,
  guide,
  b2b,
};

export type SiteData = typeof site;

/** `+421 910 000 000` → `tel:+421910000000` */
export const telHref = (phone: string) => `tel:${phone.replace(/\s+/g, "")}`;

/** 1234.5 → "1 235 €" (Slovak grouping, whole euros). */
export const formatEuro = (value: number) =>
  `${Math.round(value).toLocaleString("sk-SK").replace(/ /g, " ")} €`;
