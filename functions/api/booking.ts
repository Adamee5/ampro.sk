/**
 * Meeting booking: Thursdays, three 30-minute slots, stored in Cloudflare D1.
 *
 * GET  /api/booking                → { days: [{ day, slots: [{ time, taken, name? }] }] }
 * POST /api/booking                { day, time, name, need, email, phone?, showName?, website?, elapsed }
 * GET  /api/booking?cancel=<token> → confirmation page for the owner (the GET never deletes:
 *                                    mail scanners open links)
 * POST /api/booking                { cancel: <token> } → frees the slot
 *
 * Privacy: visitors only learn that a slot is taken; the first name appears
 * only if the person ticked that box. Need, e-mail and phone go to the owner
 * by e-mail and are never returned by the API. Rows are deleted 30 days after
 * the meeting.
 *
 * Environment: D1 binding DB (wrangler.toml), RESEND_API_KEY and the optional
 * INQUIRY_FROM / INQUIRY_TO as for the contact form.
 *
 * Without DB the page runs in "request" mode: nothing is stored or shown to
 * others, the chosen time goes to the owner by e-mail and the owner confirms
 * it by hand (GET then returns mode "request" with every slot open).
 */
import contact from "../../src/data/content/contact.json";
import settings from "../../src/data/content/settings.json";
import { escapeHtml, recipients, sendEmail } from "./inquiry";

interface Statement {
  bind(...values: unknown[]): Statement;
  all<T>(): Promise<{ results: T[] }>;
  first<T>(): Promise<T | null>;
  run(): Promise<unknown>;
}
interface Env {
  DB?: { prepare(sql: string): Statement };
  RESEND_API_KEY?: string;
  INQUIRY_FROM?: string;
  INQUIRY_TO?: string;
}
interface Context {
  request: Request;
  env: Env;
}

export const TIMES = ["09:00", "10:00", "11:00"];
const WEEKS = 6;
const KEEP_DAYS = 30;
const EMAIL = /^[^\s@<>,;"]+@[^\s@<>,;"]+\.[^\s@<>,;"]+$/;

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" },
  });

