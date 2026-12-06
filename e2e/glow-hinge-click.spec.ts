import { test, expect, type Page } from "@playwright/test";
import { frames } from "./helpers/settle";

// plans/2026-11-24_pill-glow-card-hinge-open-buttons.md
// 1. The red and blue pills glow brighter on hover and brighter still while
//    pressed, in every mode; the figure itself (the "meet me" chest) never
//    glows: no green light on the body at rest or hovered.
// (The deck hinge and its Open buttons went with the deck; the projects grid
// has its own spec, e2e/projects-grid.spec.ts.)

const READY = '#top [data-scene-ready="true"]';
const MODES = ["none", "red", "blue", "both"] as const;
type Mode = (typeof MODES)[number];

// Mean luminance of the 120x60 crop round each pill at rest, measured on the
// live site built from main (4014c0b, before this change) with the same clip,
// 1440x900, headless Chromium. The pills must never be dimmer than that.
const MAIN_REST: Record<Mode, { red: number; blue: number }> = {
  none: { red: 40.6, blue: 43.4 },
  red: { red: 44.9, blue: 37.5 },
  blue: { red: 35.0, blue: 47.5 },
  both: { red: 41.1, blue: 43.4 },
};

/**
 * A clearly visible step between two glow levels (mean luminance, 0..255).
 * The halo sits behind the figure, so the hand in the clip no longer lights
 * up; hover and selection measure about +8 over rest, not the old +10.
 */
const STEP = 6;

async function openHero(page: Page, mode: Mode): Promise<void> {
  await page.goto(mode === "none" ? "/" : `/?pill=${mode}`);
  await page.waitForSelector(READY, { timeout: 20_000 });
  // The custom cursor ring (accent green) follows the mouse; it is not part of
  // the figure, so it stays out of every sample.
  await page.addStyleTag({ content: ".breathing-cursor { display: none !important; }" });
  await page.mouse.move(5, 880);
}

type Stats = { lum: number; green: number };

/** Mean luminance and the count of green-dominant pixels in a screenshot clip. */
async function sample(
  page: Page,
  clip: { x: number; y: number; width: number; height: number },
): Promise<Stats> {
  const png = await page.screenshot({ clip });
  return page.evaluate(async (b64) => {
    const blob = await (await fetch("data:image/png;base64," + b64)).blob();
    const bm = await createImageBitmap(blob);
    const c = new OffscreenCanvas(bm.width, bm.height);
    const x = c.getContext("2d")!;
    x.drawImage(bm, 0, 0);
    const d = x.getImageData(0, 0, bm.width, bm.height).data;
    let l = 0;
    let green = 0;
    for (let i = 0; i < d.length; i += 4) {
      l += 0.2126 * d[i] + 0.7152 * d[i + 1] + 0.0722 * d[i + 2];
      if (d[i + 1] > d[i] + 30 && d[i + 1] > d[i + 2] + 30) green++;
    }
    return { lum: l / (d.length / 4), green };
  }, png.toString("base64"));
}

type Clip = { x: number; y: number; width: number; height: number };

/**
 * Samples the clip once the glow has settled: every running CSS transition on
 * the page has finished (the scene redraws synchronously in still mode).
 * Replaces a fixed sleep after a hover, a press or a release.
 */
async function settled(page: Page, clip: Clip): Promise<Stats> {
  await frames(page);
  await page.evaluate(() =>
    Promise.race([
      Promise.all(
        document
          .getAnimations()
          .filter((a) => a instanceof CSSTransition)
          .map((a) => a.finished.catch(() => undefined)),
      ),
      new Promise((done) => setTimeout(done, 2_000)),
    ]),
  );
  await frames(page);
  return sample(page, clip);
}

test.describe("hero pill glow", () => {
  test.use({ viewport: { width: 1440, height: 900 } });

  for (const mode of MODES) {
    test(`G1 ${mode}: the chest stays unlit, at rest and with the figure hovered`, async ({
      page,
    }) => {
      await openHero(page, mode);
      const me = (await page.locator(".pill-hit--me").boundingBox())!;
      const chest = {
        x: me.x + me.width * 0.3,
        y: me.y + me.height * 0.3,
        width: me.width * 0.4,
        height: me.height * 0.4,
      };
      const rest = await settled(page, chest);
      await page.mouse.move(me.x + me.width / 2, me.y + me.height / 2);
      const hover = await settled(page, chest);
      expect(rest.green, `${mode} chest at rest: green-dominant pixels`).toBe(0);
      expect(hover.green, `${mode} chest hovered: green-dominant pixels`).toBe(0);
      expect(
        Math.abs(hover.lum - rest.lum),
        `${mode} chest light: rest ${rest.lum} hover ${hover.lum}`,
      ).toBeLessThan(1);
    });

    for (const pill of ["red", "blue"] as const) {
      test(`G2 ${mode}/${pill}: at least main's glow at rest, brighter hovered, brightest pressed`, async ({
        page,
      }) => {
        await openHero(page, mode);
        const box = (await page.locator(`.pill-hit--${pill}`).boundingBox())!;
        const cx = box.x + box.width / 2;
        const cy = box.y + box.height / 2;
        const clip = { x: cx - 60, y: cy - 20, width: 120, height: 60 };
        const rest = await settled(page, clip);
        await page.mouse.move(cx, cy);
        const hover = await settled(page, clip);
        await page.mouse.down();
        const active = await settled(page, clip);
        await page.mouse.up();
        await page.mouse.move(5, 880);
        const selected = await settled(page, clip);
        const seen = `rest ${rest.lum} hover ${hover.lum} active ${active.lum} selected ${selected.lum}`;
        expect(
          rest.lum,
          `${mode}/${pill} rest vs main ${MAIN_REST[mode][pill]}: ${seen}`,
        ).toBeGreaterThanOrEqual(MAIN_REST[mode][pill]);
        expect(hover.lum, `${mode}/${pill} hover: ${seen}`).toBeGreaterThan(rest.lum + STEP);
        expect(active.lum, `${mode}/${pill} pressed: ${seen}`).toBeGreaterThan(hover.lum);
        // Clicking selects the pill: it keeps a glow above an unselected rest.
        if (mode !== pill) {
          expect(selected.lum, `${mode}/${pill} selected: ${seen}`).toBeGreaterThan(
            rest.lum + STEP,
          );
        }
      });
    }
  }
});
