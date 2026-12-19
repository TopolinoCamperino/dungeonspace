import { useEffect, useRef, useState } from "react";
import { fitVariant, type Point } from "../../packages/domain/registration";
import { drawVariant, readMap, MapProblem } from "./map-upload";

function Landmarks({
  image,
  label,
  points,
  change,
}: {
  image: ImageBitmap;
  label: string;
  points: Point[];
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
        {points.length < 2
          ? "Indica " + (points.length ? "B" : "A")
          : "A e B selezionati"}
      </p>
      <div style={{ position: "relative" }}>
        <canvas
          ref={ref}
          aria-label={label}
          width={image.width}
          height={image.height}
          onClick={(e) => {
            if (points.length === 2) return;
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
            {i ? "B" : "A"}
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
  let result: ReturnType<typeof fitVariant> | undefined;
  let problem: string | undefined;
  if (original.length === 2 && variant.length === 2) {
    try {
      result = fitVariant([variant[0], variant[1]], [original[0], original[1]]);
    } catch (error) {
      problem =
        error instanceof Error ? error.message : "Controlla i riferimenti.";
    }
  }
  const preview = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const ctx = preview.current?.getContext("2d");
    if (!ctx || !result) return;
    ctx.imageSmoothingQuality = "high";
    drawVariant(ctx, player, result.matrix);
    ctx.save();
    ctx.globalAlpha = 1 - opacity / 100;
    ctx.drawImage(dm, 0, 0);
    ctx.restore();
  }, [dm, player, result, opacity]);
  return (
    <>
      <p>
        Scegli due riferimenti distanti, ad esempio due incroci. Indica A e B
        nello stesso ordine su entrambe le immagini.
      </p>
      <Landmarks
        label="Originale"
        image={dm}
        points={original}
        change={setOriginal}
      />
      <Landmarks
        label="Variante"
        image={player}
        points={variant}
        change={setVariant}
      />
      {problem && (
        <p role="alert">
          {problem} Correggi i punti o passa ai valori manuali.
        </p>
      )}
      {result && (
        <>
          <p role="status">
            Scala {result.scale.toFixed(3)} · Rotazione{" "}
            {result.angle.toFixed(2)}° · X {result.dx.toFixed(1)} px · Y{" "}
            {result.dy.toFixed(1)} px
          </p>
          {(["scale", "angle", "dx", "dy"] as const).map((name) => (
            <input key={name} type="hidden" name={name} value={result[name]} />
          ))}
          <p>
            Anteprima privata. Controlla anche il bordo opposto. Con ritagli o
            proporzioni diverse alcune zone potrebbero non coincidere.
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
        ["original", "Originale DM"],
        ["variant", "Variante"],
      ]) {
        const { bitmap } = await readMap(files.get(name), label, true);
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
