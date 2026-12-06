"use client";

import { usePathname } from "next/navigation";
import { useEffect } from "react";

// Cookieless page-view counter, the same one tools.enthu.xyz uses: one small POST per page view to the hub's
// /api/hit with the site slug, the path and the referring host (never the full referrer URL). No cookie, no
// fingerprint, no IP kept. Owner opt-out: open any page with ?notrack=1 once per browser (?notrack=0 undoes it).
const ENDPOINT = "https://tools.enthu.xyz/api/hit/";

let lastPath = "";

export default function Beacon() {
  const pathname = usePathname();

  useEffect(() => {
    if (!pathname || pathname === lastPath) return;
    lastPath = pathname;
    try {
      const nt = new URLSearchParams(location.search).get("notrack");
      if (nt === "1") localStorage.setItem("enthu-notrack", "1");
      else if (nt === "0") localStorage.removeItem("enthu-notrack");
      if (localStorage.getItem("enthu-notrack") === "1") return;
    } catch {
      // Storage can be blocked; count the view anyway.
    }
    if (/^(localhost|127\.|\[::1\])/.test(location.hostname) || navigator.webdriver) return;
    let ref = "";
    try {
      if (document.referrer) {
        const host = new URL(document.referrer).hostname;
        if (host !== location.hostname) ref = host;
      }
    } catch {
      // A malformed referrer is dropped.
    }
    const body = JSON.stringify({ t: "portfolio", p: pathname, r: ref, h: location.hostname });
    try {
      navigator.sendBeacon(ENDPOINT, body);
    } catch {
      // Never let analytics break the page.
    }
  }, [pathname]);

  return null;
}
