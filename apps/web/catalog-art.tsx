import { useEffect, useState } from "react";
import { loadArtwork } from "./static-catalog";

export function Artwork({ path, title }: { path: string; title?: string }) {
  const [open, toggle] = useState(false);
  const [url, set] = useState<string | null>();
  const pdf = path.endsWith(".pdf");
  const name =
    title ||
    path
      .split("/")
      .pop()
      ?.replace(/\.\w+$/, "")
      .replace(/[-_]/g, " ");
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
