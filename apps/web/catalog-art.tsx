import { useEffect, useRef, useState } from "react";
import { loadArtwork } from "./static-catalog";

export function useArtwork(path: string, open: boolean) {
  const [url, set] = useState<string | null>();
  const pdf = path.endsWith(".pdf");
  useEffect(() => {
    if (!open) return;
    let active = true,
      object: string | undefined;
    set(undefined);
    loadArtwork(path)
      .then((bytes) => {
        if (!active) return;
        object = URL.createObjectURL(
          new Blob([bytes], { type: pdf ? "application/pdf" : "image/webp" }),
        );
        set(object);
      })
      .catch(() => {
        if (active) set(null);
      });
    return () => {
      active = false;
      if (object) URL.revokeObjectURL(object);
    };
  }, [open, path, pdf]);
  return url;
}

function artworkName(path: string) {
  return path
    .split("/")
    .pop()
    ?.replace(/\.\w+$/, "")
    .replace(/[-_]/g, " ");
}

export function TokenPreview({ path }: { path: string }) {
  const ref = useRef<HTMLSpanElement>(null);
  const [visible, show] = useState(false);
  const url = useArtwork(path, visible);
  useEffect(() => {
    const observer = new IntersectionObserver((entries) => {
      if (entries.some((entry) => entry.isIntersecting)) {
        show(true);
        observer.disconnect();
      }
    });
    if (ref.current) observer.observe(ref.current);
    return () => observer.disconnect();
  }, []);
  const label = "Token di " + artworkName(path);
  return (
    <span ref={ref} className="catalog-token" hidden={url === null}>
      {url && (
        <a
          href={url}
          target="_blank"
          rel="noopener noreferrer"
          aria-label={label + " · Apri in una nuova scheda"}
        >
          <img alt={label} src={url} width="64" height="64" />
        </a>
      )}
    </span>
  );
}

export function Artwork({ path, title }: { path: string; title?: string }) {
  const [open, toggle] = useState(false);
  const pdf = path.endsWith(".pdf");
  const url = useArtwork(path, open);
  const name = title || artworkName(path);
  return (
    <details
      className="catalog-art"
      onToggle={(event) => toggle(event.currentTarget.open)}
    >
      <summary>
        {pdf ? "PDF" : path.includes("/tokens/") ? "Token" : "Immagine"} ·{" "}
        {name}
      </summary>
      {open &&
        (url ? (
          <a href={url} target="_blank" rel="noopener noreferrer">
            {pdf ? "Apri PDF" : <img src={url} alt={name} />}
          </a>
        ) : (
          <span role="status">
            {url === null
              ? "Risorsa non disponibile. Riapri per riprovare."
              : "Caricamento…"}
          </span>
        ))}
    </details>
  );
}

export function Gallery({ paths }: { paths: string[] }) {
  const [count, show] = useState(24);
  return (
    <>
      {paths.slice(0, count).map((path) => (
        <Artwork key={path} path={path} />
      ))}
      {count < paths.length && (
        <button type="button" onClick={() => show(count + 24)}>
          Mostra altre risorse ({paths.length - count})
        </button>
      )}
    </>
  );
}
