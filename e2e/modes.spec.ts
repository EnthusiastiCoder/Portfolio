import { test, expect, type Page } from "@playwright/test";
import { frames, settle } from "./helpers/settle";
import { siteConfig } from "../src/config/site";

// T28-T29: red (engineer) and blue (visitor) are different layouts, not a re-skin.

const SECTIONS = [
  "about",
  "projects",
  ...(siteConfig.showExperience ? ["experience"] : []),
  "skills",
  "contact",
];
const RED_ONLY = '[data-show~="red"]:not([data-show~="blue"])';
const BLUE_ONLY = '[data-show~="blue"]:not([data-show~="red"])';

test.use({ viewport: { width: 1440, height: 900 } });

async function open(page: Page, pill: "red" | "blue" | "both"): Promise<void> {
  await page.goto(`/?pill=${pill}`);
  await expect(page.locator("html")).toHaveAttribute("data-pill", pill);
}

/** Visible text of the visible red-only / blue-only subtrees in a section. */
async function visibleVariants(page: Page, id: string) {
  const section = page.locator(`#${id}`);
  await section.scrollIntoViewIfNeeded();
  return section.evaluate(
    (root, sel) => {
      const visible = (el: Element) => {
        const r = (el as HTMLElement).getBoundingClientRect();
        const cs = getComputedStyle(el);
        return r.width > 0 && r.height > 0 && cs.visibility !== "hidden" && cs.display !== "none";
      };
      const collect = (s: string) =>
        Array.from(root.querySelectorAll(s))
          .filter(visible)
          .map((el) => (el as HTMLElement).innerText.trim());
      return {
        red: collect(sel.red),
        blue: collect(sel.blue),
        text: (root as HTMLElement).innerText,
      };
    },
    { red: RED_ONLY, blue: BLUE_ONLY },
  );
}

test.describe("mode layouts (T28)", () => {
  for (const id of SECTIONS) {
    test(`#${id}: red and blue show different visible subtrees`, async ({ page }) => {
      await open(page, "red");
      const red = await visibleVariants(page, id);
      expect(red.red.length, "red shows a red-only subtree").toBeGreaterThan(0);
      expect(red.blue.length, "red hides blue-only subtrees").toBe(0);

      await open(page, "blue");
      const blue = await visibleVariants(page, id);
      expect(blue.blue.length, "blue shows a blue-only subtree").toBeGreaterThan(0);
      expect(blue.red.length, "blue hides red-only subtrees").toBe(0);

      expect(red.text).not.toBe(blue.text);
    });

    // Green (no pill, stored as "both") keeps every section, each with a visible green variant.
    test(`#${id}: green shows its own variant of the section`, async ({ page }) => {
      await open(page, "both");
      const section = page.locator(`#${id}`);
      await section.scrollIntoViewIfNeeded();
      await expect(section.locator('[data-show~="both"]:visible').first()).toBeVisible();
    });
  }

  test("#projects h3 uses the same sans font in red and blue", async ({ page }) => {
    const firstFamily = async () => {
      const h3 = page.locator("#projects h3:visible").first();
      await h3.scrollIntoViewIfNeeded();
      const family = await h3.evaluate((el) => getComputedStyle(el).fontFamily);
      return family.split(",")[0].replace(/["']/g, "").trim();
    };
    await open(page, "red");
    const red = await firstFamily();
    expect(red).not.toMatch(/mono/i);

    await open(page, "blue");
    const blue = await firstFamily();
    expect(blue).not.toMatch(/mono/i);
    expect(red, "red shares blue's heading font").toBe(blue);
  });
});

test.describe("project media per mode (T29)", () => {
  test("red #projects shows 4 cards, each opening its page with a large architecture diagram", async ({
    page,
  }) => {
    await open(page, "red");
    const cards = page.locator("#projects article[data-project-card]");
    await expect(cards).toHaveCount(4);
    await cards.first().scrollIntoViewIfNeeded();
    await expect(cards.first().locator("dl.pj-figure")).toBeVisible();
    await cards.first().locator(".pj-link").click();
    await page.waitForURL(/\/projects\/[a-z0-9-]+$/);
    const diagram = page.locator("svg[data-diagram]").first();
    await expect(diagram).toBeVisible();
    const width = await diagram.evaluate((el) => el.getBoundingClientRect().width);
    // The page lays the diagram in its content column (about 620 px at 1440).
    expect(width, "diagram is large on a 1440 px view").toBeGreaterThan(560);
  });

  test("blue #projects shows all 12 usage shots loaded at once", async ({ page }) => {
    await open(page, "blue");
    await page.locator("#projects [data-project-grid]").scrollIntoViewIfNeeded();
    await frames(page);
    await settle(page, "#projects figure[data-fan-card]");
    await expect
      .poll(
        () =>
          page.locator("#projects [data-fan-card] img").evaluateAll((imgs) =>
            imgs
              .filter((img) => {
                const el = img as HTMLImageElement;
                const r = el.getBoundingClientRect();
                return r.width > 0 && r.height > 0 && el.complete && el.naturalWidth >= 384;
              })
              .map((img) => img.getAttribute("src") ?? ""),
          ),
        { timeout: 15_000, message: "fan images loaded" },
      )
      .toHaveLength(12);
  });
});
