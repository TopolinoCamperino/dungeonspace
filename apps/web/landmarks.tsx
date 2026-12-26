import { useEffect, useRef, useState } from "react";
import {
  fitAffine,
  fitVariant,
  type Matrix,
  type Point,
} from "../../packages/domain/registration";
import { drawVariant, readMap, MapProblem } from "./map-upload";

function Landmarks({
  image,
  label,
  points,
  count,
  change,
}: {
  image: ImageBitmap;
  label: string;
  points: Point[];
  count: number;
  change: (next: Point[]) => void;
}) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    ref.current?.getContext("2d")?.drawImage(image, 0, 0);
  }, [image]);
  return (
    <>
      <p>
        {label} ·{" "}
        {points.length < count
          ? "Indica " + "ABC"[points.length]
          : "Riferimenti selezionati"}
      </p>
      <div style={{ position: "relative" }}>
        <canvas
          ref={ref}
          aria-label={label}
          width={image.width}
          height={image.height}
          onClick={(e) => {
            if (points.length === count) return;
            const box = e.currentTarget.getBoundingClientRect();
            change([
              ...points,
              {
                x: ((e.clientX - box.left) * image.width) / box.width,
                y: ((e.clientY - box.top) * image.height) / box.height,
              },
            ]);
          }}
        />
        {points.map(({ x, y }, i) => (
          <span
            key={i}
            style={{
              position: "absolute",
              left: (x / image.width) * 100 + "%",
              top: (y / image.height) * 100 + "%",
              transform: "translate(-50%,-50%)",
              pointerEvents: "none",
              background: "#10161e",
              border: "2px solid #efc687",
              borderRadius: "50%",
              color: "white",
              width: 24,
              height: 24,
              textAlign: "center",
              lineHeight: "20px",
            }}
          >
            {"ABC"[i]}
          </span>
        ))}
      </div>
      <button
        type="button"
        disabled={!points.length}
        onClick={() => change(points.slice(0, -1))}
      >
        Annulla ultimo punto · {label}
      </button>
    </>
  );
}

function Compare({ dm, player }: { dm: ImageBitmap; player: ImageBitmap }) {
  const [original, setOriginal] = useState<Point[]>([]);
  const [variant, setVariant] = useState<Point[]>([]);
  const [opacity, setOpacity] = useState(50);
  const [affine, setAffine] = useState(false);
  const count = affine ? 3 : 2;
  let matrix: Matrix | undefined;
  let problem: string | undefined;
  if (original.length === count && variant.length === count) {
    try {
      matrix = affine
        ? fitAffine(
            [variant[0], variant[1], variant[2]],
            [original[0], original[1], original[2]],
          )
        : fitVariant([variant[0], variant[1]], [original[0], original[1]])
            .matrix;
    } catch (error) {
      problem =
        error instanceof Error ? error.message : "Controlla i riferimenti.";
    }
  }
  const preview = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const ctx = preview.current?.getContext("2d");
    if (!ctx || !matrix) return;
    ctx.imageSmoothingQuality = "high";
    drawVariant(ctx, player, matrix);
    ctx.save();
    ctx.globalAlpha = 1 - opacity / 100;
    ctx.drawImage(dm, 0, 0);
    ctx.restore();
  }, [dm, player, matrix, opacity]);
  return (
    <>
      <label>
        <input
          type="checkbox"
          checked={affine}
          onChange={(e) => {
            setAffine(e.target.checked);
            setOriginal(original.slice(0, 2));
            setVariant(variant.slice(0, 2));
          }}
        />
        Proporzioni diverse · usa tre punti
      </label>
      <p>
        {affine
          ? "Indica A, B e C nello stesso ordine sulle due mappe. Scegli tre angoli di una stanza ampia o tre incroci che formino un triangolo largo."
          : "Indica A e B nello stesso ordine sulle due mappe. Scegli due riferimenti distanti."}
      </p>
      <Landmarks
        label="Originale"
        count={count}
        image={dm}
        points={original}
        change={setOriginal}
      />
      <Landmarks
        label="Variante"
        count={count}
        image={player}
        points={variant}
        change={setVariant}
      />
      {problem && (
        <p role="alert">
          {problem} Correggi i punti o passa ai valori manuali.
        </p>
      )}
      {matrix && (
        <>
          <p role="status">
            {affine ? "Scala X " : "Scala "}
            {Math.hypot(matrix[0], matrix[1]).toFixed(3)}
            {affine
              ? " · Scala Y " + Math.hypot(matrix[2], matrix[3]).toFixed(3)
              : " · Rotazione " +
                ((Math.atan2(matrix[1], matrix[0]) * 180) / Math.PI).toFixed(
                  2,
                ) +
                "°"}
            {" · X "}
            {matrix[4].toFixed(1)} px · Y {matrix[5].toFixed(1)} px
          </p>
          {matrix.map((value, i) => (
            <input key={i} type="hidden" name="matrix" value={value} />
          ))}
          <p>
            Anteprima privata. Verifica un altro incrocio sul bordo opposto e
            controlla il ritaglio al 100%.
          </p>
          <canvas
            ref={preview}
            width={dm.width}
            height={dm.height}
            aria-label="Confronto delle mappe"
          />
          <label>
            Variante {opacity}% · a 100% vedi solo la mappa giocatori
            <input
              type="range"
              min="0"
              max="100"
              value={opacity}
              onChange={(e) => setOpacity(Number(e.target.value))}
            />
          </label>
          <label>
            <input type="checkbox" required />
            Confermo l’allineamento e il ritaglio della variante.
          </label>
        </>
      )}
    </>
  );
}

export function Alignment({ files }: { files: FormData }) {
  const [images, setImages] = useState<[ImageBitmap, ImageBitmap]>();
  const [problem, warn] = useState("");
  useEffect(() => {
    let current = true;
    const loaded: ImageBitmap[] = [];
    async function load() {
      for (const [name, label] of [
        ["original", "Mappa del master"],
        ["variant", "Versione giocatori"],
      ]) {
        const { bitmap } = await readMap(files.get(name), label);
        if (!current) {
          bitmap.close();
          return;
        }
        loaded.push(bitmap);
      }
      setImages([loaded[0], loaded[1]]);
    }
    void load().catch((error) => {
      if (current)
        warn(
          error instanceof MapProblem
            ? error.message
            : "Impossibile leggere le mappe.",
        );
    });
    return () => {
      current = false;
      loaded.forEach((bitmap) => bitmap.close());
    };
  }, [files]);
  return (
    <div className="alignment">
      <input type="hidden" name="automatic" value="1" />
      {images ? (
        <Compare dm={images[0]} player={images[1]} />
      ) : problem ? (
        <p role="alert">{problem}</p>
      ) : (
        <p>Apertura delle mappe…</p>
      )}
    </div>
  );
}
