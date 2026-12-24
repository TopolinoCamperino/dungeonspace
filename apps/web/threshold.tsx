import { useEffect, useRef } from "react";
import type { createChamber, Mood } from "./chamber";
import poster from "./chamber.jpg";

export type { Mood };
export const quiet: Mood = {
  door: 1,
  secret: false,
  first: false,
  second: false,
  busy: false,
  refused: 0,
};

const WALK = 1.9; // seconds from the doors opening to the hall

/**
 * Drawn by the processor alone, the room would freeze the form for seconds.
 * Browsers often allow it anyway, so the name of the renderer is checked too.
 */
function accelerated(canvas: HTMLCanvasElement) {
  const context = canvas.getContext("webgl2", {
    alpha: false,
    antialias: false,
    powerPreference: "low-power",
    failIfMajorPerformanceCaveat: true,
  });
  if (!context) return null;
  const info = context.getExtension("WEBGL_debug_renderer_info");
  const name = String(
    context.getParameter(info?.UNMASKED_RENDERER_WEBGL ?? context.RENDERER),
  );
  return /swiftshader|llvmpipe|softpipe|software|basic render/i.test(name)
    ? null
    : context;
}

/** The entrance room. It is all decorative: the form works without it. */
export function Threshold({
  mood,
  leaving,
  onKnock,
  onTurn,
  onGone,
}: {
  mood: Mood;
  leaving: boolean;
  onKnock: () => void;
  onTurn: (by: 1 | -1) => void;
  onGone: () => void;
}) {
  const stage = useRef<HTMLDivElement>(null);
  const now = useRef({ mood, leaving, onKnock, onTurn, onGone });
  const wake = useRef(() => {});
  useEffect(() => {
    now.current = { mood, leaving, onKnock, onTurn, onGone };
    wake.current();
  });

  useEffect(() => {
    const root = stage.current!;
    // A fresh canvas each time: a lost context cannot be used again.
    const canvas = document.createElement("canvas");
    root.append(canvas);
    const still = matchMedia("(prefers-reduced-motion: reduce)");
    let room: ReturnType<typeof createChamber> | null = null;
    let request = 0,
      previous = 0,
      scale = 1,
      light = false,
      slow = 0,
      frozen = false,
      gone = false,
      exit = 0,
      rest = 0,
      late = 0;
    let pointer: { x: number; y: number } | null = null;
    let start: { x: number; y: number } | null = null;

    function layout() {
      if (!room || now.current.leaving) return;
      room.resize(
        root.clientWidth,
        root.clientHeight,
        Math.min(devicePixelRatio, 1.5) * scale,
      );
      ask();
    }
    function finish() {
      if (gone) return;
      gone = true;
      now.current.onGone();
    }
    function draw(elapsed: number) {
      const { mood, leaving } = now.current;
      if (leaving) exit += Math.min(elapsed, 0.3) / WALK;
      room!.draw(
        mood,
        pointer,
        Math.min(elapsed, 0.06),
        still.matches || (frozen && !leaving),
        Math.min(exit, 1),
      );
      root.style.opacity = String(1 - Math.max(0, exit - 1) * 3);
      if (exit > 1.33) finish();
    }
    // Slow devices lose shadows first, then resolution, then movement.
    function relieve() {
      slow = 0;
      if (!light) {
        light = true;
        room!.lighten();
      } else if (scale > 0.5) scale /= 2;
      else frozen = true;
      layout();
    }
    function tick(at: number) {
      request = 0;
      if (!room || document.hidden) {
        previous = 0;
        return;
      }
      const elapsed = previous ? (at - previous) / 1000 : 0;
      previous = at;
      draw(elapsed);
      slow = Math.max(0, slow + (elapsed > 0.12 ? 4 : elapsed > 0.04 ? 1 : -1));
      if (slow > 10 && !now.current.leaving) relieve();
      if (!gone && !still.matches && (!frozen || now.current.leaving)) ask();
      else previous = 0;
    }
    function ask() {
      if (!request && room) request = requestAnimationFrame(tick);
    }
    function spot(event: MouseEvent) {
      const box = root.getBoundingClientRect();
      return {
        x: ((event.clientX - box.left) / box.width) * 2 - 1,
        y: 1 - ((event.clientY - box.top) / box.height) * 2,
      };
    }
    function point(event: PointerEvent) {
      if (still.matches) return;
      pointer = spot(event);
      clearTimeout(rest);
      // A finger leaves the light where it touched for a while.
      if (event.pointerType === "touch")
        rest = window.setTimeout(() => (pointer = null), 3500);
      ask();
    }
    function press(event: PointerEvent) {
      start = { x: event.clientX, y: event.clientY };
      point(event);
    }
    // The door fills the middle of the room. A swipe turns towards another.
    function release(event: MouseEvent) {
      if (!start) return;
      const dx = event.clientX - start.x,
        dy = event.clientY - start.y;
      start = null;
      if (Math.abs(dx) > 60 && Math.abs(dx) > Math.abs(dy) * 1.5)
        now.current.onTurn(dx < 0 ? 1 : -1);
      else if (Math.hypot(dx, dy) < 10) {
        const half = Math.max(root.clientHeight * 0.3, 1);
        const x = (spot(event).x * root.clientWidth) / 2;
        if (Math.abs(x) > half) return;
        if (!still.matches) room?.knock();
        now.current.onKnock();
        ask();
      }
    }
    function away() {
      pointer = null;
    }
    function lost(event: Event) {
      event.preventDefault();
      room = null;
      canvas.classList.remove("ready");
      if (now.current.leaving) finish();
    }

    wake.current = () => {
      // Without the room, or with reduced motion, the hall appears at once.
      if (now.current.leaving && (!room || still.matches)) return finish();
      // Never keep the curtain over the hall, not even on a stalled tab.
      if (now.current.leaving && !late) late = window.setTimeout(finish, 4000);
      ask();
    };
    let active = true;
    const context = accelerated(canvas);
    const load = context
      ? import("./chamber")
      : Promise.reject(new Error("WebGL"));
    load
      .then(({ createChamber }) => {
        if (!active || !context || now.current.leaving) return;
        room = createChamber(canvas, context);
        layout();
        draw(0);
        canvas.classList.add("ready");
      })
      .catch(() => {
        /* The still picture stays. */
      });
    const size = new ResizeObserver(layout);
    size.observe(root);
    const page = document.documentElement;
    addEventListener("pointermove", point, { passive: true });
    page.addEventListener("pointerleave", away);
    root.addEventListener("pointerdown", press);
    root.addEventListener("click", release);
    document.addEventListener("visibilitychange", ask);
    still.addEventListener("change", ask);
    canvas.addEventListener("webglcontextlost", lost);
    return () => {
      active = false;
      cancelAnimationFrame(request);
      clearTimeout(rest);
      clearTimeout(late);
      size.disconnect();
      removeEventListener("pointermove", point);
      page.removeEventListener("pointerleave", away);
      root.removeEventListener("pointerdown", press);
      root.removeEventListener("click", release);
      document.removeEventListener("visibilitychange", ask);
      still.removeEventListener("change", ask);
      canvas.removeEventListener("webglcontextlost", lost);
      room?.dispose();
      room = null;
      canvas.remove();
    };
  }, []);

  return (
    <div
      ref={stage}
      className={leaving ? "threshold leaving" : "threshold"}
      style={leaving ? undefined : { backgroundImage: `url("${poster}")` }}
      aria-hidden="true"
    />
  );
}
