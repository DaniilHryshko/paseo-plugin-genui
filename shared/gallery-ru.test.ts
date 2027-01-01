import { readdir } from "node:fs/promises";
import { describe, expect, it } from "vitest";
import { listGallery, loadGalleryFile, readGallerySpec } from "../server/data-source";
import { collectLoads, compile, dataKey, evaluate, initialState } from "./core";
import { COMPONENTS, type ComponentName } from "./core/catalog";
import { GALLERY_RU } from "./gallery-ru";
import { searchComponents } from "./logic/gallery-search";

describe("Russian gallery", () => {
  it("has an English example for every Russian one, and each draws without errors", async () => {
    const english = new Set(await listGallery());
    const files = await readdir("gallery/ru");
    expect(files.length).toBeGreaterThan(100);
    for (const file of files) {
      expect(english.has(file), `${file} has an English example`).toBe(true);
      const source = await readGallerySpec(file, "ru");
      expect(source, `${file} is in Russian`).toMatch(/[а-яё]/i);
      const compiled = compile(source);
      expect(compiled.diagnostics, `${file} compile`).toEqual([]);
      const data = new Map(
        await Promise.all(
          collectLoads(compiled.program!).map(async (req) => [dataKey(req), await loadGalleryFile(req.path, req)] as const),
        ),
      );
      const evaluated = evaluate(compiled.program!, initialState(compiled.program!, data), data);
      expect(evaluated.diagnostics, `${file} evaluate`).toEqual([]);
      expect(evaluated.roots.length, `${file} roots`).toBeGreaterThan(0);
    }
  });

  it("translates every example with text of its own", async () => {
    const translated = new Set(await readdir("gallery/ru"));
    for (const file of await listGallery()) {
      if (translated.has(file)) continue;
      expect(/^\s*(?:\w+ = .*\n)?Card\(/.test(await readGallerySpec(file)), `${file} needs a Russian version`).toBe(false);
    }
  });

  it("shows the English example when there is no Russian one", async () => {
    expect(await readGallerySpec("Changes", "ru")).toBe(await readGallerySpec("Changes"));
    expect(await readGallerySpec("Card", "ru")).not.toBe(await readGallerySpec("Card"));
  });

  it("explains every component and finds it by the explanation", () => {
    expect(Object.keys(GALLERY_RU).sort()).toEqual(Object.keys(COMPONENTS).sort());
    const describeRu = (name: ComponentName) => `${GALLERY_RU[name].title} ${GALLERY_RU[name].what}`;
    expect(searchComponents("воронка", new Map(), describeRu).map((m) => m.name)).toContain("Chart");
    expect(searchComponents("воронка")).toEqual([]);
  });
});
