import { test, expect, type Page } from "@playwright/test";
import { frames, settle } from "./helpers/settle";

// plans/2026-12-06_portfolio-projects-grid.md: Projects is one normal section
// with the top 4 products at once, 2x2 on desktops and one column on phones.
// Every card keeps its open fan of 3 usage shots (hover spreads it a little,
// the scroll never moves it) and opens its /projects/<slug> page.

const CARDS = "#projects article[data-project-card]";

async function open(page: Page, pill: "red" | "blue" | "both" = "blue"): Promise<void> {
  await page.goto(`/?pill=${pill}`);
  await expect(page.locator("html")).toHaveAttribute("data-pill", pill);
}

async function toGrid(page: Page): Promise<void> {
  await page.locator("#projects").evaluate((el) =>
    window.scrollTo({
      top: el.getBoundingClientRect().top + window.scrollY,
      behavior: "instant",
    }),
  );
  await frames(page);
  await settle(page, `${CARDS}, #projects figure[data-fan-card]`);
}

/** Each card's box, rounded to whole pixels. */
function boxes(page: Page) {
  return page.locator(CARDS).evaluateAll((els) =>
    els.map((el) => {
      const r = el.getBoundingClientRect();
      return { x: Math.round(r.left), y: Math.round(r.top), w: Math.round(r.width) };
    }),
  );
}

/** The z-rotation in degrees of every fan shot in card `i` (rotate and transform combined). */
function fanAngles(page: Page, i: number) {
  return page
    .locator(CARDS)
    .nth(i)
    .locator("[data-fan-card]")
    .evaluateAll((els) =>
      els.map((el) => {
        const cs = getComputedStyle(el);
        const rotate = cs.rotate && cs.rotate !== "none" ? parseFloat(cs.rotate) : 0;
        let extra = 0;
        if (cs.transform && cs.transform !== "none") {
          const m = new DOMMatrixReadOnly(cs.transform);
          extra = (Math.atan2(m.m12, m.m11) * 180) / Math.PI;
        }
        return Math.round((rotate + extra) * 10) / 10;
      }),
    );
}

test.describe("projects grid on a 1440x900 laptop", () => {
  test.use({ viewport: { width: 1440, height: 900 } });

  test("4 cards in a 2x2 grid, the whole section about one screen high", async ({ page }) => {
    await open(page);
    await toGrid(page);
    const b = await boxes(page);
    expect(b).toHaveLength(4);
    // Two rows of two: same top in each row, same left in each column.
    expect(b[0].y).toBe(b[1].y);
    expect(b[2].y).toBe(b[3].y);
    expect(b[2].y).toBeGreaterThan(b[0].y);
    expect(b[0].x).toBe(b[2].x);
    expect(b[1].x).toBeGreaterThan(b[0].x + b[0].w - 1);
    const height = await page
      .locator("#projects")
      .evaluate((el) => el.getBoundingClientRect().height);
    expect(height, "section height").toBeLessThanOrEqual(1000);
  });

  test("nothing in the section is sticky, and the cards move 1:1 with the scroll", async ({
    page,
  }) => {
    await open(page);
    const pinned = await page
      .locator("#projects, #projects *")
      .evaluateAll((els) =>
        els
          .filter((el) => ["sticky", "fixed"].includes(getComputedStyle(el).position))
          .map((el) => el.className),
      );
    expect(pinned).toEqual([]);
    await toGrid(page);
    const before = await boxes(page);
    const angles = await fanAngles(page, 0);
    await page.evaluate(() => window.scrollBy({ top: 120, behavior: "instant" }));
    await frames(page);
    const after = await boxes(page);
    expect(after.map((b) => b.y)).toEqual(before.map((b) => b.y - 120));
    expect(await fanAngles(page, 0), "the scroll does not move the fan").toEqual(angles);
  });

  test("every card shows an open fan of 3 shots, and hover spreads it", async ({ page }) => {
    await open(page);
    await toGrid(page);
    await page.mouse.move(1, 1);
    for (let i = 0; i < 4; i++) {
      const a = await fanAngles(page, i);
      expect(a, `card ${i} fan`).toHaveLength(3);
      expect(a[0], `card ${i} left shot tilts left`).toBeLessThan(-3);
      expect(Math.abs(a[1]), `card ${i} middle shot upright`).toBeLessThan(0.5);
      expect(a[2], `card ${i} right shot tilts right`).toBeGreaterThan(3);
    }
    const rest = await fanAngles(page, 0);
    await page.locator(CARDS).first().hover();
    await expect
      .poll(async () => (await fanAngles(page, 0))[2], { message: "hover spreads the fan" })
      .toBeGreaterThan(rest[2] + 1);
  });

  test("each card shows the name, pitch, 3 pills and one number in every mode", async ({
    page,
  }) => {
    for (const pill of ["red", "blue", "both"] as const) {
      await open(page, pill);
      await toGrid(page);
      const cards = page.locator(CARDS);
      for (let i = 0; i < 4; i++) {
        const card = cards.nth(i);
        await expect(card.locator(".pj-name")).toBeVisible();
        await expect(card.locator(".pj-pitch")).toBeVisible();
        await expect(card.locator(".pj-tags li:visible")).toHaveCount(3);
        await expect(card.locator(".pj-figure:visible"), `${pill} card ${i}`).toHaveCount(1);
      }
    }
  });

  test("a click anywhere on a card opens its /projects/<slug> page", async ({ page }) => {
    await open(page);
    await toGrid(page);
    const card = page.locator(CARDS).nth(1);
    const slug = await card.getAttribute("data-project-card");
    // The name's link stretches over the card, so a real click on the pitch
    // text lands on it; click by position to prove that.
    const box = await card.locator(".pj-pitch").boundingBox();
    await page.mouse.click(box!.x + box!.width / 2, box!.y + box!.height / 2);
    await page.waitForURL(`**/projects/${slug}`);
    await expect(page.locator("h1")).toBeVisible();
  });

  test("the 5th product keeps its page", async ({ page }) => {
    const res = await page.goto("/projects/syncplay");
    expect(res?.status()).toBe(200);
    await expect(page.locator("h1")).toHaveText("SyncPlay");
  });
});

test.describe("projects grid on a 375 px phone", () => {
  test.use({ viewport: { width: 375, height: 812 } });

  test("one column, no sideways overflow, every fan inside its card", async ({ page }) => {
    await open(page);
    await toGrid(page);
    const b = await boxes(page);
    expect(b).toHaveLength(4);
    for (let i = 1; i < 4; i++) {
      expect(b[i].x, `card ${i} left`).toBe(b[0].x);
      expect(b[i].y, `card ${i} below card ${i - 1}`).toBeGreaterThan(b[i - 1].y);
    }
    expect(b[0].w).toBeLessThanOrEqual(375);
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    );
    expect(overflow, "page scrolls sideways").toBeLessThanOrEqual(0);
    const outside = await page.locator(CARDS).evaluateAll((cards) =>
      cards.flatMap((card, i) => {
        const c = card.getBoundingClientRect();
        return [...card.querySelectorAll("[data-fan-card]")]
          .map((shot) => shot.getBoundingClientRect())
          .filter((r) => r.left < c.left - 1 || r.right > c.right + 1)
          .map(() => `card ${i}`);
      }),
    );
    expect(outside).toEqual([]);
  });
});
