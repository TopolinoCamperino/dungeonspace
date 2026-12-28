import { useEffect, useRef, useState } from "react";
import { importJob, cacheKey } from "../../packages/domain/uvtt";
import type { Plan } from "../../packages/domain/plan-edit";
export function ImportPlan({
  step,
  apply,
}: {
  step: number;
  apply: (plan: Plan) => void;
}) {
  const cache = useRef(new Map<string, Plan>());
  const [running, run] = useState(false),
    [job, start] = useState<{
      key: string;
      stream: ReturnType<typeof importJob>;
    }>(),
    [total, count] = useState(0),
    [result, set] = useState<Plan>(),
    [error, warn] = useState(false);
  useEffect(() => {
    if (!running || !job) return;
    const timer = setInterval(() => {
      try {
        const { done, plan } = job.stream.advance();
        count(plan.edges.length);
        if (done) {
          cache.current.set(job.key, plan);
          set(plan);
          run(false);
          start(undefined);
        }
      } catch {
        warn(true);
        run(false);
        start(undefined);
      }
    }, 50);
    return () => clearInterval(timer);
  }, [job, running]);
  return (
    <details>
      <summary>Importa geometria UVTT</summary>
      <p>
        Usa il PNG già autorizzato. L’immagine incorporata nel file viene
        ignorata.
      </p>
      <form
        onSubmit={async (e) => {
          e.preventDefault();
          const d = new FormData(e.currentTarget),
            file = d.get("file");
          warn(false);
          set(undefined);
          count(0);
          start(undefined);
          try {
            if (!(file instanceof File) || file.size > 8000000) throw Error();
            const bytes = await file.arrayBuffer(),
              scale = d.has("override") ? step : undefined,
              key = await cacheKey(bytes, scale);
            const cached = cache.current.get(key);
            if (cached) {
              set(cached);
              return;
            }
            start({
              key,
              stream: importJob(new TextDecoder().decode(bytes), scale),
            });
            run(true);
          } catch {
            warn(true);
          }
        }}
      >
        <input
          aria-label="File UVTT"
          name="file"
          type="file"
          accept=".uvtt,.dd2vtt,.df2vtt"
          required
        />
        <label>
          <input name="override" type="checkbox" />
          Mantieni scala attuale
        </label>
        <button disabled={running}>Leggi file</button>
      </form>
      {job && (
        <>
          <p>{total} segmenti</p>
          <button onClick={() => run(!running)}>
            {running ? "Pausa" : "Riprendi"}
          </button>
          <button
            onClick={() => {
              run(false);
              start(undefined);
            }}
          >
            Annulla importazione
          </button>
        </>
      )}
      {error && (
        <p role="alert">Controlla formato, scala e limite di 500 segmenti.</p>
      )}
      {result && (
        <button onClick={() => apply(result)}>
          Sostituisci bozza con {result.edges.length} segmenti
        </button>
      )}
    </details>
  );
}
