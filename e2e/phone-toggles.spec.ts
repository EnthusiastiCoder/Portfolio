import { test, expect, type Page } from "@playwright/test";

// The floating sound and rain toggles on a phone keep off the hero card text.

async function open(page: Page, pill: "red" | "blue" | "both"): Promise<void> {
  await page.goto(`/?pill=${pill}`);
  await expect(page.locator("html")).toHaveAttribute("data-pill", pill);
}

test.describe("on a 390 px phone", () => {
  test.use({ viewport: { width: 390, height: 844 } });

  test("the floating sound and rain toggles never sit over the hero card text", async ({
    page,
  }) => {
    await open(page, "red");
    const toggle = page.locator(".sound-toggle").first();
    await expect(toggle).toBeVisible();
    const copy = page.locator(".hero-copy");
    for (const y of [0, 200, 400, 600]) {
      await page.evaluate((to) => window.scrollTo(0, to), y);
      const overlap = await page.evaluate(() => {
        const t = document.querySelector(".sound-toggle")!.getBoundingClientRect();
        const strip =
          window.innerHeight - parseFloat(getComputedStyle(document.body, "::after").height);
        const texts = [...document.querySelectorAll(".hero-copy p, .hero-copy div")];
        return texts.some((el) => {
          const r = el.getBoundingClientRect();
          const visibleBottom = Math.min(r.bottom, strip);
          return r.top < t.bottom && visibleBottom > t.top && r.left < t.right && r.right > t.left;
        });
      });
      expect(overlap, `overlap at scroll ${y}`).toBe(false);
    }
    await expect(copy).toBeVisible();
  });
});