const page = (title: string, body: string) =>
  new Response(
    `<!doctype html><html lang="sk"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta name="robots" content="noindex"><title>${title}</title><body style="font-family:system-ui,sans-serif;max-width:30rem;margin:3rem auto;padding:0 1rem;line-height:1.6"><h1 style="font-size:1.4rem">${title}</h1>${body}</body></html>`,
    { headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store" } },
  );

/** Today as YYYY-MM-DD in Slovakia. */
export const today = (now = new Date()) => new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Bratislava" }).format(now);

const addDays = (day: string, count: number) => {
  const date = new Date(`${day}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() + count);
  return date.toISOString().slice(0, 10);
};

/** Fixed Slovak holidays and the eves around them (MM-DD); extra days off come from the CMS. */
const HOLIDAYS = ["01-01", "01-06", "05-01", "05-08", "07-05", "08-29", "09-01", "09-15", "11-01", "11-17", "12-24", "12-25", "12-26", "12-31"];
const isOff = (day: string) => HOLIDAYS.includes(day.slice(5)) || (contact.meeting.blocked as string[]).some((date) => date.startsWith(day));

/** The next free-to-meet Thursdays after today (a booking needs at least a day's notice). */
export function thursdays(from = today()): string[] {
  const weekday = new Date(`${from}T00:00:00Z`).getUTCDay();
  const first = addDays(from, ((4 - weekday + 7) % 7) || 7);
  return Array.from({ length: WEEKS * 3 }, (_, index) => addDays(first, index * 7))
    .filter((day) => !isOff(day))
    .slice(0, WEEKS);
}

const readable = (day: string, time: string) => {
  const [year, month, date] = day.split("-").map(Number);
  return `štvrtok ${date}. ${month}. ${year} o ${time}`;
};

async function ready(db: NonNullable<Env["DB"]>) {
  await db
    .prepare(
      "CREATE TABLE IF NOT EXISTS bookings (day TEXT NOT NULL, time TEXT NOT NULL, name TEXT NOT NULL, email TEXT NOT NULL, phone TEXT NOT NULL DEFAULT '', need TEXT NOT NULL, show_name INTEGER NOT NULL DEFAULT 0, token TEXT NOT NULL, created TEXT NOT NULL, PRIMARY KEY (day, time))",
    )
    .run();
}

async function listing(db: NonNullable<Env["DB"]>) {
  await db.prepare("DELETE FROM bookings WHERE day < ?").bind(addDays(today(), -KEEP_DAYS)).run();
  const days = thursdays();
  const { results } = await db
    .prepare("SELECT day, time, name, show_name FROM bookings WHERE day >= ?")
    .bind(days[0])
    .all<{ day: string; time: string; name: string; show_name: number }>();
  return {
    days: days.map((day) => ({
      day,
      slots: TIMES.map((time) => {
        const row = results.find((item) => item.day === day && item.time === time);
        return { time, taken: Boolean(row), ...(row?.show_name ? { name: row.name } : {}) };
      }),
    })),
  };
}

const openDays = () => ({
  mode: "request",
  days: thursdays().map((day) => ({ day, slots: TIMES.map((time) => ({ time, taken: false })) })),
});

export const onRequestGet = async ({ request, env }: Context): Promise<Response> => {
  if (!env.DB) return json(openDays());
  await ready(env.DB);
  const token = new URL(request.url).searchParams.get("cancel");
  if (token === null) return json(await listing(env.DB));

  const row = await env.DB.prepare("SELECT day, time, name FROM bookings WHERE token = ?").bind(token).first<{ day: string; time: string; name: string }>();
  if (!row) return page("Rezervácia neexistuje", "<p>Termín už bol uvoľnený alebo je odkaz neplatný.</p>");
  return page(
    "Zrušiť rezerváciu?",
    `<p>${escapeHtml(row.name)} – ${readable(row.day, row.time)}</p><form method="post"><input type="hidden" name="cancel" value="${escapeHtml(token)}"><button style="min-height:3rem;padding:0 1.5rem;font:inherit;font-weight:700">Áno, uvoľniť termín</button></form>`,
  );
};

/** Request mode: e-mail the owner, then tell the visitor it still has to be confirmed. */
async function sendRequest(
  env: Env,
  siteUrl: string,
  booking: { day: string; time: string; name: string; need: string; email: string; phone: string },
): Promise<Response> {
  const when = readable(booking.day, booking.time);
  const to = recipients(env);
  const failed = () => json({ error: "Žiadosť sa nepodarilo odoslať. Zavolajte nám, prosím." }, 503);
  if (!env.RESEND_API_KEY || !to.length) return failed();
  const owner = await sendEmail(env, siteUrl, {
    to,
    reply_to: booking.email,
    subject: `Žiadosť o stretnutie – ${when} (${booking.name})`,
    text: [
      `Termín: ${when}`,
      `Meno: ${booking.name}`,
      `E-mail: ${booking.email}`,
      ...(booking.phone ? [`Telefón: ${booking.phone}`] : []),
      "",
      booking.need,
      "",
      "Termín ešte potvrďte – odpoveďou napíšete priamo zákazníkovi. Obsadenosť sa na webe zatiaľ nesleduje.",
    ].join("\n"),
  });
  if (!owner.ok) {
    console.error("Meeting request e-mail error", owner.status, await owner.text());
    return failed();
  }
  const visitor = await sendEmail(env, siteUrl, {
    to: [booking.email],
    reply_to: to,
    subject: `Žiadosť o stretnutie – ${when}`,
    text: ["Dobrý deň,", "", `prijali sme vašu žiadosť o stretnutie: ${when}.`, "Termín vám ešte potvrdíme.", "", settings.name].join("\n"),
  });
  if (!visitor.ok) console.error("Meeting request confirmation error", visitor.status, await visitor.text());
  return json({ ok: true });
}

export const onRequestPost = async ({ request, env }: Context): Promise<Response> => {
  if (env.DB) await ready(env.DB);

  let raw: Record<string, unknown>;
  try {
    raw = (request.headers.get("Content-Type") ?? "").includes("application/json")
      ? await request.json()
      : Object.fromEntries((await request.formData()).entries());
  } catch {
    return json({ error: "Neplatná požiadavka." }, 400);
  }
  const field = (key: string) => String(raw[key] ?? "").trim();

  if (field("cancel") && env.DB) {
    await env.DB.prepare("DELETE FROM bookings WHERE token = ?").bind(field("cancel")).run();
    return page("Termín je voľný", "<p>Rezervácia je zrušená. Dajte, prosím, vedieť aj človeku, ktorý ju mal.</p>");
  }

  // Bots: pretend success, store nothing.
  if (field("website") || !(Number(field("elapsed")) >= 3000)) return json({ ok: true });

  const booking = {
    day: field("day"),
    time: field("time"),
    name: field("name"),
    need: field("need"),
    email: field("email").toLowerCase(),
    phone: field("phone"),
    showName: field("showName") === "on" || field("showName") === "true" ? 1 : 0,
  };
  if (!thursdays().includes(booking.day) || !TIMES.includes(booking.time)) return json({ error: "Vyberte, prosím, voľný termín." }, 400);
  if (booking.name.length < 2 || booking.name.length > 40) return json({ error: "Napíšte krstné meno." }, 400);
  if (booking.need.length < 5 || booking.need.length > 600) return json({ error: "Napíšte pár slov, čo potrebujete riešiť." }, 400);
  if (!EMAIL.test(booking.email) || booking.email.length > 200) return json({ error: "Skontrolujte, prosím, e-mail." }, 400);
  if (booking.phone.length > 40) return json({ error: "Skontrolujte, prosím, telefón." }, 400);

  if (!env.DB) return sendRequest(env, new URL(request.url).origin, booking);

  const already = await env.DB.prepare("SELECT day FROM bookings WHERE email = ? AND day > ?").bind(booking.email, today()).first();
  if (already) return json({ error: "Na tento e-mail už jeden termín rezervovaný je. Ak ho chcete zmeniť, zavolajte nám." }, 409);

  const token = crypto.randomUUID();
  try {
    // The primary key (day, time) makes a double booking impossible.
    await env.DB.prepare("INSERT INTO bookings (day, time, name, email, phone, need, show_name, token, created) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)")
      .bind(booking.day, booking.time, booking.name, booking.email, booking.phone, booking.need, booking.showName, token, new Date().toISOString())
      .run();
  } catch {
    return json({ error: "Tento termín medzitým obsadil niekto iný. Vyberte, prosím, iný." }, 409);
  }

  const siteUrl = new URL(request.url).origin;
  const when = readable(booking.day, booking.time);
  const to = recipients(env);
  let mailed = false;
  if (env.RESEND_API_KEY && to.length) {
    const cancel = `${siteUrl}/api/booking?cancel=${token}`;
    const lines = [`Termín: ${when}`, `Meno: ${booking.name}`, `E-mail: ${booking.email}`, ...(booking.phone ? [`Telefón: ${booking.phone}`] : []), "", booking.need];
    const owner = await sendEmail(env, siteUrl, {
      to,
      reply_to: booking.email,
      subject: `Nové stretnutie – ${when} (${booking.name})`,
      text: [...lines, "", `Zrušiť rezerváciu: ${cancel}`].join("\n"),
    });
    mailed = owner.ok;
    if (!owner.ok) console.error("Booking e-mail error", owner.status, await owner.text());
    const visitor = await sendEmail(env, siteUrl, {
      to: [booking.email],
      reply_to: to,
      subject: `Stretnutie – ${when}`,
      text: [
        `Dobrý deň,`,
        "",
        `máte rezervované stretnutie: ${when}.`,
        `Miesto: ${settings.company.street}, ${settings.company.postalCode} ${settings.company.city}.`,
        "Ak termín nemôžete dodržať, odpovedzte na tento e-mail.",
        "",
        settings.name,
      ].join("\n"),
    });
    if (!visitor.ok) console.error("Booking confirmation error", visitor.status, await visitor.text());
  }
  // Without the owner's e-mail the meeting would be unknown: free the slot again.
  if (!mailed) {
    await env.DB.prepare("DELETE FROM bookings WHERE token = ?").bind(token).run();
    return json({ error: "Rezerváciu sa nepodarilo potvrdiť. Zavolajte nám, prosím." }, 503);
  }
  return json({ ok: true });
};
