import {
  AdditiveBlending,
  BoxGeometry,
  BufferGeometry,
  CanvasTexture,
  CatmullRomCurve3,
  CircleGeometry,
  Color,
  CylinderGeometry,
  DepthTexture,
  ExtrudeGeometry,
  Float32BufferAttribute,
  FogExp2,
  Group,
  HalfFloatType,
  HemisphereLight,
  LatheGeometry,
  type Material,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  type Object3D,
  OrthographicCamera,
  Path,
  PerspectiveCamera,
  PlaneGeometry,
  PointLight,
  Points,
  PointsMaterial,
  RepeatWrapping,
  Scene,
  ShaderMaterial,
  Shape,
  SphereGeometry,
  Sprite,
  SpriteMaterial,
  TorusGeometry,
  TubeGeometry,
  Vector2,
  Vector3,
  WebGLRenderer,
  WebGLRenderTarget,
} from "three";

// An octagonal crypt with three doors. The visitor stands in the middle and
// turns; every door is one way to sign in. Units are metres.
const RADIUS = 9;
const TURN = Math.PI / 4;
const BACK = 2.5;
const HALF = 1.7;
const SPRING = 2.7;
const TOP = 4.9;
const DEEP = 15; // length of the passage behind each door
const SILL = 0.32; // top of the steps, where the passage begins
const EYE = 2.62;

/** Everything the page tells the scene. Doors are numbered from the left. */
export type Mood = {
  door: 0 | 1 | 2;
  // A password is being written out of sight: the guardians turn away.
  secret: boolean;
  // The two flames held by the guardians.
  first: boolean;
  second: boolean;
  busy: boolean;
  refused: number;
};

function dice(seed: number) {
  return () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  };
}

type Kind = "rock" | "blocks" | "wood";
/** Draws a tileable surface used both as colour and as relief. */
function surface(kind: Kind) {
  const size = 512;
  const random = dice(kind.length * 977);
  const grids = [8, 16, 32, 64, 128].map((n) => ({
    n,
    v: Float32Array.from({ length: n * n }, random),
  }));
  const noise = (x: number, y: number, k: number) => {
    const { n, v } = grids[k];
    const X = (x / size) * n,
      Y = (y / size) * n;
    const i = Math.floor(X),
      j = Math.floor(Y);
    const s = (t: number) => t * t * (3 - 2 * t);
    const u = s(X - i),
      w = s(Y - j);
    const at = (a: number, b: number) =>
      v[(((b % n) + n) % n) * n + (((a % n) + n) % n)];
    return (
      (at(i, j) * (1 - u) + at(i + 1, j) * u) * (1 - w) +
      (at(i, j + 1) * (1 - u) + at(i + 1, j + 1) * u) * w
    );
  };
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = size;
  const context = canvas.getContext("2d")!;
  const image = context.createImageData(size, size);
  for (let y = 0; y < size; y++)
    for (let x = 0; x < size; x++) {
      let value: number;
      if (kind === "wood") {
        const plank = x % 128;
        const grain =
          noise(x * 4, y * 0.25, 3) * 0.5 + noise(x * 2, y * 0.5, 4) * 0.3;
        value = 0.3 + grain * 0.75 + noise(x, y, 1) * 0.15;
        if (plank < 5 || plank > 124) value *= 0.25;
      } else {
        const broad = noise(x, y, 0) * 0.35 + noise(x, y, 1) * 0.25;
        const fine = noise(x, y, 3) * 0.22 + noise(x, y, 4) * 0.18;
        // Veins: thin dark strokes where one octave crosses its middle.
        const vein = Math.min(1, Math.abs(noise(x, y, 2) - 0.5) * 14);
        value = (broad + fine) * (0.72 + 0.28 * vein) + 0.14;
        if (kind === "blocks") {
          const row = Math.floor(y / 128);
          const wobble = (noise(x, y, 2) - 0.5) * 12;
          const a = (y + wobble + size) % 128;
          const b = (x + wobble + (row % 2) * 128 + size) % 256;
          const gap = Math.min(a, 128 - a, b, 256 - b);
          value *= 0.18 + 0.82 * Math.min(1, gap / 9);
        }
      }
      const c = Math.max(0, Math.min(255, value * 255));
      image.data.set([c, c, c, 255], (y * size + x) * 4);
    }
  context.putImageData(image, 0, 0);
  const texture = new CanvasTexture(canvas);
  texture.wrapS = texture.wrapT = RepeatWrapping;
  texture.anisotropy = 4;
  return texture;
}

