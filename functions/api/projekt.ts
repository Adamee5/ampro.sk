/**
 * Client documentation (drawings, reports) behind a project key.
 *
 * The repository is public, so nothing with client data lives in it: the PDFs,
 * the list of sheets and the key hashes are only in the private R2 bucket
 * (binding PROJEKTY), one folder per project:
 *
 *   <slug>/pristup.json   { "kluce": [{ "hash": "<sha-256 hex>", "pre": "klient", "do": "2027-12-31" }] }
 *   <slug>/obsah.json     { "aktualizovane": "…", "casti": [{ "stav", "nazov", "subory": [{ "subor", "nazov", … }] }] }
 *   <slug>/subory/…       PDFs and previews
 *
 * POST /api/projekt  { projekt, kluc }          → checks the key, sets the cookie, returns obsah.json
 * GET  /api/projekt?projekt=<slug>              → obsah.json (cookie)
 * GET  /api/projekt?projekt=<slug>&subor=<file> → the file (cookie); &stiahnut=1 as a download
 *
 * The key travels in the URL fragment of the QR code (#k=…), which browsers
 * never send to a server, and then only in a POST body – so it is in no log.
 * Every request checks the hash again: removing it from pristup.json closes
 * the access at once. Built by scripts/projekt-balik.ts.
 */
interface R2Object {
  body: ReadableStream;
  size: number;
  httpEtag: string;
  json<T>(): Promise<T>;
}
interface Env {
  PROJEKTY?: { get(key: string): Promise<R2Object | null> };
}
interface Context {
  request: Request;
  env: Env;
}
interface Access {
  kluce: Array<{ hash: string; pre?: string; do?: string }>;
}
interface Contents {
  casti: Array<{ subory: Array<{ subor: string; nahlad?: string }> }>;
}

const SLUG = /^[a-z0-9-]{1,60}$/;
const KEY = /^[A-Za-z0-9_-]{20,64}$/;
const DAYS = 60;
const TYPES: Record<string, string> = {
  pdf: "application/pdf",
  webp: "image/webp",
  docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
};

const PRIVATE = {
  "Cache-Control": "private, no-store",
  "X-Robots-Tag": "noindex, nofollow",
  "Referrer-Policy": "no-referrer",
  "X-Content-Type-Options": "nosniff",
};
const json = (body: unknown, status = 200, extra: Record<string, string> = {}) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json; charset=utf-8", ...PRIVATE, ...extra },
  });

const sha256 = async (value: string) =>
  [...new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(value)))]
    .map((byte) => byte.toString(16).padStart(2, "0"))
    .join("");

const cookieName = (slug: string) => `projekt_${slug}`;
const readCookie = (request: Request, name: string) =>
  (request.headers.get("Cookie") ?? "")
    .split(/;\s*/)
    .find((part) => part.startsWith(`${name}=`))
    ?.slice(name.length + 1);

/** True when the key's hash is listed for the project and has not expired. */
async function allowed(env: Required<Env>, slug: string, key: string | undefined): Promise<boolean> {
  if (!key || !KEY.test(key)) return false;
  const access = await env.PROJEKTY.get(`${slug}/pristup.json`);
  if (!access) return false;
  const hash = await sha256(key);
  const today = new Date().toISOString().slice(0, 10);
  return (await access.json<Access>()).kluce.some((item) => item.hash === hash && (!item.do || item.do >= today));
}

const contents = async (env: Required<Env>, slug: string) =>
  (await env.PROJEKTY.get(`${slug}/obsah.json`))?.json<Contents>() ?? null;

export async function onRequestPost({ request, env }: Context): Promise<Response> {
  if (!env.PROJEKTY) return json({ chyba: "nepripravene" }, 503);
  const origin = request.headers.get("Origin");
  if (origin && origin !== new URL(request.url).origin) return json({ chyba: "pristup" }, 403);
  let body: { projekt?: unknown; kluc?: unknown };
  try {
    body = (await request.json()) as typeof body;
  } catch {
    return json({ chyba: "poziadavka" }, 400);
  }
  const slug = String(body?.projekt ?? "");
  const key = String(body?.kluc ?? "").trim();
  const store = env as Required<Env>;
  if (!SLUG.test(slug) || !(await allowed(store, slug, key))) return json({ chyba: "kluc" }, 401);
  const list = await contents(store, slug);
  if (!list) return json({ chyba: "nepripravene" }, 503);
  return json(list, 200, {
    "Set-Cookie": `${cookieName(slug)}=${key}; Path=/api/projekt; Max-Age=${DAYS * 86400}; HttpOnly; Secure; SameSite=Strict`,
  });
}

export async function onRequestGet({ request, env }: Context): Promise<Response> {
  if (!env.PROJEKTY) return json({ chyba: "nepripravene" }, 503);
  const store = env as Required<Env>;
  const query = new URL(request.url).searchParams;
  const slug = query.get("projekt") ?? "";
  if (!SLUG.test(slug) || !(await allowed(store, slug, readCookie(request, cookieName(slug))))) return json({ chyba: "kluc" }, 401);
  const list = await contents(store, slug);
  if (!list) return json({ chyba: "nepripravene" }, 503);

  const name = query.get("subor");
  if (name === null) return json(list);
  // Only files named in obsah.json can be asked for – never pristup.json or another project.
  if (!list.casti.some((part) => part.subory.some((file) => file.subor === name || file.nahlad === name))) return json({ chyba: "subor" }, 404);
  const object = await store.PROJEKTY.get(`${slug}/subory/${name}`);
  if (!object) return json({ chyba: "subor" }, 404);
  const base = name.split("/").pop() ?? name;
  const type = TYPES[base.split(".").pop()?.toLowerCase() ?? ""] ?? "application/octet-stream";
  const how = query.has("stiahnut") ? "attachment" : "inline";
  return new Response(object.body, {
    headers: {
      ...PRIVATE,
      // Previews may stay in this browser; documents are always fetched fresh.
      "Cache-Control": type === "image/webp" ? "private, max-age=3600" : PRIVATE["Cache-Control"],
      "Content-Type": type,
      "Content-Length": String(object.size),
      "Content-Disposition": `${how}; filename*=UTF-8''${encodeURIComponent(base)}`,
    },
  });
}
