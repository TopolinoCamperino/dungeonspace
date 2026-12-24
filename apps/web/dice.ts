import {
  centre,
  cross,
  dot,
  minus,
  solid,
  unit,
  type Vector,
} from "../../packages/domain/solids";
import { calm } from "./graphics";

type Matrix = [Vector, Vector, Vector];
type Die = {
  sides: number;
  value: number;
  kept: boolean;
  size: number;
  from: { x: number; y: number };
  to: { x: number; y: number };
  axis: Vector;
  spin: number;
  rest: Matrix;
  labels: number[];
  delay: number;
};
type Spark = { x: number; y: number; vx: number; vy: number; life: number };
export type Throw = {
  sides: number;
  dice: number[];
  total: number;
  bonus: number;
  /** The one that counts, when the throw has advantage or disadvantage. */
  kept?: number;
  at?: { x: number; y: number };
};

const ROLL = 1.25,
  HOLD = 2.1,
  FADE = 0.35;

const apply = (m: Matrix, v: Vector): Vector => [
  dot(m[0], v),
  dot(m[1], v),
  dot(m[2], v),
];
function around(axis: Vector, angle: number): Matrix {
  const [x, y, z] = axis,
    c = Math.cos(angle),
    s = Math.sin(angle),
    t = 1 - c;
  return [
    [t * x * x + c, t * x * y - s * z, t * x * z + s * y],
    [t * x * y + s * z, t * y * y + c, t * y * z - s * x],
    [t * x * z - s * y, t * y * z + s * x, t * z * z + c],
  ];
}

/** Turns the chosen face towards the player, with its number upright. */
function settle(sides: number, face: number): Matrix {
  const { corners, faces } = solid(sides);
  const points = faces[face].map((i) => corners[i]);
  const z = unit(centre(points));
  const up = unit(minus(points[0], centre(points)));
  const x = unit(cross(up, z));
  return [x, cross(z, x), z];
}

let halt = () => {};

