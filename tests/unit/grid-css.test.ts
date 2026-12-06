import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import path from "node:path";

// plans/2026-12-06_portfolio-projects-grid.md: the projects grid's CSS contract.
// The section is a normal one: nothing in it is pinned or scroll-driven (no
// rule in scroll.css names it, no sticky). One column on phones, 2x2 from
// 768 px. Every fan stays open (rotate on --k) and hover spreads it, and no
// card or card ancestor sets opacity, filter, mask, clip-path or
// mix-blend-mode, so each card's backdrop-filter frosts the rain.

const SCROLL_CSS = readFileSync(path.resolve(process.cwd(), "src/app/scroll.css"), "utf8");
const GLOBALS_CSS = readFileSync(path.resolve(process.cwd(), "src/app/globals.css"), "utf8");

type Block = { prelude: string; body: string; children: Block[] };
type Decl = { prop: string; value: string };

/** Minimal nested CSS parser (as in scroll-css.test.ts): strips comments, matches braces recursively. */
function parse(css: string): Block[] {
  const src = css.replace(/\/\*[\s\S]*?\*\//g, "");
  const blocks: Block[] = [];
  let i = 0;
  let start = 0;
  while (i < src.length) {
    const ch = src[i];
    if (ch === "{") {
      const prelude = src.slice(start, i).trim().split(";").pop()!.trim();
      let depth = 1;
      let j = i + 1;
      while (j < src.length && depth > 0) {
        if (src[j] === "{") depth++;
        else if (src[j] === "}") depth--;
        j++;
      }
      const body = src.slice(i + 1, j - 1);
      blocks.push({ prelude, body, children: parse(body) });
      i = j;
      start = j;
    } else {
      i++;
    }
  }
  return blocks;
}

function walk(blocks: Block[], fn: (b: Block, parents: Block[]) => void, parents: Block[] = []) {
  for (const b of blocks) {
    fn(b, parents);
    walk(b.children, fn, [...parents, b]);
  }
}

/** Declarations directly in a block (nested blocks removed). */
function declarations(body: string): Decl[] {
  let flat = "";
  let depth = 0;
  for (const ch of body) {
    if (ch === "{") depth++;
    if (depth === 0) flat += ch;
    if (ch === "}") depth--;
  }
  return flat
    .split(";")
    .map((d) => d.trim())
    .filter((d) => d.includes(":"))
    .map((d) => {
      const k = d.indexOf(":");
      return { prop: d.slice(0, k).trim().toLowerCase(), value: d.slice(k + 1).trim() };
    })
    .filter((d) => /^-?[a-z-]+$/.test(d.prop));
}

/** Splits a selector list on top-level commas (not inside :is(), :not(), attribute values). */
function splitList(prelude: string): string[] {
  const out: string[] = [];
  let depth = 0;
  let cur = "";
  for (const ch of prelude) {
    if (ch === "(" || ch === "[") depth++;
    if (ch === ")" || ch === "]") depth--;
    if (ch === "," && depth === 0) {
      out.push(cur.trim());
      cur = "";
    } else cur += ch;
  }
  if (cur.trim()) out.push(cur.trim());
  return out;
}

/** The last compound selector of a complex selector (after the last top-level combinator). */
function lastCompound(selector: string): string {
  let depth = 0;
  let last = 0;
  const s = selector.trim();
  for (let i = 0; i < s.length; i++) {
    const ch = s[i];
    if (ch === "(" || ch === "[") depth++;
    if (ch === ")" || ch === "]") depth--;
    if (depth === 0 && /[\s>+~]/.test(ch)) last = i + 1;
  }
  return s.slice(last).trim();
}

const isRule = (b: Block) =>
  b.prelude !== "" && !b.prelude.startsWith("@") && !/^(from|to|\d+%)/.test(b.prelude);
const isKeyframes = (b: Block) => /^@(?:-webkit-)?keyframes\s/.test(b.prelude);

const scrollTree = parse(SCROLL_CSS);
const globalsTree = parse(GLOBALS_CSS);

/** Every style rule (not inside @keyframes) with its parents. */
function rules(tree: Block[]): { block: Block; parents: Block[] }[] {
  const out: { block: Block; parents: Block[] }[] = [];
  walk(tree, (b, parents) => {
    if (!isRule(b) || parents.some(isKeyframes)) return;
    out.push({ block: b, parents });
  });
  return out;
}

/** Tokens that name a grid card or one of its ancestors. */
const CARD_OR_ANCESTOR = [
  /\[data-project-grid\]/,
  /\[data-project-card\]/,
  /\.pj-grid(?![\w-])/,
  /\.pj-card(?![\w-])/,
  /\.sect--projects(?![\w-])/,
];

/** Anything that names the projects section, its grid, cards or fans. */
const GRID_HOOK =
  /\[data-project-(?:grid|card)\]|\.pj-[\w-]+|\.fan-[\w-]+|\[data-fan(?:-card)?\]|\.sect--projects|#projects/;

const FAN = /\.fan-card(?![\w-])|\[data-fan-card\]|\.pj-fan(?![\w-])|\[data-fan\]/;

/** Rules whose selector's last compound matches `re`, with their parents. */
function rulesOn(tree: Block[], re: RegExp) {
  return rules(tree).filter(({ block }) =>
    splitList(block.prelude).some((s) => re.test(lastCompound(s))),
  );
}

describe("projects grid CSS", () => {
  it("G1: nothing in the section is scroll-driven: scroll.css never names it, and no deck or fan keyframes remain", () => {
    const named = rules(scrollTree)
      .map(({ block }) => block.prelude)
      .filter((prelude) => GRID_HOOK.test(prelude) || /deck/.test(prelude));
    expect(named).toEqual([]);
    const kf: string[] = [];
    walk(scrollTree, (b) => {
      const m = b.prelude.match(/^@(?:-webkit-)?keyframes\s+([\w-]+)/);
      if (m && /^(deck|fan)-/.test(m[1])) kf.push(m[1]);
    });
    expect(kf).toEqual([]);
    expect(GLOBALS_CSS).not.toMatch(/deck/);
  });

  it("G2: no card, grid or section rule pins anything (no sticky, no fixed)", () => {
    const bad: string[] = [];
    for (const { block } of rules(globalsTree)) {
      if (!splitList(block.prelude).some((s) => GRID_HOOK.test(s))) continue;
      for (const d of declarations(block.body)) {
        if (d.prop === "position" && /sticky|fixed/.test(d.value)) bad.push(block.prelude);
      }
    }
    expect(bad).toEqual([]);
  });

  it("G3: one column by default, two columns from 768 px", () => {
    const grid = rulesOn(globalsTree, /^\.pj-grid$/);
    const sets = (block: Block, re: RegExp) =>
      declarations(block.body).some((d) => d.prop === "grid-template-columns" && re.test(d.value));
    expect(
      grid.some(({ block, parents }) => parents.length === 0 && sets(block, /^minmax\(0, 1fr\)$/)),
      ".pj-grid { grid-template-columns: minmax(0, 1fr) }",
    ).toBe(true);
    expect(
      grid.some(
        ({ block, parents }) =>
          parents.some((p) => /@media[^{]*min-width:\s*768px/.test(p.prelude)) &&
          sets(block, /^repeat\(2,/),
      ),
      "@media (min-width: 768px) .pj-grid { grid-template-columns: repeat(2, ...) }",
    ).toBe(true);
  });

  it("G4: every fan is open at rest (rotate on --k) outside any motion gate, and hover spreads it", () => {
    const open = rulesOn(globalsTree, /^\.fan-card$/).filter(
      ({ block, parents }) =>
        parents.length === 0 &&
        declarations(block.body).some(
          (d) =>
            d.prop === "rotate" && /var\(--k\)/.test(d.value) && /var\(--fan-a\)/.test(d.value),
        ),
    );
    expect(open.length, ".fan-card { rotate: calc(var(--k) * var(--fan-a)) }").toBeGreaterThan(0);
    const hover = rules(globalsTree).filter(
      ({ block }) =>
        splitList(block.prelude).some((s) => /\.pj-card:hover\s+\.fan-card$/.test(s.trim())) &&
        declarations(block.body).some((d) => d.prop === "--fan-hover" && d.value !== "0deg"),
    );
    expect(hover.length, ".pj-card:hover .fan-card { --fan-hover }").toBeGreaterThan(0);
  });

  it("G5: no rule on a card or card ancestor sets opacity, filter, mask, clip-path, mix-blend-mode or such will-change", () => {
    const bad: string[] = [];
    for (const [file, tree] of [
      ["globals.css", globalsTree],
      ["scroll.css", scrollTree],
    ] as const) {
      for (const { block } of rules(tree)) {
        const targets = splitList(block.prelude).filter((sel) => {
          const last = lastCompound(sel);
          // A pseudo-element is its own box, not the card or an ancestor of it.
          if (last.includes("::")) return false;
          return CARD_OR_ANCESTOR.some((re) => re.test(last));
        });
        if (targets.length === 0) continue;
        for (const d of declarations(block.body)) {
          const value = d.value.replace(/\s*!important$/, "").trim();
          const hit =
            (d.prop === "opacity" && value !== "1") ||
            d.prop === "filter" ||
            d.prop === "-webkit-filter" ||
            d.prop === "mask" ||
            d.prop === "mask-image" ||
            d.prop === "-webkit-mask" ||
            d.prop === "-webkit-mask-image" ||
            d.prop === "clip-path" ||
            d.prop === "mix-blend-mode" ||
            (d.prop === "will-change" && /opacity|filter/.test(value));
          if (hit) bad.push(`${file} ${targets.join(", ")} { ${d.prop}: ${d.value} }`);
        }
      }
    }
    expect(bad).toEqual([]);
  });

  it("G6: .pj-card frosts with backdrop-filter: blur(12px)", () => {
    const found = rulesOn(globalsTree, /^\.pj-card$/).some(({ block }) =>
      declarations(block.body).some(
        (d) => d.prop === "backdrop-filter" && /blur\(12px\)/.test(d.value),
      ),
    );
    expect(found).toBe(true);
  });

  it("G7: red and blue tint the shots with hue-rotate, applied to the fan image as a filter", () => {
    const tint = { red: false, blue: false };
    let applied = false;
    for (const { block } of rules(globalsTree)) {
      const decls = declarations(block.body);
      for (const sel of splitList(block.prelude)) {
        const setsTint = decls.some(
          (d) => d.prop === "--shot-tint" && d.value.includes("hue-rotate("),
        );
        if (setsTint && sel.includes(".sect--projects")) {
          if (/html\[data-pill=["']?red["']?\]/.test(sel)) tint.red = true;
          if (/html\[data-pill=["']?blue["']?\]/.test(sel)) tint.blue = true;
        }
        const onImg =
          /^img(?![\w-])/.test(lastCompound(sel)) && /\.fan-card|\[data-fan-card\]/.test(sel);
        if (
          onImg &&
          decls.some((d) => d.prop === "filter" && d.value.startsWith("var(--shot-tint"))
        ) {
          applied = true;
        }
      }
    }
    expect(tint, "--shot-tint: hue-rotate(...) per mode").toEqual({ red: true, blue: true });
    expect(applied, "filter: var(--shot-tint ...) on the fan img").toBe(true);
  });

  it("G8: no fan image is cropped with object-fit: cover", () => {
    const bad: string[] = [];
    for (const { block } of rules(globalsTree)) {
      const fanSel = splitList(block.prelude).filter((s) => FAN.test(s));
      if (fanSel.length === 0) continue;
      for (const d of declarations(block.body)) {
        if (d.prop !== "object-fit") continue;
        if (!/^contain(\s*!important)?$/.test(d.value))
          bad.push(`globals.css ${fanSel.join(", ")} { object-fit: ${d.value} }`);
      }
    }
    expect(bad).toEqual([]);
  });
});
