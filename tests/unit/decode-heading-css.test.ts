import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import path from "node:path";

// The heading decode (DecodeHeading.tsx) must not show a box of its own while
// it scrambles: the overlay has no fill, and the real text hides instead.

const CSS = readFileSync(path.resolve(process.cwd(), "src/app/globals.css"), "utf8").replace(
  /\/\*[\s\S]*?\*\//g,
  "",
);
const TSX = readFileSync(
  path.resolve(process.cwd(), "src/components/matrix/DecodeHeading.tsx"),
  "utf8",
);

function rule(selector: RegExp): string {
  const m = new RegExp(`(?:^|})\\s*${selector.source}\\s*\\{([^}]*)\\}`).exec(CSS);
  if (!m) throw new Error(`no rule for ${selector.source}`);
  return m[1];
}

describe("decode heading overlay", () => {
  it("has no background, backdrop or shadow box of its own", () => {
    const body = rule(/\.decode-overlay/);
    expect(body).not.toMatch(/background|backdrop-filter|box-shadow/);
  });

  it("hides the real text while the overlay plays", () => {
    const body = rule(
      /\.decode-wrap:has\(>\s*\.decode-overlay:not\(\[hidden\]\)\)\s*>\s*\.decode-text/,
    );
    expect(body).toMatch(/visibility\s*:\s*hidden/);
    expect(TSX).toMatch(/className="decode-text"/);
  });
});
