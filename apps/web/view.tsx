import { useEffect, useRef } from "react";
import { accelerated, calm } from "./graphics";
import { createScene, type Living, type Weather } from "./scene";
import abbey from "./abbey.jpg";
import abbeyMask from "./abbey-mask.png";
import forest from "./forest.jpg";
import forestMask from "./forest-mask.png";
import tower from "./tower.jpg";
import towerMask from "./tower-mask.png";

export type Place = "abbey" | "forest" | "tower";
export const places: Place[] = ["abbey", "forest", "tower"];
const pictures: Record<
  Place,
  { art: string; mask: string; weather: Weather; at: number }
> = {
  abbey: { art: abbey, mask: abbeyMask, weather: "marsh", at: 0.78 },
  forest: { art: forest, mask: forestMask, weather: "leaves", at: 0.79 },
  tower: { art: tower, mask: towerMask, weather: "storm", at: 0.78 },
};

/** The place behind a door. Decorative: the still drawing is its fallback. */
export function View({
  place,
  live = true,
  wide = false,
  flat = false,
}: {
  place: Place;
  live?: boolean;
  /** A background: only the weather moves, and the pointer has no effect. */
  wide?: boolean;
  /** The drawing stays a plane: weather and light, no depth. */
  flat?: boolean;
}) {
  const frame = useRef<HTMLSpanElement>(null);
  const { art, mask, weather, at } = pictures[place];
  useEffect(() => {
    if (!live || calm()) return;
    const root = frame.current!;
    const canvas = document.createElement("canvas");
    const context = accelerated(canvas);
    if (!context) return;
    root.append(canvas);
    let scene: Living | null = null,
      request = 0,
      begun = 0,
      active = true,
      seen = true,
      near = 0,
      inside = false,
      slow = 0,
      previous = 0,
      scale = 1;
    const target = { x: 0.6, y: 0.5 },
      light = { ...target };
    const clock = () => (performance.now() - begun) / 1000 + 20;
    function layout() {
      const ratio = Math.min(devicePixelRatio, 1.5) * scale;
      scene?.resize(root.clientWidth * ratio, root.clientHeight * ratio);
      // Resizing clears the canvas: paint it again before it is shown.
      scene?.draw(clock(), light, near);
    }
    function tick(now: number) {
      request = 0;
      if (!scene || !seen || document.hidden) return;
      light.x += (target.x - light.x) * 0.09;
      light.y += (target.y - light.y) * 0.09;
      if (!wide) near += ((inside ? 1 : 0.35) - near) * 0.05;
      scene.draw(clock(), light, near);
      const late = previous && now - previous > 45;
      slow = Math.max(0, slow + (late ? 1 : -1));
      previous = now;
      if (slow > 14 && scale > 0.4) {
        slow = 0;
        scale /= 1.5;
        layout();
      }
      ask();
    }
    function ask() {
      if (!request) request = requestAnimationFrame(tick);
    }
    let dropped = 0;
    function move(event: PointerEvent) {
      const box = root.getBoundingClientRect();
      const x = (event.clientX - box.left) / box.width,
        y = (event.clientY - box.top) / box.height;
      inside = x > -0.1 && x < 1.1 && y > -0.1 && y < 1.1;
      target.x = Math.min(1.2, Math.max(-0.2, x));
      target.y = Math.min(1.2, Math.max(-0.2, y));
      // The hand leaves a wake on the water.
      if (inside && weather === "marsh" && clock() - dropped > 0.4) {
        dropped = clock();
        scene?.ripple(x, y, dropped);
      }
    }
    function press(event: PointerEvent) {
      const box = root.getBoundingClientRect();
      if (
        event.clientX > box.left &&
        event.clientX < box.right &&
        event.clientY > box.top &&
        event.clientY < box.bottom
      )
        scene?.ripple(
          (event.clientX - box.left) / box.width,
          (event.clientY - box.top) / box.height,
          clock(),
        );
    }
    createScene(
      context,
      art,
      mask,
      weather,
      [wide ? 0.5 : at, wide ? 0.4 : 0],
      flat,
      wide,
    )
      .then((made) => {
        if (!active) return made.dispose();
        scene = made;
        begun = performance.now();
        layout();
        scene.draw(20, light, near);
        canvas.classList.add("ready");
        ask();
      })
      .catch(() => canvas.remove());
    const size = new ResizeObserver(layout);
    size.observe(root);
    const sight = new IntersectionObserver(([entry]) => {
      seen = entry.isIntersecting;
      if (seen) ask();
    });
    sight.observe(root);
    if (!wide) {
      addEventListener("pointermove", move, { passive: true });
      addEventListener("pointerdown", press, { passive: true });
    }
    document.addEventListener("visibilitychange", ask);
    return () => {
      active = false;
      cancelAnimationFrame(request);
      size.disconnect();
      sight.disconnect();
      removeEventListener("pointermove", move);
      removeEventListener("pointerdown", press);
      document.removeEventListener("visibilitychange", ask);
      scene?.dispose();
      canvas.remove();
    };
  }, [art, mask, weather, at, live, wide, flat]);
  return (
    <span
      ref={frame}
      className="view"
      aria-hidden="true"
      style={{
        backgroundImage: `url("${art}")`,
        backgroundPosition: wide ? "50% 40%" : at * 100 + "% 0",
      }}
    />
  );
}