/** Soft shapes for flames and mist. */
function soft(flame: boolean) {
  const canvas = document.createElement("canvas");
  canvas.width = 64;
  canvas.height = 128;
  const c = canvas.getContext("2d")!;
  if (flame) {
    c.filter = "blur(5px)";
    for (const [w, h, fill] of [
      [19, 88, "#c4541d"],
      [13, 64, "#ffb84a"],
      [7, 38, "#fff3c4"],
    ] as const) {
      c.fillStyle = fill;
      c.beginPath();
      c.moveTo(32, 116 - h);
      c.bezierCurveTo(32 + w * 0.5, 116 - h * 0.55, 32 + w * 1.4, 116, 32, 116);
      c.bezierCurveTo(
        32 - w * 1.4,
        116,
        32 - w * 0.5,
        116 - h * 0.55,
        32,
        116 - h,
      );
      c.fill();
    }
  } else {
    c.scale(1, 2);
    const g = c.createRadialGradient(32, 32, 0, 32, 32, 32);
    g.addColorStop(0, "#fff8");
    g.addColorStop(0.5, "#fff3");
    g.addColorStop(1, "#fff0");
    c.fillStyle = g;
    c.fillRect(0, 0, 64, 64);
  }
  return new CanvasTexture(canvas);
}

/** The pointed arch, grown by `by` on every side. */
function arch<T extends Path>(path: T, by = 0, floor = 0) {
  const w = HALF + by;
  path.moveTo(-w, floor);
  path.lineTo(-w, SPRING);
  path.quadraticCurveTo(-w, TOP - 1 + by, 0, TOP + by * 1.25);
  path.quadraticCurveTo(w, TOP - 1 + by, w, SPRING);
  path.lineTo(w, floor);
  path.closePath();
  return path;
}

const post = {
  vertexShader: `varying vec2 at;
void main() { at = uv; gl_Position = vec4(position.xy, 0., 1.); }`,
  // Turns the lit scene into an engraving: a night ramp, a lamp ramp, strokes.
  fragmentShader: `varying vec2 at;
uniform sampler2D picture, depth;
uniform vec2 size;
uniform float dot_, burst;
float hash(vec2 p) {
  p = fract(p * vec2(123.34, 456.21));
  p += dot(p, p + 45.32);
  return fract(p.x * p.y);
}
float noise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3. - 2. * f);
  return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x),
             mix(hash(i + vec2(0, 1)), hash(i + 1.), f.x), f.y);
}
float far(vec2 p) {
  float z = texture2D(depth, p).r;
  return .1 * 40. / (40. - z * 39.9);
}
vec3 ramp(float t, vec3 a, vec3 b, vec3 c, vec3 d) {
  return t < .33 ? mix(a, b, t / .33) : t < .66 ? mix(b, c, (t - .33) / .33)
       : mix(c, d, min((t - .66) / .34, 1.));
}
void main() {
  vec2 e = 1.2 * dot_ / size;
  vec3 c = texture2D(picture, at).rgb;
  float l = dot(c, vec3(.35, .45, .2));
  float tone = pow(1. - exp(-l * 2.9), 1.4);
  // Contours, as a burin would cut them.
  float z = far(at);
  float bend = abs(far(at + vec2(e.x, 0.)) + far(at - vec2(e.x, 0.)) - 2. * z)
             + abs(far(at + vec2(0., e.y)) + far(at - vec2(0., e.y)) - 2. * z);
  float line = smoothstep(.10, .5, bend / z * 6.);
  // Strokes follow two crossed directions and thin out in the light.
  vec2 p = at * size / dot_;
  float wander = noise(p * .035) * 9.;
  float one = .5 + .5 * sin((p.x * .62 + p.y * .9) * 1.55 + wander);
  float two = .5 + .5 * sin((p.x * .9 - p.y * .55) * 1.55 - wander);
  float grain = hash(floor(p) + 3.);
  float cut = one * .55 + two * .2 + grain * .45 - .6;
  tone += cut * .36 * smoothstep(.02, .22, tone) * (1. - tone * .75);
  tone += line * (.05 + tone * .35);
  float warm = clamp((c.r - c.b * 1.15) / (l + .02) * .8, 0., 1.);
  tone = clamp(tone, 0., 1.);
  vec3 night = ramp(tone, vec3(.055, .043, .075), vec3(.23, .17, .31), vec3(.60, .52, .69), vec3(.93, .88, .82));
  vec3 lamp = ramp(tone, vec3(.055, .043, .075), vec3(.40, .20, .17), vec3(.90, .62, .28), vec3(1., .91, .68));
  vec3 ink = mix(night, lamp, warm);
  float vignette = smoothstep(1.25, .35, length((at - .5) * vec2(1.15, 1.)));
  ink = mix(vec3(.055, .043, .075), ink, .35 + .65 * vignette);
  gl_FragColor = vec4(mix(ink, vec3(.99, .84, .52), burst), 1.);
}`,
};

