// @vitest-environment jsdom
import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { createElement } from "react";
import { cleanup, render } from "@testing-library/react";
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";

// plans/2026-12-06_portfolio-projects-grid.md: the projects section is one
// normal section with the top 4 products at once, the same in every mode. Each
// card shows its fan of 3 usage shots, the name (a link to /projects/<slug>),
// the pitch, 3 pills and one number per mode.

vi.mock("next/image", () => ({
  default: (props: Record<string, unknown>) => {
    const { src, alt, width, height, className, loading, sizes } = props as {
      src: string | { src: string };
      alt: string;
      width?: number;
      height?: number;
      className?: string;
      loading?: string;
      sizes?: string;
    };
    return createElement("img", {
      src: typeof src === "string" ? src : src.src,
      alt,
      width,
      height,
      className,
      loading,
      sizes,
    });
  },
}));

vi.mock("next/link", () => ({
  default: ({ href, children, ...rest }: { href: string; children: unknown }) =>
    createElement("a", { href, ...rest }, children as never),
}));

class NoopIntersectionObserver {
  readonly root = null;
  readonly rootMargin = "";
  readonly thresholds: number[] = [];
  observe() {}
  unobserve() {}
  disconnect() {}
  takeRecords() {
    return [];
  }
}

beforeEach(() => {
  const mm = (query: string) => ({
    matches: false,
    media: query,
    onchange: null,
    addListener: () => {},
    removeListener: () => {},
    addEventListener: () => {},
    removeEventListener: () => {},
    dispatchEvent: () => false,
  });
  vi.stubGlobal("IntersectionObserver", NoopIntersectionObserver);
  vi.stubGlobal("matchMedia", mm);
  window.matchMedia = mm as unknown as typeof window.matchMedia;
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

const TOP = ["nopload", "foreverqr", "quietpdf", "framelab"];
const ROOT = process.cwd();

async function mountProjects(): Promise<HTMLElement> {
  const Projects = (await import("@/components/Projects")).default;
  return render(createElement(Projects)).container;
}

/** The value of a custom property in an inline style attribute, e.g. `--k: 1`. */
function customProp(el: Element, name: string): number | null {
  const style = el.getAttribute("style") ?? "";
  const m = style.match(new RegExp(`(?:^|;)\\s*${name}\\s*:\\s*(-?[\\d.]+)`));
  return m ? Number(m[1]) : null;
}

function gridCards(root: HTMLElement): HTMLElement[] {
  return [...root.querySelectorAll<HTMLElement>("[data-project-grid] article[data-project-card]")];
}

async function project(slug: string) {
  const { getProjectBySlug } = await import("@/lib/projects");
  const p = getProjectBySlug(slug);
  if (!p) throw new Error(slug);
  return p;
}

describe("projects grid", () => {
  it("P1: one grid, shown in every mode, with the top 4 products in showcase order", async () => {
    const root = await mountProjects();
    const grids = root.querySelectorAll("[data-project-grid]");
    expect(grids).toHaveLength(1);
    const grid = grids[0] as HTMLElement;
    const section = grid.closest("section#projects");
    expect(section, "grid inside #projects").not.toBeNull();
    for (let el: Element | null = grid; el && el !== section; el = el.parentElement) {
      expect(el.hasAttribute("data-show"), `<${el.tagName.toLowerCase()}> has no data-show`).toBe(
        false,
      );
    }
    expect(section!.hasAttribute("data-show"), "section has no data-show").toBe(false);
    const cards = gridCards(root);
    expect(cards.map((c) => c.getAttribute("data-project-card"))).toEqual(TOP);
    expect(cards.map((c) => c.getAttribute("aria-labelledby"))).toEqual(TOP.map((s) => `pj-${s}`));
  });

  it("P2: the deck, its counter and the detail dialogs are gone", async () => {
    const root = await mountProjects();
    expect(root.querySelectorAll("[data-deck], [data-deck-pin], [data-deck-card]")).toHaveLength(0);
    expect(root.querySelectorAll("dialog")).toHaveLength(0);
    expect(root.textContent).not.toMatch(/\b0\d \/ 0\d\b/);
    const gone = ["DeckController", "ProductDeck", "ProductOverview", "ProjectDetail"].map(
      (c) => `src/components/projects/${c}.tsx`,
    );
    expect(gone.filter((f) => existsSync(path.join(ROOT, f)))).toEqual([]);
  });

  it("P3: each card shows the name as a link to its page, the pitch, 3 pills and one number per mode", async () => {
    const root = await mountProjects();
    const cards = gridCards(root);
    for (const [i, slug] of TOP.entries()) {
      const p = await project(slug);
      const card = cards[i];
      const link = card.querySelector(`h3#pj-${slug} a.pj-link`);
      expect(link, `${slug} name link`).not.toBeNull();
      expect(link!.getAttribute("href")).toBe(`/projects/${slug}`);
      expect(link!.textContent?.trim()).toBe(p.title);
      expect(card.querySelector(".pj-pitch")?.textContent, `${slug} pitch`).toBe(p.useCase);
      expect(card.querySelectorAll(".pj-tags li"), `${slug} pills`).toHaveLength(3);
      expect(
        card.querySelector('[data-show="red"] dl.pj-figure'),
        `${slug} red measured figure`,
      ).not.toBeNull();
      expect(
        card.querySelector('[data-show="blue both"] p.pj-figure'),
        `${slug} blue and green user figure`,
      ).not.toBeNull();
    }
  });

  it("P4: every card has a fan of 3 usage shots (--k -1, 0, 1) with lazy images and captions", async () => {
    const root = await mountProjects();
    const cards = gridCards(root);
    expect(cards).toHaveLength(4);
    for (const [i, slug] of TOP.entries()) {
      const fans = cards[i].querySelectorAll("[data-fan]");
      expect(fans, `${slug} fans`).toHaveLength(1);
      const figs = [...fans[0].querySelectorAll("figure[data-fan-card]")];
      expect(
        figs.map((f) => customProp(f, "--k")),
        `${slug} --k`,
      ).toEqual([-1, 0, 1]);
      figs.forEach((fig, n) => {
        const img = fig.querySelector("img");
        expect(img, `${slug} fan card ${n + 1} image`).not.toBeNull();
        expect(img!.getAttribute("src")).toContain(`/projects/${slug}/use-${n + 1}.webp`);
        expect((img!.getAttribute("alt") ?? "").trim(), `${slug} alt ${n + 1}`).not.toBe("");
        expect(img!.getAttribute("loading"), `${slug} loading ${n + 1}`).toBe("lazy");
        expect(fig.querySelector("figcaption")?.textContent?.trim()).not.toBe("");
      });
    }
  });

  it("P5: the 5th product keeps its page and its sitemap entry", async () => {
    const { getAllProjects, getTopProjects } = await import("@/lib/projects");
    const rest = getAllProjects().filter((p) => !getTopProjects().includes(p));
    expect(rest.map((p) => p.slug)).toEqual(["syncplay"]);
    const { projects } = await import("@/data/projects");
    expect(
      projects.map((p) => p.slug),
      "every project keeps its page",
    ).toContain("syncplay");
    const sitemap = (await import("@/app/sitemap")).default();
    expect(sitemap.map((e) => e.url)).toContainEqual(
      expect.stringMatching(/\/projects\/syncplay$/),
    );
  });

  it("P6: no demo video in the section", async () => {
    const root = await mountProjects();
    expect(root.querySelectorAll("video")).toHaveLength(0);
  });

  it("P7: package.json dependencies are unchanged", () => {
    const pkg = JSON.parse(readFileSync(path.join(ROOT, "package.json"), "utf8")) as {
      dependencies: Record<string, string>;
    };
    expect(Object.keys(pkg.dependencies).sort()).toEqual([
      "@mdx-js/loader",
      "@mdx-js/react",
      "@next/mdx",
      "@types/mdx",
      "motion",
      "next",
      "react",
      "react-dom",
      "three",
      "zod",
    ]);
  });
});
