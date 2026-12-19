import * as T from "three";
import { cols, rows, wall, gate, type Game } from "../domain/game";

export function draw(
  canvas: HTMLCanvasElement,
  flat: boolean,
  angle: number,
  zoom: number,
  choose: (x: number, y: number) => void,
) {
  const render = new T.WebGLRenderer({ canvas, antialias: true, alpha: true });
  render.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  const scene = new T.Scene();
  const cam = new T.OrthographicCamera(-8, 8, 6, -6, 0.1, 100);
  const center = new T.Vector3(cols / 2, 0, rows / 2);
  const distance = flat ? 0 : 15;
  cam.position.set(
    center.x + distance * Math.sin(angle),
    flat ? 25 : 19,
    center.z + distance * Math.cos(angle),
  );
  if (flat) cam.up.set(0, 0, -1);
  cam.zoom = zoom;
  cam.lookAt(center);
  scene.add(new T.HemisphereLight(0xfff8ea, 0x645e76, 1.65));
  const sun = new T.DirectionalLight(0xffedcd, 2);
  sun.position.set(-5, 12, 6);
  scene.add(sun);
  const cube = new T.BoxGeometry();
  const mats = new Map<string, T.Material>();
  function mesh(
    geo: T.BufferGeometry,
    x: number,
    h: number,
    z: number,
    color: string,
    lit = false,
  ) {
    const id = color + lit;
    if (!mats.has(id))
      mats.set(
        id,
        lit
          ? new T.MeshBasicMaterial({ color })
          : new T.MeshStandardMaterial({ color, roughness: 0.89 }),
      );
    const object = new T.Mesh(geo, mats.get(id)!);
    object.position.set(x, h, z);
    scene.add(object);
    return object;
  }
  function box(
    x: number,
    h: number,
    z: number,
    w: number,
    b: number,
    d: number,
    c: string,
    lit = false,
  ) {
    const m = mesh(cube, x, h, z, c, lit);
    m.scale.set(w, b, d);
    return m;
  }
  const stone = [
    "#5b6260",
    "#636765",
    "#6b6d68",
    "#535d60",
    "#696b63",
    "#596265",
  ];
  box(6, -0.33, 4, 12.55, 0.55, 8.55, "#29292d");
  for (let x = 0; x < cols; x++)
    for (let y = 0; y < rows; y++) {
      const n = Math.abs(Math.sin(x * 457 + y * 103) * 937);
      box(x + 0.5, -0.05, y + 0.5, 0.964, 0.1, 0.964, stone[Math.floor(n) % 6]);
      for (let i = 0; i < 4; i++) {
        const chip = box(
          x + 0.5 + 0.37 * Math.sin(n * i + 1),
          0.002,
          y + 0.5 + 0.34 * Math.cos(n + i),
          0.04 + 0.06 * (n % 1),
          0.003,
          0.022,
          "#484f4e",
        );
        chip.rotation.y = n + i;
      }
    }
  function masonry(x: number, z: number, across: boolean, levels: number) {
    for (let i = 0; i < (flat ? 1 : levels); i++)
      box(
        x,
        0.15 + 0.31 * i,
        z,
        across ? 0.99 : 0.29,
        0.3,
        across ? 0.29 : 0.99,
        flat
          ? "#bda98b"
          : i === levels - 1
            ? "#aa9b80"
            : stone[(Math.round(x + z) + i) % 6],
      );
  }
  for (let i = 0; i < cols; i++) {
    masonry(i + 0.5, -0.14, true, 3);
    masonry(i + 0.5, 8.14, true, 1);
  }
  for (let j = 0; j < rows; j++) {
    masonry(-0.14, j + 0.5, false, 2);
    masonry(12.14, j + 0.5, false, 2);
    if (j !== gate) masonry(wall, j + 0.5, false, 5);
  }
  for (const x of [0, 6, 12])
    for (const z of [0, 8]) {
      box(x, 0.45, z, 0.53, 0.9, 0.53, "#77685c");
      box(x, 0.96, z, 0.6, 0.15, 0.6, "#ab9470");
      mesh(
        new T.OctahedronGeometry(0.17),
        x,
        1.23,
        z,
        "#ffca65",
        true,
      ).scale.y = 1.6;
      const glow = new T.PointLight(0xff963c, 5, 3.8);
      glow.position.set(x, 1.38, z);
      scene.add(glow);
    }
  const fixed = scene.children.length;
  function update(g: Game) {
    for (const child of scene.children.slice(fixed)) {
      scene.remove(child);
      if (child instanceof T.Mesh && child.geometry !== cube)
        child.geometry.dispose();
    }
    const dx = g.open ? 0.5 : 0,
      dz = g.open ? 0 : 0.5;
    box(
      wall + dx,
      0.51,
      gate + dz,
      g.open ? 1 : 0.15,
      1.02,
      g.open ? 0.15 : 1,
      "#965735",
    );
    box(
      wall + dx,
      1.05,
      gate + dz,
      g.open ? 1 : 0.17,
      0.08,
      g.open ? 0.17 : 1,
      g.open ? "#65dab2" : "#ffba61",
      true,
    );
    const active = g.tokens[g.turn];
    for (const [x, y] of [
      [1, 0],
      [-1, 0],
      [0, 1],
      [0, -1],
    ]) {
      const a = active.x + x,
        b = active.y + y;
      if (a < 0 || b < 0 || a >= cols || b >= rows) continue;
      if (active.x < wall !== a < wall && (!g.open || b !== gate)) continue;
      if (g.tokens.some((t) => t.x === a && t.y === b)) continue;
      mesh(
        new T.RingGeometry(0.08, 0.115, 24),
        a + 0.5,
        0.015,
        b + 0.5,
        "#f8db94",
        true,
      ).rotation.x = -Math.PI / 2;
    }
    g.tokens.forEach((t, i) => {
      const x = t.x + 0.5,
        z = t.y + 0.5,
        c = i ? "#f07b58" : "#56d8ca";
      mesh(new T.CylinderGeometry(0.39, 0.43, 0.13, 32), x, 0.08, z, "#22232a");
      mesh(
        new T.TorusGeometry(0.36, 0.043, 8, 32),
        x,
        0.16,
        z,
        c,
        true,
      ).rotation.x = Math.PI / 2;
      if (g.turn === i)
        mesh(
          new T.RingGeometry(0.44, 0.48, 40),
          x,
          0.03,
          z,
          "#ffdc86",
          true,
        ).rotation.x = -Math.PI / 2;
      mesh(
        new T.CylinderGeometry(0.13, 0.27, 0.54, 8),
        x,
        0.44,
        z,
        i ? "#a2402d" : "#176469",
      );
      mesh(new T.IcosahedronGeometry(0.22, 1), x, 0.82, z, c);
      box(x, 0.82, z + 0.175, 0.24, 0.1, 0.07, "#23272c");
      box(x + 0.26, 0.56, z + 0.1, 0.045, 0.84, 0.045, "#c79355");
      mesh(new T.OctahedronGeometry(0.1), x + 0.26, 1, z + 0.1, c, true);
    });
    render.render(scene, cam);
  }
  let lastWidth = 0,
    lastHeight = 0;
  function resize() {
    const w = canvas.clientWidth,
      h = canvas.clientHeight;
    if (!w || !h || (lastWidth === w && lastHeight === h)) return;
    lastWidth = w;
    lastHeight = h;
    const aspect = w / h;
    const size = Math.max(flat ? 4.7 : 6.3, (flat ? 6.7 : 7.95) / aspect);
    cam.left = -size * aspect;
    cam.right = size * aspect;
    cam.top = size;
    cam.bottom = -size;
    cam.updateProjectionMatrix();
    render.setSize(w, h, false);
    render.render(scene, cam);
  }
  const obs = new ResizeObserver(resize);
  obs.observe(canvas);
  resize();
  canvas.onclick = (e) => {
    const bounds = canvas.getBoundingClientRect();
    const ray = new T.Raycaster();
    ray.setFromCamera(
      new T.Vector2(
        ((e.clientX - bounds.left) / bounds.width) * 2 - 1,
        1 - ((e.clientY - bounds.top) / bounds.height) * 2,
      ),
      cam,
    );
    const p = ray.ray.intersectPlane(
      new T.Plane(new T.Vector3(0, 1, 0), 0),
      new T.Vector3(),
    );
    if (p) choose(Math.floor(p.x), Math.floor(p.z));
  };
  return {
    update,
    dispose: () => {
      obs.disconnect();
      canvas.onclick = null;
      scene.traverse((o) => {
        if (o instanceof T.Mesh) o.geometry.dispose();
      });
      mats.forEach((m) => m.dispose());
      render.dispose();
    },
  };
}
