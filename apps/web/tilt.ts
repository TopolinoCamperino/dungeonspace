import type { PointerEvent } from "react";

/** A card held in the hand: it leans and catches the light of the pointer. */
export const tilt = {
  onPointerMove(event: PointerEvent<HTMLElement>) {
    const card = event.currentTarget,
      box = card.getBoundingClientRect();
    const x = (event.clientX - box.left) / box.width,
      y = (event.clientY - box.top) / box.height;
    card.style.setProperty("--tx", (x * 2 - 1).toFixed(2));
    card.style.setProperty("--ty", (y * 2 - 1).toFixed(2));
    card.style.setProperty("--px", (x * 100).toFixed(0) + "%");
    card.style.setProperty("--py", (y * 100).toFixed(0) + "%");
    card.style.setProperty("--lit", "1");
  },
  onPointerLeave(event: PointerEvent<HTMLElement>) {
    for (const name of ["--tx", "--ty", "--lit"])
      event.currentTarget.style.removeProperty(name);
  },
};
