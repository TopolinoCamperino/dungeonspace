import { useEffect, useRef } from "react";
import art from "./crypt.jpg";
import relief from "./crypt-depth.jpg";
import { fragment, vertex } from "./threshold-shader";

export type Mood = {
  // Which part of the form has the attention of the face.
  watch: "none" | "email" | "secret" | "peek";
  // How much of the form is ready, from 0 to 1. It lights the doorway.
  ready: number;
  busy: boolean;
  // Grows at every refusal: the light gutters.
  refused: number;
};
export const quiet: Mood = {
  watch: "none",
  ready: 0,
  busy: false,
  refused: 0,
};

const WIDTH = 1586,
  HEIGHT = 992;
const mouth = { x: 0.846, y: 0.262 };
const lantern = { x: 0.661, y: 0.254 };
// Found by carrying the light over them. Decorative, so hidden from readers.
const whispers = [
  {
    x: 0.846,
    y: 0.262,
    drop: 0.165,
    text: "Qualcuno, dall’altra parte, ha smesso di bussare.",
    open: "La porta ti riconosce. Entra.",
  },
  { x: 0.565, y: 0.2, text: "Non si volta. Ti aspettava." },
  { x: 0.79, y: 0.47, text: "L’acqua ricorda chi è già sceso." },
  { x: 0.46, y: 0.09, text: "Questa stanza ieri non c’era." },
];

// Where the painting sits, in CSS pixels. Narrow screens keep it under the form.
function place(vw: number, vh: number) {
  const ratio = HEIGHT / WIDTH;
  if (vw <= 860 || vw / vh <= 0.9) {
    const w = Math.min(vw * 1.58, Math.max(vw, vh * 0.9));
    return { x: vw - w, y: vh - w * ratio, w };
  }
  if (vw / vh < 1.3) {
    const w = vw * 1.16;
    return { x: vw - w, y: (vh - w * ratio) / 2, w };
  }
  const w = Math.max(vw, vh / ratio);
  return { x: (vw - w) * 0.65, y: (vh - w * ratio) * 0.42, w };
}

function start(canvas: HTMLCanvasElement) {
  const gl = canvas.getContext("webgl2", {
    alpha: false,
    antialias: false,
    powerPreference: "low-power",
  });
  if (!gl) return null;
  const program = gl.createProgram();
  for (const [type, source] of [
    [gl.VERTEX_SHADER, vertex],
    [gl.FRAGMENT_SHADER, fragment],
  ] as const) {
    const shader = gl.createShader(type);
    if (!shader) return null;
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    gl.attachShader(program, shader);
  }
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
    if (import.meta.env.DEV) console.error(gl.getProgramInfoLog(program));
    return null;
  }
  gl.useProgram(program);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(
    gl.ARRAY_BUFFER,
    new Float32Array([-1, -1, 3, -1, -1, 3]),
    gl.STATIC_DRAW,
  );
  const at = gl.getAttribLocation(program, "at");
  gl.enableVertexAttribArray(at);
  gl.vertexAttribPointer(at, 2, gl.FLOAT, false, 0, 0);
  const names = new Map<string, WebGLUniformLocation | null>();
  const where = (name: string) => {
    if (!names.has(name)) names.set(name, gl.getUniformLocation(program, name));
    return names.get(name)!;
  };
  return {
    gl,
    where,
    texture(unit: number, name: string, image: HTMLImageElement) {
      gl.activeTexture(gl.TEXTURE0 + unit);
      gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, image);
      gl.generateMipmap(gl.TEXTURE_2D);
      for (const side of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T])
        gl.texParameteri(gl.TEXTURE_2D, side, gl.CLAMP_TO_EDGE);
      gl.texParameteri(
        gl.TEXTURE_2D,
        gl.TEXTURE_MIN_FILTER,
        gl.LINEAR_MIPMAP_LINEAR,
      );
      gl.uniform1i(where(name), unit);
    },
  };
}

