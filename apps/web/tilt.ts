import type { PointerEvent } from "react";

/** A card held in the hand: it leans towards the pointer. */
export const tilt = {
  onPointerMove(event: PointerEvent<HTMLElement>) {
    // Its commands must hold still under the hand.
    if ((event.target as Element).closest(".card-tools"))
      return tilt.onPointerLeave(event);
    const card = event.currentTarget,
      box = card.getBoundingClientRect();
    const x = (event.clientX - box.left) / box.width,
      y = (event.clientY - box.top) / box.height;
    card.style.setProperty("--tx", (x * 2 - 1).toFixed(2));
    card.style.setProperty("--ty", (y * 2 - 1).toFixed(2));
  },
  onPointerLeave(event: PointerEvent<HTMLElement>) {
    for (const name of ["--tx", "--ty"])
      event.currentTarget.style.removeProperty(name);
  },
};
