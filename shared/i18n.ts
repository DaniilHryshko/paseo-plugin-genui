import { RU } from "./ru";

/**
 * The plugin's own translations. The English text is the key: `tr("Copied")` is that text in
 * English and its entry in `ru.ts` in Russian, and a text with no entry shows in English.
 * `{name}` marks a value to put in; `trn` picks the plural form for a count.
 *
 * Only the client bundle sets a locale, to the language the Paseo app shows. The server's copy
 * stays English, so the Markdown fallback, diagnostics and anything an agent reads do too. Texts
 * sent to an agent from the client must not go through here.
 */
export type Locale = "en" | "ru";

let current: Locale = "en";

export function setLocale(locale: Locale): void {
  current = locale;
}

export function getLocale(): Locale {
  return current;
}

/** The plugin's locale for the one the app reports. Anything but Russian is English. */
export function chooseLocale(reported: string | null | undefined): Locale {
  return /^ru(\b|-|_)/i.test(reported ?? "") ? "ru" : "en";
}

type Params = Readonly<Record<string, string | number>>;

function fill(template: string, params?: Params): string {
  return params ? template.replace(/\{(\w+)\}/g, (match, name: string) => (Object.hasOwn(params, name) ? String(params[name]) : match)) : template;
}

function entryOf(key: string): string | readonly string[] | undefined {
  return current === "ru" && Object.hasOwn(RU, key) ? RU[key] : undefined;
}

export function tr(text: string, params?: Params): string {
  const entry = entryOf(text);
  return fill(typeof entry === "string" ? entry : text, params);
}

/** Russian plural category of `count`: 0 = one (1, 21, …), 1 = few (2–4, 22–24, …), 2 = many. */
export function russianForm(count: number): 0 | 1 | 2 {
  const whole = Math.abs(Math.trunc(count));
  const last = whole % 10;
  const tens = whole % 100;
  if (last === 1 && tens !== 11) return 0;
  return last >= 2 && last <= 4 && (tens < 12 || tens > 14) ? 1 : 2;
}

/** `count` of something: `trn(3, "{n} file", "{n} files")`. Its Russian forms are the entry for `"{n} file|{n} files"`. */
export function trn(count: number, one: string, other: string, params: Params = {}): string {
  const all = { ...params, n: count };
  const entry = entryOf(`${one}|${other}`);
  if (entry !== undefined && typeof entry !== "string") return fill(entry[russianForm(count)] ?? other, all);
  return fill(count === 1 ? one : other, all);
}

const dateFormats = new Map<string, Intl.DateTimeFormat>();

/** A date in the plugin's language. */
export function formatDate(date: Date, options: Intl.DateTimeFormatOptions): string {
  const key = `${current}|${JSON.stringify(options)}`;
  let format = dateFormats.get(key);
  if (format === undefined) dateFormats.set(key, (format = new Intl.DateTimeFormat(current === "ru" ? "ru-RU" : "en-US", options)));
  return format.format(date);
}