/** Throws the dice over the page. Only a picture: the chat has the result. */
export function throwDice(cast: Throw, page = document) {
  // A sheet can live in a window of its own.
  const view = page.defaultView;
  if (!view || calm() || page.hidden) return;
  halt();
  const sheet = page.createElement("canvas");
  sheet.className = "dice-throw";
  sheet.setAttribute("aria-hidden", "true");
  page.body.append(sheet);
  // Above an open dialog too, such as the character sheet.
  if ("showPopover" in sheet) {
    sheet.popover = "manual";
    sheet.showPopover();
  }
  const pen = sheet.getContext("2d")!;
  const ratio = Math.min(view.devicePixelRatio, 2);
  const width = view.innerWidth,
    height = view.innerHeight;
  sheet.width = width * ratio;
  sheet.height = height * ratio;
  const target = cast.at ?? { x: width / 2, y: height * 0.46 };
  const shown = cast.dice.slice(0, 8);
  const size = Math.max(38, Math.min(74, 130 / Math.sqrt(shown.length)));
  let lucky = true;
  const dice: Die[] = shown.map((value, i) => {
    const { faces } = solid(cast.sides);
    const face = Math.floor(Math.random() * faces.length);
    const spot = i - (shown.length - 1) / 2;
    const angle = Math.random() * Math.PI * 2;
    const counts = lucky && (cast.kept === undefined || cast.kept === value);
    if (counts && cast.kept !== undefined) lucky = false;
    return {
      sides: cast.sides,
      value,
      kept: counts,
      size,
      from: {
        x: width * (0.72 + Math.random() * 0.3),
        y: height + size * 2,
      },
      to: {
        x: target.x + spot * size * 2.3 + (Math.random() - 0.5) * 14,
        y: target.y + (Math.random() - 0.5) * size * 0.6,
      },
      axis: unit([Math.cos(angle), Math.sin(angle), 0.35]),
      spin: 13 + Math.random() * 6,
      rest: settle(cast.sides, face),
      labels: faces.map((_, n) =>
        n === face
          ? value
          : ((value + n + (n >= face ? 0 : 1)) % cast.sides) + 1,
      ),
      delay: i * 0.07,
    };
  });
  const landing = ROLL + (dice.length - 1) * 0.07;
  const best = cast.sides === 20 && dice.some((d) => d.kept && d.value === 20);
  const worst = cast.sides === 20 && dice.some((d) => d.kept && d.value === 1);
  let sparks: Spark[] = [];
  let burst = false,
    begun = 0,
    last = 0;

  function drawDie(die: Die, time: number) {
    const t = Math.min(1, Math.max(0, (time - die.delay) / ROLL));
    const ease = 1 - (1 - t) ** 3;
    const x = die.from.x + (die.to.x - die.from.x) * ease,
      ground = die.from.y + (die.to.y - die.from.y) * ease;
    // Three bounces, each lower than the one before.
    const high = Math.abs(Math.cos(t * Math.PI * 2.5)) * (1 - t) ** 1.6;
    const y = ground - high * height * 0.32;
    const turn = around(die.axis, die.spin * (1 - t) ** 2);
    const { corners, faces } = solid(die.sides);
    const placed = corners.map((c) => apply(turn, apply(die.rest, c)));
    const radius = die.size * (1 + high * 0.35);

    pen.globalAlpha = 0.5 * (1 - high * 0.8);
    pen.fillStyle = "#050308";
    pen.beginPath();
    pen.ellipse(
      x + 6,
      ground + die.size * 0.86,
      radius,
      radius * 0.26,
      0,
      0,
      7,
    );
    pen.fill();
    pen.globalAlpha = die.kept || t < 1 ? 1 : 0.45;

    faces.forEach((face, n) => {
      const points = face.map((i) => placed[i]);
      const middle = centre(points),
        normal = unit(middle);
      if (normal[2] <= 0.02) return;
      const at = (p: Vector) => [x + p[0] * radius, y - p[1] * radius] as const;
      const light = Math.max(0, dot(normal, unit([-0.45, 0.65, 0.62])));
      pen.beginPath();
      points.forEach((p) => pen.lineTo(...at(p)));
      pen.closePath();
      const tone = 24 + light * 62;
      pen.fillStyle = `rgb(${tone + 8} ${tone * 0.82} ${tone * 1.32})`;
      pen.fill();
      // Darker faces are cut more thickly, as on a copper plate.
      pen.save();
      pen.clip();
      pen.strokeStyle = "#0b0812";
      pen.lineWidth = 1;
      pen.beginPath();
      const gap = 3 + light * 9;
      for (let k = -radius * 2; k < radius * 2; k += gap) {
        pen.moveTo(x + k, y - radius);
        pen.lineTo(x + k + radius * 0.9, y + radius);
      }
      pen.globalAlpha *= 0.55;
      pen.stroke();
      pen.restore();
      pen.strokeStyle = "#cbbcdc";
      pen.lineWidth = 1.6;
      pen.lineJoin = "round";
      pen.beginPath();
      points.forEach((p) => pen.lineTo(...at(p)));
      pen.closePath();
      pen.stroke();
      // The number lies on the face and turns with it.
      const up = unit(minus(points[0], middle));
      const right = cross(up, normal);
      const [cx, cy] = at(middle);
      pen.save();
      pen.transform(right[0], -right[1], -up[0], up[1], cx, cy);
      const label = String(die.labels[n]);
      const room = Math.hypot(...minus(points[0], middle)) * radius;
      pen.font = `${room * (label.length > 2 ? 0.62 : 0.86)}px "Grenze Gotisch", serif`;
      pen.textAlign = "center";
      pen.textBaseline = "middle";
      pen.fillStyle =
        t === 1 && normal[2] > 0.99
          ? best
            ? "#ffe9b0"
            : worst
              ? "#ff9b80"
              : "#ffd98a"
          : "#a48a5a";
      pen.fillText(label, 0, room * 0.06);
      pen.restore();
    });
    pen.globalAlpha = 1;
  }

  function frame(now: number) {
    begun ||= now;
    const time = (now - begun) / 1000,
      step = Math.min(0.05, last ? time - last : 0);
    last = time;
    pen.setTransform(ratio, 0, 0, ratio, 0, 0);
    pen.clearRect(0, 0, width, height);
    const end = landing + HOLD;
    if (time > end + FADE) {
      sheet.remove();
      return;
    }
    sheet.style.opacity = String(1 - Math.max(0, (time - end) / FADE));
    const after = time - landing;
    if (after > 0) {
      const glow = pen.createRadialGradient(
        target.x,
        target.y,
        0,
        target.x,
        target.y,
        size * 4.4,
      );
      const warm = worst ? "164,50,30" : "239,184,80";
      glow.addColorStop(
        0,
        `rgba(${warm},${Math.min(0.34, after * 1.4) * (best ? 1.7 : 1)})`,
      );
      glow.addColorStop(1, `rgba(${warm},0)`);
      pen.fillStyle = glow;
      pen.fillRect(0, 0, width, height);
    }
    for (const die of dice) drawDie(die, time);
    if (after > 0) {
      if (!burst) {
        burst = true;
        const count = best ? 90 : worst ? 34 : 16;
        sparks = Array.from({ length: count }, () => {
          const angle = Math.random() * Math.PI * 2,
            speed = (best ? 420 : 170) * (0.3 + Math.random());
          return {
            x: target.x,
            y: target.y + size * 0.5,
            vx: Math.cos(angle) * speed,
            vy: Math.sin(angle) * speed * 0.7 - (worst ? 0 : 120),
            life: 0.5 + Math.random() * (best ? 1.2 : 0.6),
          };
        });
      }
      for (const spark of sparks) {
        spark.life -= step;
        if (spark.life <= 0) continue;
        spark.vy += 520 * step;
        spark.x += spark.vx * step;
        spark.y += spark.vy * step;
        pen.globalAlpha = Math.min(1, spark.life * 2);
        pen.fillStyle = worst ? "#c2563a" : "#ffd98a";
        pen.fillRect(spark.x, spark.y, 3, 3);
      }
      pen.globalAlpha = Math.min(1, after * 5);
      const pop = 1 + Math.max(0, 0.22 - after) * 2.6;
      pen.textAlign = "center";
      pen.textBaseline = "alphabetic";
      pen.lineJoin = "round";
      pen.strokeStyle = "#0e0b13";
      pen.lineWidth = 9;
      const write = (text: string, y: number, px: number, tint: string) => {
        pen.font = `${px}px "Grenze Gotisch", serif`;
        pen.strokeText(text, target.x, y);
        pen.fillStyle = tint;
        pen.fillText(text, target.x, y);
      };
      write(
        String(cast.total),
        target.y + size * 1.45 + 62 * pop,
        92 * pop,
        best ? "#ffe9b0" : worst ? "#ffb29a" : "#efb850",
      );
      const caption = best
        ? "Venti naturale"
        : worst
          ? "Uno naturale"
          : cast.bonus
            ? `${cast.total - cast.bonus} ${cast.bonus < 0 ? "−" : "+"} ${Math.abs(cast.bonus)}`
            : "";
      if (caption) write(caption, target.y + size * 1.45 + 98, 26, "#e6dccb");
      pen.globalAlpha = 1;
    }
    request = view!.requestAnimationFrame(frame);
  }
  let request = view.requestAnimationFrame(frame);
  halt = () => {
    view.cancelAnimationFrame(request);
    sheet.remove();
  };
}

/** Shows a roll read from the chat, if its text says which dice it used. */
export function replay(
  content: string,
  result: { dice: number[]; bonus: number; total: number },
  at?: { x: number; y: number },
) {
  const sides = Number(/^\/r \d+d(\d+)/.exec(content)?.[1]);
  if (![4, 6, 8, 10, 12, 20, 100].includes(sides) || !result.dice.length)
    return;
  const kept = result.total - result.bonus;
  const sum = result.dice.reduce((a, b) => a + b, 0);
  throwDice({
    sides,
    ...result,
    // With advantage two dice fall and only one is read.
    kept: result.dice.length > 1 && sum !== kept ? kept : undefined,
    at,
  });
}
