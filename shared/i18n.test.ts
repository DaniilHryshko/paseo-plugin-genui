import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import ts from "typescript";
import { afterEach, describe, expect, it } from "vitest";
import { chooseLocale, formatDate, russianForm, setLocale, tr, trn } from "./i18n";
import { RU } from "./ru";

afterEach(() => setLocale("en"));

function sources(folder: string): string[] {
  return readdirSync(folder, { withFileTypes: true }).flatMap((entry) => {
    const path = join(folder, entry.name);
    if (entry.isDirectory()) return sources(path);
    return /\.tsx?$/.test(entry.name) && !/\.test\./.test(entry.name) ? [path] : [];
  });
}

/** Keys written out in `tr`/`trn` calls, including both sides of a condition. */
function usedKeys(): { text: string[]; plural: string[] } {
  const text: string[] = [];
  const plural: string[] = [];
  const literals = (node: ts.Node): string[] =>
    ts.isStringLiteral(node)
      ? [node.text]
      : ts.isConditionalExpression(node)
        ? [...literals(node.whenTrue), ...literals(node.whenFalse)]
        : [];
  for (const file of ["index.client.tsx", ...sources("client"), ...sources("shared")]) {
    const visit = (node: ts.Node): void => {
      if (ts.isCallExpression(node) && ts.isIdentifier(node.expression)) {
        if (node.expression.text === "tr") text.push(...literals(node.arguments[0]!));
        if (node.expression.text === "trn") plural.push(`${literals(node.arguments[1]!)[0]}|${literals(node.arguments[2]!)[0]}`);
      }
      ts.forEachChild(node, visit);
    };
    visit(ts.createSourceFile(file, readFileSync(file, "utf8"), ts.ScriptTarget.Latest, true));
  }
  return { text, plural };
}

const placeholders = (value: string) => [...new Set(value.match(/\{\w+\}/g) ?? [])].sort();

describe("Russian", () => {
  it("has an entry for every text the interface uses", () => {
    const used = usedKeys();
    expect(used.text.length).toBeGreaterThan(150);
    expect([...used.text, ...used.plural].filter((key) => !Object.hasOwn(RU, key))).toEqual([]);
    expect(used.plural.filter((key) => typeof RU[key] === "string")).toEqual([]);
  });

  it("keeps the values each text puts in", () => {
    for (const [key, entry] of Object.entries(RU)) {
      const [english] = typeof entry === "string" ? [key] : key.split("|");
      for (const russian of typeof entry === "string" ? [entry] : entry) {
        expect(placeholders(russian), key).toEqual(placeholders(english!));
      }
    }
  });

  it("picks plural forms", () => {
    expect([1, 2, 5, 11, 12, 21, 22, 25, 111].map(russianForm)).toEqual([0, 1, 2, 2, 2, 0, 1, 2, 2]);
    setLocale("ru");
    expect([1, 3, 11].map((n) => trn(n, "{n} file", "{n} files"))).toEqual(["1 файл", "3 файла", "11 файлов"]);
    expect(tr("Copied")).toBe("Скопировано");
    expect(tr("no such text")).toBe("no such text");
    expect(tr("constructor")).toBe("constructor");
    expect(formatDate(new Date(Date.UTC(2026, 9, 10)), { month: "short", day: "numeric", timeZone: "UTC" })).toBe("10 окт.");
  });

  it("is only for a Russian app", () => {
    expect(["ru", "ru-RU", "en", "rum", null, undefined].map(chooseLocale)).toEqual(["ru", "ru", "en", "en", "en", "en"]);
    expect(trn(1, "{n} file", "{n} files")).toBe("1 file");
    expect(trn(2, "{n} file", "{n} files")).toBe("2 files");
  });
});
