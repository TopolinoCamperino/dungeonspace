import { useEffect, useRef, useState } from "react";
import * as THREE from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import type { Plan } from "../../packages/domain/plan-edit";
export function Preview({ src, plan }: { src: string; plan: Plan }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const [failed, fail] = useState(false);
  useEffect(() => {
    const canvas = ref.current;
    if (!canvas || !canvas.getContext("webgl2")) {
      fail(true);
      return;
    }
    const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.5));
    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x10191f);
    const camera = new THREE.PerspectiveCamera(42, 1, 0.01, 10000);
    const controls = new OrbitControls(camera, canvas);
    controls.maxPolarAngle = Math.PI / 2 - 0.05;
    const render = () => renderer.render(scene, camera);
    const size = () => {
      const w = Math.max(canvas.clientWidth, 1);
      renderer.setSize(w, w * 0.75, false);
      camera.aspect = 4 / 3;
      camera.updateProjectionMatrix();
      render();
    };
    const observer = new ResizeObserver(size);
    observer.observe(canvas);
    const mesh = (g: THREE.BufferGeometry, m: THREE.Material) => {
      const o = new THREE.Mesh(g, m);
      scene.add(o);
      return o;
    };
    let alive = true;
    const tex = new THREE.TextureLoader().load(
      src,
      (t) => {
        if (!alive) return;
        const w = t.image.width / plan.step,
          h = t.image.height / plan.step;
        t.colorSpace = THREE.SRGBColorSpace;
        const ground = mesh(
          new THREE.PlaneGeometry(w, h),
          new THREE.MeshStandardMaterial({ map: t }),
        );
        ground.rotation.x = -Math.PI / 2;
        scene.add(new THREE.HemisphereLight(0xfff0d7, 0x71819a, 1.9));
        const sun = new THREE.DirectionalLight(0xffebcc, 2.1);
        sun.position.set(-5, 9, 4);
        scene.add(sun);
        for (const e of plan.edges) {
          // A light stands where it burns: its other end only says how far.
          const light = e.kind === "light";
          const b = light ? { x: e.a.x + plan.step * 0.3, y: e.a.y } : e.b;
          const dx = (b.x - e.a.x) / plan.step,
            dz = (b.y - e.a.y) / plan.step;
          const door = e.kind === "door";
          const height = door ? Math.min(e.height, 0.16) : e.height;
          const o = mesh(
            new THREE.BoxGeometry(
              Math.hypot(dx, dz),
              light ? 0.8 : height,
              light ? 0.3 : e.width,
            ),
            new THREE.MeshStandardMaterial({
              color: door ? 0xc38d49 : light ? 0xffed84 : 0x778490,
              roughness: 0.8,
            }),
          );
          o.position.set(
            (e.a.x + b.x) / (2 * plan.step) - w / 2,
            (light ? 0.8 : height) / 2,
            (e.a.y + b.y) / (2 * plan.step) - h / 2,
          );
          o.rotation.y = -Math.atan2(dz, dx);
        }
        const d = Math.max(w, h, 3);
        camera.position.set(0.35 * d, 1.15 * d, 0.9 * d);
        controls.update();
        controls.addEventListener("change", render);
        size();
      },
      undefined,
      () => {
        if (alive) fail(true);
      },
    );
    return () => {
      alive = false;
      observer.disconnect();
      controls.dispose();
      tex.dispose();
      scene.traverse((o) => {
        if (o instanceof THREE.Mesh) {
          o.geometry.dispose();
          o.material.dispose();
        }
      });
      renderer.dispose();
    };
  }, [src, plan]);
  return failed ? (
    <img alt="Pianta 2D" style={{ width: "100%" }} src={src} />
  ) : (
    <canvas
      ref={ref}
      aria-label="Anteprima tridimensionale"
      style={{
        width: "100%",
        height: "auto",
        aspectRatio: "4 / 3",
        position: "static",
      }}
    />
  );
}
