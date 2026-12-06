"use client";

import { useEffect, useRef } from "react";
import { subscribeScroll } from "@/lib/scroll-progress";

/**
 * Keeps the project deck's state in step with the scroll: `data-current` on
 * the card in front and `data-near` on the cards that
 * show more than a peeking edge (only they pay for the frost). Rides the
 * shared scroll listener; no wheel handling. When a keyboard user focuses a control in a card that is not
 * in front, scrolls the page to that card's place in the pinned deck.
 */
export default function DeckController() {
  const ref = useRef<HTMLSpanElement>(null);

  useEffect(() => {
    const deck = ref.current?.closest<HTMLElement>("[data-deck]");
    const pin = deck?.querySelector<HTMLElement>("[data-deck-pin]");
    if (!deck || !pin) return;
    const cards = Array.from(deck.querySelectorAll<HTMLElement>("[data-deck-card]"));
    const n = cards.length;
    if (n === 0) return;
    let current = -1;
    let state = "";

    const travel = () => Math.max(1, deck.offsetHeight - window.innerHeight);
    const pinned = () => getComputedStyle(pin).position === "sticky";

    // `front` forces the card in front (a keyboard focus); otherwise the
    // scroll position decides.
    const update = (front?: number) => {
      const p = Math.min(1, Math.max(0, -deck.getBoundingClientRect().top / travel())) * (n - 1);
      // The move from card i to i + 1 fills the whole segment (p = i to i + 1)
      // and tracks the scroll 1:1, so the next card is in front once the
      // leaving one is halfway gone.
      const next =
        typeof front === "number" ? front : Math.min(n - 1, Math.max(0, Math.floor(p + 0.5)));
      // Near: the cards showing more than a peeking edge. A card is uncovered
      // as the card in front of it peels, from p = i - 1, and has peeled off
      // screen at p = i + 1; a little lead keeps the frost on before the move
      // starts.
      const near = cards.map((_, i) => i === next || (p > i - 1.05 && p < i + 1));
      const key = `${next}:${near.map(Number).join("")}`;
      if (key === state) return;
      state = key;
      cards.forEach((card, i) => {
        if (i === next) card.dataset.current = "";
        else delete card.dataset.current;
        if (near[i]) card.dataset.near = "";
        else delete card.dataset.near;
      });
      current = next;
    };

    // A click or tap focuses its link or button too, but must not scroll the
    // page: the jump would move the control from under the pointer and lose
    // the click. Only keyboard focus brings a card to the front.
    let pointerDown = false;
    let pointerAt = -Infinity;
    const onPointerDown = () => {
      pointerDown = true;
      pointerAt = performance.now();
    };
    const onPointerUp = () => {
      pointerDown = false;
      pointerAt = performance.now();
    };
    const byPointer = () => pointerDown || performance.now() - pointerAt < 500;

    const onFocus = (event: FocusEvent) => {
      if (!pinned() || byPointer()) return;
      const card = (event.target as Element | null)?.closest<HTMLElement>("[data-deck-card]");
      const i = card ? cards.indexOf(card) : -1;
      if (i < 0 || i === current) return;
      const top = deck.getBoundingClientRect().top + window.scrollY;
      const target = top + (travel() * i) / Math.max(1, n - 1);
      // "instant", not "auto": `html { scroll-behavior: smooth }` turns "auto"
      // into an animated scroll, so the position read right after it was the
      // old one and the card came forward only once the animation (slow on a
      // busy CPU, and cancelled by any other scroll) got there. Jump, then
      // bring the card to the front now.
      const go = () => {
        window.scrollTo({ top: target, behavior: "instant" });
        update(i);
      };
      go();
      // If the browser's own scroll-into-view of the focused control moves
      // the page after this handler, put the deck back on the card's place
      // before the next scroll frame reads the position.
      requestAnimationFrame(() => {
        if (card!.contains(document.activeElement) && Math.abs(window.scrollY - target) > 1) go();
      });
    };

    update();
    const unsubscribe = subscribeScroll(() => update());
    deck.addEventListener("focusin", onFocus);
    deck.addEventListener("pointerdown", onPointerDown, true);
    window.addEventListener("pointerup", onPointerUp, true);
    window.addEventListener("pointercancel", onPointerUp, true);
    return () => {
      unsubscribe();
      deck.removeEventListener("focusin", onFocus);
      deck.removeEventListener("pointerdown", onPointerDown, true);
      window.removeEventListener("pointerup", onPointerUp, true);
      window.removeEventListener("pointercancel", onPointerUp, true);
    };
  }, []);

  return <span ref={ref} hidden />;
}