/** The entrance scene. Everything it shows is decorative: the form works without it. */
export function Threshold({
  mood,
  leaving,
  onKnock,
  onGone,
}: {
  mood: Mood;
  leaving: boolean;
  onKnock: () => void;
  onGone: () => void;
}) {
  const stage = useRef<HTMLDivElement>(null);
  const now = useRef({ mood, leaving, onKnock, onGone });
  const wake = useRef(() => {});
  useEffect(() => {
    now.current = { mood, leaving, onKnock, onGone };
    wake.current();
  });

  useEffect(() => {
    const root = stage.current!;
    const poster = root.querySelector("img")!;
    const canvas = root.querySelector("canvas")!;
    const words = [...root.querySelectorAll<HTMLElement>(".whisper")];
    const still = matchMedia("(prefers-reduced-motion: reduce)");
    let frame = place(root.clientWidth, root.clientHeight);
    let scene: ReturnType<typeof start> = null;
    let request = 0,
      previous = 0,
      time = 0,
      scale = 1,
      slow = 0,
      frozen = false,
      gone = false,
      gutter = 0,
      refused = now.current.mood.refused,
      exit = 0,
      rest = 0,
      late = 0;
    let pointer: { x: number; y: number } | null = null;
    const light = { ...lantern };
    const drift = { x: 0, y: 0 };
    const gaze = { x: 0, y: 0 };
    const level = { door: 0, eyes: 0, glow: 0 };
    const ripples = Array.from({ length: 4 }, () => ({ x: 0, y: 0, age: -1 }));

    function layout() {
      // The way in keeps the framing it started from.
      if (now.current.leaving) return;
      const width = root.clientWidth,
        height = root.clientHeight;
      frame = place(width, height);
      Object.assign(poster.style, {
        left: frame.x + "px",
        top: frame.y + "px",
        width: frame.w + "px",
      });
      root.classList.toggle("floating", frame.y > 1);
      const ratio = Math.min(devicePixelRatio, 1.5) * scale;
      canvas.width = Math.round(width * ratio);
      canvas.height = Math.round(height * ratio);
      words.forEach((word, i) => {
        const x = frame.x + whispers[i].x * frame.w;
        word.style.left = Math.min(Math.max(x, 130), width - 130) + "px";
        word.style.top =
          frame.y + (whispers[i].y + (whispers[i].drop ?? 0)) * frame.w + "px";
      });
      ask();
    }
    function finish() {
      if (gone) return;
      gone = true;
      now.current.onGone();
    }
    function draw(dt: number, elapsed = dt) {
      if (!scene) return;
      const { mood, leaving } = now.current;
      const { gl, where } = scene;
      const calm = still.matches || frozen;
      const ease = (rate: number) => (calm ? 1 : 1 - Math.exp(-dt * rate));
      time += calm ? 0 : dt;
      if (mood.refused !== refused) {
        refused = mood.refused;
        gutter = calm ? 0 : 1;
      }
      gutter = Math.max(0, gutter - dt * 0.9);
      const idle = {
        x: lantern.x + 0.05 * Math.sin(time * 0.31),
        y: lantern.y + 0.04 * Math.sin(time * 0.43 + 1),
      };
      const goal = still.matches ? lantern : (pointer ?? idle);
      light.x += (goal.x - light.x) * ease(6);
      light.y += (goal.y - light.y) * ease(6);
      const lean = calm ? 0 : 1;
      drift.x += ((goal.x - 0.6) * 1.6 * lean - drift.x) * ease(3);
      drift.y += ((goal.y - 0.3) * 1.6 * lean - drift.y) * ease(3);
      // The face wakes when lit or addressed, and looks away from a hidden secret.
      const near = Math.hypot(goal.x - 0.84, goal.y - 0.13) < 0.13;
      const eyes =
        mood.watch === "secret"
          ? 0
          : mood.watch === "peek"
            ? 1
            : mood.watch === "email"
              ? 0.8
              : near && pointer
                ? 0.55
                : 0;
      const blink = !calm && time % 5.3 < 0.13 ? 0.1 : 1;
      level.eyes += (eyes * blink - level.eyes) * ease(blink < 1 ? 30 : 7);
      const door = leaving
        ? 1.5
        : mood.busy
          ? 0.75 + (calm ? 0 : 0.25 * Math.sin(time * 5))
          : mood.ready * 0.9;
      level.door += (door - level.door) * ease(4);
      level.glow +=
        ((gutter > 0 ? 0.25 + 0.5 * Math.abs(Math.sin(gutter * 8)) : 1) -
          level.glow) *
        ease(gutter > 0 ? 22 : 2.5);
      const field = mood.watch === "email" || mood.watch === "peek";
      const look = field
        ? { x: -0.9, y: 0.8 }
        : near
          ? {
              x: Math.max(-1, Math.min(1, (goal.x - 0.84) * 9)),
              y: Math.max(-1, Math.min(1, (goal.y - 0.11) * 9)),
            }
          : { x: 0, y: 0 };
      gaze.x += (look.x - gaze.x) * ease(6);
      gaze.y += (look.y - gaze.y) * ease(6);
      if (leaving) exit += Math.min(elapsed, 0.3) / 1.25;
      const run = Math.min(exit, 1);
      const push = run * run * (3 - 2 * run);

      const ratio = canvas.width / canvas.clientWidth;
      gl.viewport(0, 0, canvas.width, canvas.height);
      gl.uniform2f(where("size"), canvas.width, canvas.height);
      gl.uniform4f(
        where("frame"),
        frame.x * ratio,
        frame.y * ratio,
        frame.w * ratio,
        0,
      );
      gl.uniform2f(where("light"), light.x, light.y);
      gl.uniform2f(where("drift"), drift.x, drift.y);
      gl.uniform2f(where("gaze"), gaze.x, gaze.y);
      gl.uniform1f(where("time"), time);
      gl.uniform1f(where("glow"), level.glow);
      gl.uniform1f(where("door"), level.door);
      gl.uniform1f(where("eyes"), level.eyes);
      // The doorway drifts to the middle of the screen while it grows.
      const middle = {
        x: (canvas.clientWidth / 2 - frame.x) / frame.w,
        y: (canvas.clientHeight / 2 - frame.y) / frame.w,
      };
      gl.uniform2f(
        where("aim"),
        mouth.x + (middle.x - mouth.x) * push,
        mouth.y + (middle.y - mouth.y) * push,
      );
      gl.uniform1f(where("zoom"), Math.pow(14, push));
      gl.uniform1f(where("burst"), Math.max(0, run - 0.55) * 1.9);
      const rings = new Float32Array(12);
      ripples.forEach((r, i) => {
        if (r.age >= 0) r.age += dt;
        rings.set([r.x, r.y, r.age], i * 3);
      });
      gl.uniform3fv(where("ripples"), rings);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      words.forEach((word, i) => {
        const d = Math.hypot(goal.x - whispers[i].x, goal.y - whispers[i].y);
        word.style.opacity =
          pointer && !leaving && !still.matches
            ? String(Math.max(0, Math.min(1, 1.6 - d * 17)))
            : "0";
      });
      root.style.opacity = String(1 - Math.max(0, exit - 1) * 2.2);
      if (exit > 1.45) finish();
    }
    function tick(at: number) {
      request = 0;
      if (!scene || document.hidden) {
        previous = 0;
        return;
      }
      const elapsed = previous ? (at - previous) / 1000 : 0;
      previous = at;
      draw(Math.min(elapsed, 0.05), elapsed);
      // Lower the resolution on slow devices, then draw only on demand.
      slow = elapsed > 0.045 ? slow + 1 : Math.max(0, slow - 1);
      if (slow > 8 && !now.current.leaving) {
        slow = 0;
        if (scale > 0.5) {
          scale /= 2;
          layout();
        } else frozen = true;
      }
      if (!gone && !still.matches && (!frozen || now.current.leaving)) ask();
      else previous = 0;
    }
    function ask() {
      if (!request && scene) request = requestAnimationFrame(tick);
    }
    function spot(event: MouseEvent) {
      const box = root.getBoundingClientRect();
      return {
        x: (event.clientX - box.left - frame.x) / frame.w,
        y: (event.clientY - box.top - frame.y) / frame.w,
      };
    }
    function atDoor({ x, y }: { x: number; y: number }) {
      return Math.abs(x - mouth.x) < 0.045 && Math.abs(y - mouth.y) < 0.065;
    }
    function point(event: PointerEvent) {
      const at = spot(event);
      root.classList.toggle("at-door", atDoor(at));
      if (still.matches) return;
      pointer = at;
      clearTimeout(rest);
      // A finger leaves the light where it touched, then the lantern takes it back.
      if (event.pointerType === "touch")
        rest = window.setTimeout(() => (pointer = null), 3500);
      ask();
    }
    function press(event: PointerEvent) {
      point(event);
      const at = spot(event);
      if (at.y > 0.4 && !still.matches) {
        ripples.unshift({ ...at, age: 0 });
        ripples.pop();
      }
    }
    function knock(event: MouseEvent) {
      if (atDoor(spot(event))) now.current.onKnock();
    }
    function away() {
      pointer = null;
    }
    function lost(event: Event) {
      event.preventDefault();
      scene = null;
      canvas.classList.remove("ready");
      if (now.current.leaving) finish();
    }

    wake.current = () => {
      // Without the scene, or with reduced motion, the door opens at once.
      if (now.current.leaving && (!scene || still.matches)) return finish();
      // Never keep the curtain over the hall, not even on a stalled tab.
      if (now.current.leaving && !late) late = window.setTimeout(finish, 3000);
      ask();
    };
    layout();
    let active = true;
    const depth = new Image();
    depth.src = relief;
    Promise.all([poster.decode(), depth.decode()])
      .then(() => {
        if (!active) return;
        scene = start(canvas);
        if (!scene) return;
        scene.texture(0, "art", poster);
        scene.texture(1, "relief", depth);
        draw(0);
        canvas.classList.add("ready");
        ask();
      })
      .catch(() => {
        /* The painting stays as it is. */
      });
    const size = new ResizeObserver(layout);
    size.observe(root);
    addEventListener("pointermove", point, { passive: true });
    document.documentElement.addEventListener("pointerleave", away);
    root.addEventListener("pointerdown", press);
    root.addEventListener("click", knock);
    document.addEventListener("visibilitychange", ask);
    still.addEventListener("change", ask);
    canvas.addEventListener("webglcontextlost", lost);
    return () => {
      active = false;
      cancelAnimationFrame(request);
      clearTimeout(rest);
      clearTimeout(late);
      size.disconnect();
      document.documentElement.removeEventListener("pointerleave", away);
      removeEventListener("pointermove", point);
      document.removeEventListener("visibilitychange", ask);
      still.removeEventListener("change", ask);
      canvas.removeEventListener("webglcontextlost", lost);
      scene?.gl.getExtension("WEBGL_lose_context")?.loseContext();
    };
  }, []);

  return (
    <div
      ref={stage}
      className={leaving ? "threshold leaving" : "threshold"}
      aria-hidden="true"
    >
      <img src={art} alt="" />
      <canvas />
      {whispers.map((w) => (
        <span className="whisper" key={w.text}>
          {w.open && mood.ready === 1 ? w.open : w.text}
        </span>
      ))}
    </div>
  );
}