export function createChamber(
  canvas: HTMLCanvasElement,
  context: WebGL2RenderingContext,
) {
  const renderer = new WebGLRenderer({ canvas, context });
  renderer.shadowMap.enabled = true;
  const scene = new Scene();
  scene.background = new Color("#08060c");
  scene.fog = new FogExp2("#0b0810", 0.035);
  const camera = new PerspectiveCamera(30, 1, 0.1, 40);
  const random = dice(41);
  const between = (a: number, b: number) => a + (b - a) * random();

  const rock = surface("rock"),
    blocks = surface("blocks"),
    planks = surface("wood");
  const flameShape = soft(true),
    mistShape = soft(false);
  const tiled = (map: CanvasTexture, times: number) => {
    const copy = map.clone();
    copy.repeat.set(times, times);
    copy.needsUpdate = true;
    return copy;
  };
  const stuff = (
    map: CanvasTexture,
    times: number,
    color: string,
    bumpScale: number,
    metalness = 0,
  ) => {
    const texture = tiled(map, times);
    return new MeshStandardMaterial({
      map: texture,
      bumpMap: texture,
      bumpScale,
      color,
      metalness,
      roughness: metalness ? 0.5 : 0.92,
    });
  };
  // Extruded shapes carry coordinates in metres, solids go from 0 to 1.
  const wall = stuff(blocks, 0.27, "#b9adca", 9);
  const frame = stuff(rock, 0.45, "#d8cfe2", 9);
  const wood = stuff(planks, 0.42, "#a88f86", 8);
  const iron = stuff(rock, 1, "#8d86a0", 3, 0.55);
  const stone = stuff(rock, 2, "#cfc4da", 8);
  const cloth = stuff(rock, 2, "#a89bbb", 6);
  const ground = stuff(blocks, 6, "#a79bb8", 9);
  // Worn flagstones, damp enough to carry the light towards the visitor.
  const flags = stuff(blocks, 0.36, "#c4b6d2", 7);
  flags.roughness = 0.5;
  const wax = new MeshStandardMaterial({ color: "#d9cdb8", roughness: 0.7 });
  const abyss = new MeshBasicMaterial({ color: "#050307", fog: false });

  function put(
    parent: Object3D,
    geometry: BufferGeometry,
    material: Material,
    x = 0,
    y = 0,
    z = 0,
  ) {
    const mesh = new Mesh(geometry, material);
    mesh.position.set(x, y, z);
    mesh.castShadow = mesh.receiveShadow = true;
    parent.add(mesh);
    return mesh;
  }
  const solid = (shape: Shape, depth: number, bevel = 0.05) =>
    new ExtrudeGeometry(shape, {
      depth,
      curveSegments: 14,
      bevelEnabled: bevel > 0,
      bevelSize: bevel,
      bevelThickness: bevel,
      bevelSegments: 2,
    });
  function glow(
    parent: Object3D,
    x: number,
    y: number,
    z: number,
    size: number,
  ) {
    const sprite = new Sprite(
      new SpriteMaterial({
        map: flameShape,
        blending: AdditiveBlending,
        depthWrite: false,
        color: new Color(2.2, 1.5, 0.8),
        fog: false,
      }),
    );
    sprite.center.set(0.5, 0.1);
    sprite.position.set(x, y, z);
    sprite.scale.set(size * 0.5, size, 1);
    sprite.userData.size = size;
    parent.add(sprite);
    return sprite;
  }

  // Floor, with a ring that ties the three doors together.
  const floor = put(scene, new CircleGeometry(13, 48), ground);
  floor.rotation.x = -Math.PI / 2;
  for (const [r, w] of [
    [5.6, 0.05],
    [5.1, 0.035],
    [2.6, 0.04],
  ]) {
    const ring = put(scene, new TorusGeometry(r, w, 5, 72), iron, 0, 0.02);
    ring.rotation.x = Math.PI / 2;
  }

  type Door = {
    open: (amount: number) => void;
    knock: Group;
    beyond: MeshBasicMaterial;
    seams: MeshBasicMaterial;
    bars: Mesh[];
    candles: [Sprite[], Sprite[]];
  };
  const doors: Door[] = [];
  const side = 2 * RADIUS * Math.tan(TURN / 2) + 0.1;

  function facet(angle: number) {
    const group = new Group();
    group.position.set(Math.sin(angle) * RADIUS, 0, -Math.cos(angle) * RADIUS);
    group.rotation.y = -angle;
    scene.add(group);
    return group;
  }
  /** A tube that thins out towards its tip. */
  function branch(points: Vector3[], thick: number) {
    const curve = new CatmullRomCurve3(points);
    const tube = new TubeGeometry(curve, 18, 1, 6);
    const at = tube.attributes.position;
    for (let v = 0; v < at.count; v++) {
      const t = Math.floor(v / 7) / 18;
      const c = curve.getPointAt(t);
      const r = thick * (1.05 - t);
      at.setXYZ(
        v,
        c.x + (at.getX(v) - c.x) * r,
        c.y + (at.getY(v) - c.y) * r,
        c.z + (at.getZ(v) - c.z) * r,
      );
    }
    return tube;
  }
  function roots(group: Group, count: number) {
    for (let i = 0; i < count; i++) {
      let x = between(-side / 2, side / 2),
        y = between(6.6, 8);
      const points: Vector3[] = [];
      const length = between(1.6, 4.6) * (Math.abs(x) < 1.9 ? 0.55 : 1);
      for (let k = 0; k < 6; k++) {
        points.push(new Vector3(x, y, between(0.12, 0.42)));
        x += between(-0.28, 0.28);
        y -= length / 5;
      }
      put(group, branch(points, between(0.03, 0.1)), stone);
    }
  }

  function doorway(index: number) {
    const group = facet((index - 1) * TURN);
    const around = new Shape();
    around.moveTo(-side / 2, 0);
    around.lineTo(-side / 2, 9);
    around.lineTo(side / 2, 9);
    around.lineTo(side / 2, 0);
    around.closePath();
    around.holes.push(arch(new Path()));
    put(group, solid(around, 0.7, 0), wall, 0, 0, -0.7);
    // Three recessed orders of stone around the opening.
    for (const [by, thick, z] of [
      [0.62, 0.26, 0],
      [0.38, 0.2, 0.2],
      [0.18, 0.16, 0.34],
    ]) {
      const ring = arch(new Shape(), by);
      ring.holes.push(arch(new Path(), by - thick));
      put(group, solid(ring, 0.16), frame, 0, 0, z);
    }
    // Voussoirs, so that the arch reads as built by hand.
    const line = arch(new Path(), 0.6).getSpacedPoints(64);
    const middle = new Vector2(0, 2.2);
    for (let k = 1; k < line.length - 1; k++) {
      const at = line[k];
      if (at.y < 0.7 || k % 2) continue;
      const along = line[k + 1]
        .clone()
        .sub(line[k - 1])
        .angle();
      const block = put(
        group,
        new BoxGeometry(0.4, between(0.34, 0.52), between(0.2, 0.34)),
        stone,
        at.x,
        at.y,
        0.1,
      );
      block.rotation.z = along + between(-0.05, 0.05);
      block.position.addScaledVector(
        new Vector3(at.x - middle.x, at.y - middle.y, 0).normalize(),
        between(-0.04, 0.06),
      );
    }
    const key = put(
      group,
      new BoxGeometry(0.5, 1.1, 0.5),
      stone,
      0,
      TOP + 0.75,
      0.25,
    );
    key.rotation.y = Math.PI / 4;
    for (let i = 0; i < 3; i++)
      put(
        group,
        new BoxGeometry(5 - i * 0.5, 0.16, 0.55),
        stone,
        0,
        0.08 + i * 0.16 - 0.16,
        1.35 - i * 0.42,
      );

    // The way beyond: a passage of arches that ends in light.
    const beyond = new MeshBasicMaterial({ color: "#000", fog: false });
    const back = put(group, new PlaneGeometry(8, 9), beyond, 0, 3, -DEEP);
    back.castShadow = false;
    for (let i = 0; i < 9; i++) {
      const rib = arch(new Shape(), 1.2);
      rib.holes.push(arch(new Path(), -0.12 - i * 0.02));
      put(group, solid(rib, 0.35, 0), frame, 0, 0, -1.9 - i * 1.45);
    }
    // Its floor continues the top step, between a vault and two walls.
    const vault = arch(new Shape(), 0.3);
    vault.holes.push(arch(new Path(), 0.06));
    put(group, solid(vault, DEEP - 0.7, 0), wall, 0, 0, -DEEP);
    const slabs = new PlaneGeometry(2 * HALF + 0.2, DEEP + 0.4);
    const uv = slabs.attributes.uv;
    for (let v = 0; v < uv.count; v++)
      uv.setXY(v, uv.getX(v) * 3.6, uv.getY(v) * (DEEP + 0.4));
    const path = put(group, slabs, flags, 0, SILL, 0.4 - (DEEP + 0.4) / 2);
    path.rotation.x = -Math.PI / 2;
    const seams = new MeshBasicMaterial({ color: "#000", fog: false });

    const knock = new Group();
    group.add(knock);
    const bars: Mesh[] = [];
    let open: Door["open"];
    if (index === 1) {
      // The great door: two leaves, straps, studs, rings and two bars.
      put(
        knock,
        new BoxGeometry(0.05, TOP - 0.3, 0.02),
        seams,
        0,
        TOP / 2,
        0.015,
      );
      const leaves = [-1, 1].map((s) => {
        const hinge = new Group();
        hinge.position.set(s * HALF, 0, -0.2);
        knock.add(hinge);
        const half = new Shape();
        half.moveTo(0, SILL + 0.02);
        half.lineTo(0, SPRING);
        half.quadraticCurveTo(0, TOP - 1, -s * (HALF - 0.025), TOP);
        half.lineTo(-s * (HALF - 0.025), SILL + 0.02);
        half.closePath();
        put(hinge, solid(half, 0.16, 0.012), wood);
        for (const y of [0.5, 1.75, 3.1]) {
          put(hinge, new BoxGeometry(1.5, 0.15, 0.06), iron, -s * 0.78, y, 0.2);
          for (let k = 0; k < 5; k++)
            put(
              hinge,
              new SphereGeometry(0.05, 8, 6),
              iron,
              -s * (0.16 + k * 0.32),
              y,
              0.24,
            );
        }
        const ring = put(
          hinge,
          new TorusGeometry(0.17, 0.03, 6, 20),
          iron,
          -s * 1.38,
          1.3,
          0.27,
        );
        put(hinge, new SphereGeometry(0.07, 8, 8), iron, -s * 1.38, 1.47, 0.24);
        ring.rotation.x = -0.15;
        return hinge;
      });
      for (const y of [0.72, 1.06]) {
        bars.push(
          put(knock, new BoxGeometry(3.5, 0.17, 0.15), wood, 0, y, 0.16),
        );
        for (const x of [-1.2, 1.2])
          put(knock, new BoxGeometry(0.13, 0.27, 0.24), iron, x, y, 0.13);
      }
      open = (t) => {
        leaves[0].rotation.y = t * 1.75;
        leaves[1].rotation.y = -t * 1.75;
        for (const bar of bars) bar.visible = t < 0.02;
        knock.children.forEach((c) => {
          if (c instanceof Mesh && !bars.includes(c)) c.visible = t < 0.02;
        });
      };
    } else if (index === 0) {
      // A portcullis, as in the mark: it rises for whoever comes first.
      const gate = new Group();
      knock.add(gate);
      for (let i = -4; i <= 4; i++) {
        const x = i * 0.38;
        const top = TOP - Math.abs(x) ** 1.7 * 0.75;
        put(
          gate,
          new BoxGeometry(0.1, top, 0.1),
          iron,
          x,
          top / 2 + 0.16,
          -0.3,
        );
        const tip = put(
          gate,
          new CylinderGeometry(0.075, 0.001, 0.26, 4),
          iron,
          x,
          0.13,
          -0.3,
        );
        tip.rotation.y = Math.PI / 4;
      }
      for (const y of [0.6, 1.35, 2.1, 2.85, 3.6])
        put(
          gate,
          new BoxGeometry(y > 3 ? 2.9 : 3.35, 0.09, 0.07),
          iron,
          0,
          y,
          -0.24,
        );
      open = (t) => (gate.position.y = SILL + t * 4.6);
    } else {
      // A slab with a slot for letters. It sinks into the floor.
      const slab = put(
        knock,
        solid(arch(new Shape(), -0.03), 0.22, 0.02),
        stone,
        0,
        0,
        -0.35,
      );
      const slot = put(
        knock,
        new BoxGeometry(1.2, 0.09, 0.04),
        seams,
        0,
        1.0,
        -0.09,
      );
      const lip = put(
        knock,
        new BoxGeometry(1.5, 0.3, 0.06),
        iron,
        0,
        1.0,
        -0.12,
      );
      const seal = put(
        knock,
        new CylinderGeometry(0.4, 0.44, 0.1, 24),
        new MeshStandardMaterial({ color: "#c26a24", roughness: 0.45 }),
        0,
        4.05,
        -0.08,
      );
      seal.rotation.x = Math.PI / 2;
      // Letters nobody came back for.
      const paper = new MeshStandardMaterial({
        color: "#cdbfa9",
        roughness: 1,
      });
      for (let i = 0; i < 16; i++) {
        const letter = put(
          group,
          new BoxGeometry(0.36, 0.015, 0.23),
          paper,
          between(-2, 2),
          0.03 + i * 0.004,
          between(1.7, 2.9),
        );
        letter.rotation.set(
          between(-0.1, 0.1),
          between(0, 6),
          between(-0.1, 0.1),
        );
      }
      open = (t) => {
        slab.position.y = -t * 5;
        lip.position.y = slot.position.y = 1.0 - t * 5;
        seal.position.y = 4.05 - t * 5;
      };
    }

    const candles = [-1, 1].map((s) => {
      const flames: Sprite[] = [];
      for (let i = 0; i < 5; i++) {
        const h = between(0.14, 0.5),
          x = s * between(1.75, 2.35),
          z = between(0.9, 1.5);
        put(
          group,
          new CylinderGeometry(0.055, 0.075, h, 8),
          wax,
          x,
          0.2 + h / 2,
          z,
        );
        flames.push(glow(group, x, 0.19 + h, z, between(0.26, 0.36)));
      }
      return flames;
    }) as [Sprite[], Sprite[]];
    roots(group, 9);
    doors.push({ open, knock, beyond, seams, bars, candles });
  }
  for (let i = 0; i < 3; i++) doorway(i);
  for (const angle of [-2 * TURN, 2 * TURN]) {
    const blank = facet(angle);
    put(blank, new PlaneGeometry(side, 9), wall, 0, 4.5, 0);
    roots(blank, 12);
  }

  // Four hooded guardians in the corners, each with a bowl for a flame.
  const guardians = [0, 1, 2, 3].map((i) => {
    const angle = (i - 1.5) * TURN;
    const group = new Group();
    group.position.set(Math.sin(angle) * 8.35, 0, -Math.cos(angle) * 8.35);
    group.rotation.y = -angle;
    scene.add(group);
    put(group, new CylinderGeometry(0.85, 1.05, 0.55, 8), stone, 0, 0.27, 0);
    const folds = (geometry: BufferGeometry, deep: number, fade: number) => {
      const at = geometry.attributes.position;
      for (let v = 0; v < at.count; v++) {
        const x = at.getX(v),
          y = at.getY(v),
          z = at.getZ(v);
        const a = Math.atan2(z, x);
        const w =
          1 +
          deep *
            Math.max(0, 1 - y / fade) *
            (Math.sin(a * 9 + y * 1.3 + i) + 0.6 * Math.sin(a * 17 - y * 2.1));
        at.setXYZ(v, x * w, y, z * w * 0.86);
      }
      geometry.computeVertexNormals();
      return geometry;
    };
    const profile = (points: number[][]) =>
      new LatheGeometry(
        points.map(([r, y]) => new Vector2(r, y)),
        44,
      );
    put(
      group,
      folds(
        profile([
          [0.88, 0],
          [0.76, 0.5],
          [0.66, 1.1],
          [0.6, 1.7],
          [0.63, 2.1],
          [0.6, 2.4],
          [0.4, 2.62],
          [0.2, 2.7],
        ]),
        0.13,
        3.4,
      ),
      cloth,
      0,
      0.5,
    );
    const head = new Group();
    head.position.set(0, 3.0, 0.05);
    group.add(head);
    // A monk's cowl, slumped backwards.
    const hood = profile([
      [0.52, -0.12],
      [0.47, 0.05],
      [0.45, 0.3],
      [0.42, 0.55],
      [0.34, 0.76],
      [0.2, 0.9],
      [0.001, 0.95],
    ]);
    const at = hood.attributes.position;
    for (let v = 0; v < at.count; v++)
      at.setZ(v, at.getZ(v) - 0.3 * Math.max(0, at.getY(v)) ** 2);
    hood.computeVertexNormals();
    put(head, hood, cloth);
    const hollow = put(
      head,
      new SphereGeometry(0.3, 20, 16),
      abyss,
      0,
      0.32,
      0.2,
    );
    hollow.scale.set(0.95, 1.25, 0.85);
    hollow.castShadow = false;
    // Antlers of dead wood grow through the cloth.
    for (const s of [-1, 1]) {
      const beam = [0, 1, 2, 3, 4].map(
        (k) =>
          new Vector3(
            s * (0.2 + 0.26 * k - 0.028 * k * k + between(-0.03, 0.03)),
            0.66 + 0.3 * k + between(-0.03, 0.03),
            -0.12 + 0.05 * k,
          ),
      );
      put(head, branch(beam, 0.062), stone);
      for (const [from, dx, dy] of [
        [1, 0.06, 0.5],
        [2, -0.1, 0.58],
        [2, 0.42, 0.22],
        [3, -0.08, 0.46],
      ]) {
        const a = beam[from];
        const tine = [
          a,
          new Vector3(a.x + s * dx * 0.7, a.y + dy * 0.45, a.z + 0.1),
          new Vector3(a.x + s * dx, a.y + dy, a.z + 0.12),
        ];
        put(head, branch(tine, 0.04), stone);
      }
    }
    const rim = put(
      head,
      new TorusGeometry(0.33, 0.055, 8, 28),
      cloth,
      0,
      0.32,
      0.29,
    );
    rim.scale.set(0.95, 1.28, 1);
    for (const s of [-1, 1]) {
      const sleeve = put(
        group,
        new CylinderGeometry(0.11, 0.24, 0.95, 10),
        cloth,
        s * 0.4,
        1.98,
        0.62,
      );
      sleeve.rotation.set(1.35, 0, s * 0.36);
    }
    put(
      group,
      profile([
        [0.05, 0],
        [0.24, 0.05],
        [0.4, 0.18],
        [0.46, 0.34],
        [0.42, 0.34],
        [0.3, 0.2],
        [0.001, 0.14],
      ]),
      iron,
      0,
      1.78,
      1.0,
    );
    const flame = glow(group, 0, 1.96, 1.0, 1.25);
    return { group, head, flame, level: 0 };
  });

  // Mist along the floor and dust in the light.
  const mist = Array.from({ length: 11 }, () => {
    const sprite = new Sprite(
      new SpriteMaterial({
        map: mistShape,
        color: "#6d5d88",
        opacity: 0.16,
        depthWrite: false,
      }),
    );
    const a = between(-1.3, 1.3),
      r = between(3.5, 7.6);
    sprite.position.set(Math.sin(a) * r, between(0.2, 0.7), -Math.cos(a) * r);
    sprite.scale.set(between(4, 7), between(1.1, 2), 1);
    sprite.userData.x = sprite.position.x;
    scene.add(sprite);
    return sprite;
  });
  const specks = new BufferGeometry();
  specks.setAttribute(
    "position",
    new Float32BufferAttribute(
      Array.from({ length: 160 }, () => {
        const a = between(-1.4, 1.4),
          r = between(2, 8);
        return [Math.sin(a) * r, between(0.2, 6), -Math.cos(a) * r];
      }).flat(),
      3,
    ),
  );
  const dust = new Points(
    specks,
    new PointsMaterial({
      color: "#efb850",
      size: 0.03,
      transparent: true,
      opacity: 0.7,
      blending: AdditiveBlending,
      depthWrite: false,
    }),
  );
  scene.add(dust);

  // The number of lights never changes, or every material would recompile.
  scene.add(new HemisphereLight("#8f7fb0", "#2a1e3a", 0.95));
  const moon = new PointLight("#a99ad0", 42, 24, 1.6);
  scene.add(moon);
  const wisp = new PointLight("#ffb765", 0, 13, 2.1);
  wisp.castShadow = true;
  wisp.shadow.mapSize.set(512, 512);
  wisp.shadow.bias = -0.004;
  wisp.shadow.radius = 3;
  scene.add(wisp);
  const bowls = [0, 1].map(() => {
    const light = new PointLight("#ff9f45", 0, 9, 1.7);
    scene.add(light);
    return light;
  });
  const flood = new PointLight("#ffc465", 0, 16, 1.3);
  scene.add(flood);

  const target = new WebGLRenderTarget(2, 2, {
    type: HalfFloatType,
    samples: 4,
  });
  target.depthTexture = new DepthTexture(2, 2);
  const finish = new ShaderMaterial({
    ...post,
    uniforms: {
      picture: { value: target.texture },
      depth: { value: target.depthTexture },
      size: { value: new Vector2() },
      dot_: { value: 1 },
      burst: { value: 0 },
    },
    depthTest: false,
  });
  const sheet = new Scene();
  sheet.add(new Mesh(new PlaneGeometry(2, 2), finish));
  const flat = new OrthographicCamera(-1, 1, 1, -1, 0, 1);

  let time = 3,
    yaw = 0,
    refused = 0,
    gutter = 0,
    shake = 0;
  const light = new Vector3(0.6, 2.9, -5);
  const lean = new Vector2();
  const aim = new Vector2(0, 0.12);
  const spot = new Vector3();
  const levels = { bars: [0, 0], seam: 0 };

  return {
    renderer,
    resize(width: number, height: number, ratio: number) {
      renderer.setPixelRatio(ratio);
      renderer.setSize(width, height, false);
      target.setSize(Math.round(width * ratio), Math.round(height * ratio));
      finish.uniforms.size.value.set(width * ratio, height * ratio);
      finish.uniforms.dot_.value = Math.max(1, ratio);
      camera.aspect = width / height;
      // Frame the door by height on wide screens and by width on narrow ones.
      const tall = 3.05 / (RADIUS + BACK),
        wide = 2.25 / camera.aspect / (RADIUS + BACK);
      camera.fov = (Math.atan(Math.max(tall, wide)) * 360) / Math.PI;
      camera.updateProjectionMatrix();
    },
    /** Cheaper drawing for slow devices. */
    lighten() {
      wisp.castShadow = false;
      target.samples = 0;
      target.dispose();
    },
    knock() {
      shake = 1;
    },
    /**
     * Draws a frame. `pointer` goes from -1 to 1, `leaving` from 0 to 1.
     * With `calm` every change is immediate and nothing drifts.
     */
    draw(
      mood: Mood,
      pointer: { x: number; y: number } | null,
      dt: number,
      calm: boolean,
      leaving: number,
    ) {
      const ease = (rate: number) => (calm ? 1 : 1 - Math.exp(-dt * rate));
      if (!calm) time += dt;
      if (mood.refused !== refused) {
        refused = mood.refused;
        if (!calm) gutter = shake = 1;
      }
      gutter = Math.max(0, gutter - dt * 0.8);
      shake = calm ? 0 : Math.max(0, shake - dt * 2.4);
      const goal = (mood.door - 1) * TURN;
      yaw += (goal - yaw) * ease(3.4);
      const turning = Math.min(1, Math.abs(goal - yaw) * 3);

      // Camera: breathes, leans towards the light, walks in at the end.
      const step = leaving * leaving * (3 - 2 * leaving);
      const near = calm || !pointer ? { x: 0, y: 0 } : pointer;
      lean.x += (near.x - lean.x) * ease(2.5);
      lean.y += (near.y - lean.y) * ease(2.5);
      const forward = -BACK + step * (RADIUS + BACK + 1.5);
      const sway = lean.x * 0.42 * (1 - step);
      const rise =
        EYE -
        0.75 * (1 - step * 0.4) +
        lean.y * 0.14 +
        Math.sin(time * 0.5) * 0.015;
      const s = Math.sin(yaw),
        c = Math.cos(yaw);
      camera.position.set(
        s * forward + c * sway,
        rise,
        -c * forward + s * sway,
      );
      // Going in, the gaze drops towards the floor that leads to the light.
      const gaze = RADIUS + 3 + step * 9;
      spot.set(s * gaze, EYE + 0.18 - step * 2, -c * gaze);
      camera.lookAt(spot);

      // The wisp floats a few steps before the door.
      const idle = {
        x: 0.62 * Math.sin(time * 0.37),
        y: 0.3 + 0.25 * Math.sin(time * 0.53),
      };
      const to = calm ? { x: 0.45, y: 0.35 } : (pointer ?? idle);
      aim.x += (to.x - aim.x) * ease(5);
      aim.y += (to.y - aim.y) * ease(5);
      const reach = 8.7;
      const tan = Math.tan((camera.fov * Math.PI) / 360);
      const across = aim.x * tan * camera.aspect * reach;
      const up = Math.max(0.35, 2.55 + aim.y * tan * reach);
      const ahead = reach - BACK;
      light.set(s * ahead + c * across, up, -c * ahead + s * across);
      const flicker =
        0.9 + 0.1 * Math.sin(time * 11 + Math.sin(time * 7)) * (calm ? 0 : 1);
      const low = gutter > 0 ? 0.2 + 0.6 * Math.abs(Math.sin(gutter * 8)) : 1;
      wisp.position.copy(light);
      wisp.intensity = 78 * flicker * low * (1 - step);
      moon.position.set(s * 2, 7.4, -c * 2);

      // Guardians: gaze and flames.
      guardians.forEach((g, i) => {
        const mine = i === mood.door || i === mood.door + 1;
        const lit =
          (i === mood.door && mood.first) ||
          (i === mood.door + 1 && mood.second);
        g.level += (Number(lit) - g.level) * ease(lit ? 4 : 2.5);
        const size = 1.25 * g.level * (0.92 + 0.1 * Math.sin(time * 9 + i * 2));
        g.flame.visible = g.level > 0.02;
        g.flame.scale.set(size * 0.55, size, 1);
        // They look at the light, or at the wall while a secret is written.
        spot.copy(light).sub(g.group.position);
        const at = Math.atan2(spot.x, spot.z) - g.group.rotation.y;
        const away = mood.secret && mine;
        const look = away
          ? i === mood.door
            ? -1.1
            : 1.1
          : Math.max(
              -0.7,
              Math.min(0.7, Math.atan2(Math.sin(at), Math.cos(at))),
            );
        g.head.rotation.y += (look - g.head.rotation.y) * ease(3);
        g.head.rotation.x +=
          ((away ? 0.35 : 0.1) - g.head.rotation.x) * ease(3);
        const bowl = bowls[i - mood.door];
        if (bowl) {
          bowl.position
            .set(0, 2.5, 1.35)
            .applyAxisAngle(g.group.up, g.group.rotation.y);
          bowl.position.add(g.group.position);
          bowl.intensity = 6 * g.level * flicker * (1 - turning);
        }
      });

      // Doors: candles, bars, light through the cracks, opening.
      const ready = Number(mood.first) + Number(mood.second);
      const want = leaving
        ? 1
        : mood.busy
          ? 0.7 + (calm ? 0 : 0.3 * Math.sin(time * 5))
          : ready === 2
            ? 0.8
            : ready * 0.12;
      levels.seam += (want - levels.seam) * ease(4);
      const swing = Math.min(1, leaving * 1.75);
      doors.forEach((d, i) => {
        const here = i === mood.door;
        const on = [here && mood.first, here && mood.second];
        d.candles.forEach((set, k) =>
          set.forEach((f, n) => {
            const size = f.userData.size as number;
            const now = f.scale.y / size;
            // One candle is always lit, the others catch from it.
            const next =
              n === 0 || on[k] ? 0.95 + 0.08 * Math.sin(time * 8 + n * 2) : 0;
            const h = now + (next - now) * ease(1.6 + (4 - n));
            f.scale.set(size * 0.5 * Math.min(1, h * 1.4), size * h, 1);
            f.visible = h > 0.03;
          }),
        );
        d.bars.forEach((bar, k) => {
          levels.bars[k] += (Number(on[k]) - levels.bars[k]) * ease(3);
          bar.position.x = (k ? 1 : -1) * levels.bars[k] * 2.1;
          bar.rotation.z = (k ? -1 : 1) * levels.bars[k] * 0.05;
        });
        const power = here ? levels.seam : 0;
        d.seams.color.set("#ffc05a").multiplyScalar(power * 2.4);
        d.beyond.color
          .set("#ffb14d")
          .multiplyScalar(power * (0.25 + 1.1 * swing) + (i === 0 ? 0.015 : 0));
        d.open(here ? swing * swing * (3 - 2 * swing) : 0);
        d.knock.position.x = here ? Math.sin(time * 55) * shake * 0.018 : 0;
      });
      // Light escapes from under the door, then takes the whole room.
      const out = RADIUS - 0.75 + 6.5 * swing;
      flood.position.set(s * out, 0.5 + swing * 1.9, -c * out);
      flood.intensity = (5 * levels.seam + 26 * swing) * (1 - turning);

      for (const m of mist)
        m.position.x =
          m.userData.x + Math.sin(time * 0.12 + m.userData.x) * 0.9;
      dust.rotation.y = Math.sin(time * 0.05) * 0.3;
      dust.position.y = Math.sin(time * 0.21) * 0.3;

      finish.uniforms.burst.value = Math.max(0, leaving - 0.74) * 3.9;
      renderer.setRenderTarget(target);
      renderer.render(scene, camera);
      renderer.setRenderTarget(null);
      renderer.render(sheet, flat);
    },
    dispose() {
      const used = new Set<{ dispose: () => void }>();
      scene.traverse((o) => {
        if (o instanceof Mesh || o instanceof Sprite || o instanceof Points) {
          used.add(o.geometry);
          const m = o.material as MeshStandardMaterial;
          if (m.map) used.add(m.map);
          used.add(m);
        }
      });
      for (const item of [...used, rock, blocks, planks, target, finish])
        item.dispose();
      renderer.dispose();
      renderer.forceContextLoss();
    },
  };
}
