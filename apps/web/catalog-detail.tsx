import { useEffect, useState, type ReactNode } from "react";
import type { SupabaseClient } from "@supabase/supabase-js";

type Value =
  string | number | boolean | null | Value[] | { [key: string]: Value };
type Detail = {
  record: Record<string, Value>;
  lore?: Value[];
  features?: Value[];
  classes?: string[];
};

function plain(text: string) {
  let before;
  do {
    before = text;
    text = text.replace(
      /\{@(\w+) ([^{}]*)\}/g,
      (_, tag: string, body: string) => {
        const [name, second, display] = body.split("|");
        if (
          [
            "damage",
            "dice",
            "scaledice",
            "scaledamage",
            "filter",
            "link",
            "dc",
          ].includes(tag)
        )
          return tag === "dc" ? "DC " + name : name;
        if (
          [
            "book",
            "adventure",
            "classFeature",
            "subclassFeature",
            "deity",
            "card",
          ].includes(tag)
        )
          return name;
        if (tag === "hit") return Number(name) >= 0 ? "+" + name : name;
        if (tag === "h") return "Hit: ";
        if (tag === "chance") return name + "%";
        if (tag === "quickref") return body.split("|")[4] || name;
        if (tag === "skill" || tag === "sense")
          return display || (second === "XPHB" ? name : second) || name;
        return display || name;
      },
    );
  } while (before !== text);
  return text.replaceAll("{@h}", "Hit: ");
}

function content(value: Value | undefined): ReactNode {
  if (value == null) return null;
  if (typeof value === "string") return plain(value);
  if (typeof value !== "object") return String(value);
  if (Array.isArray(value))
    return value.map((v, i) => <div key={i}>{content(v)}</div>);
  if (value.type === "image") return null;
  if (value.roll) return content(value.roll);
  if (value.exact != null) return content(value.exact);
  if (value.min != null && value.max != null)
    return (
      <>
        {content(value.min)}–{content(value.max)}
      </>
    );
  if (Array.isArray(value.rows))
    return (
      <div className="catalog-table" tabIndex={0}>
        <table>
          {value.caption && <caption>{content(value.caption)}</caption>}
          {Array.isArray(value.colLabels) && (
            <thead>
              <tr>
                {value.colLabels.map((v, i) => (
                  <th key={i}>{content(v)}</th>
                ))}
              </tr>
            </thead>
          )}
          <tbody>
            {value.rows.map((row, i) => {
              const cells = Array.isArray(row)
                ? row
                : row && typeof row === "object"
                  ? row.row
                  : null;
              return Array.isArray(cells) ? (
                <tr key={i}>
                  {cells.map((v, j) => (
                    <td key={j}>{content(v)}</td>
                  ))}
                </tr>
              ) : null;
            })}
          </tbody>
        </table>
      </div>
    );
  const body = value.entries ?? value.entry ?? value.items ?? value.tables;
  if (body != null || value.name)
    return (
      <section>
        {value.name && (
          <h4>
            {value.level && "Livello " + value.level + " · "}
            {content(value.name)}
          </h4>
        )}
        {content(body)}
      </section>
    );
  return (
    <>
      {Object.entries(value).map(([k, v]) => (
        <div key={k}>
          <b>{k}</b> {content(v)}
        </div>
      ))}
    </>
  );
}

function Reading({ data }: { data: Detail }) {
  const { record, lore, features } = data;
  const blocks = Object.entries(record).filter(
    ([key]) =>
      ![
        "name",
        "source",
        "page",
        "entries",
        "classFeatures",
        "subclassFeatures",
        "type",
        "id",
        "hasFluff",
        "hasFluffImages",
        "srd52",
        "basicRules2024",
        "edition",
        "images",
        "hasToken",
      ].includes(key),
  );
  return (
    <div className="catalog-reading" lang="en">
      {data.classes && <p>{data.classes.join(", ")}</p>}
      {content(lore)}
      {content(record.entries)}
      {content(features)}
      {blocks.map(([key, value]) => (
        <section key={key}>
          <h4>{key.replace(/([a-z])([A-Z])/g, "$1 $2")}</h4>
          {content(value)}
        </section>
      ))}
      <details lang="it">
        <summary>Dati originali</summary>
        <pre>{JSON.stringify(data, null, 2)}</pre>
      </details>
    </div>
  );
}

export function CatalogDetail({
  db,
  cid,
  row,
}: {
  db: SupabaseClient;
  cid: string;
  row: { source: string; version: string; entry: string; label: string };
}) {
  const [open, setOpen] = useState(false);
  const [data, setData] = useState<Detail | null>();
  useEffect(() => {
    if (!open) return;
    const controller = new AbortController();
    db.rpc("compendium_detail", {
      cid,
      book: row.source,
      release_id: row.version,
      target: row.entry,
    })
      .abortSignal(controller.signal)
      .then(({ data, error }) => {
        if (!controller.signal.aborted)
          setData(!error && data?.record ? data : null);
      });
    return () => controller.abort();
  }, [open, cid, db, row]);
  return (
    <details
      className="catalog-detail"
      onToggle={(e) => {
        setOpen(e.currentTarget.open);
        if (!e.currentTarget.open) setData(undefined);
      }}
    >
      <summary aria-label={"Leggi " + row.label}>Leggi la voce</summary>
      {open &&
        (data ? (
          <Reading data={data} />
        ) : data === null ? (
          <p role="alert">Voce non disponibile. Riapri per riprovare.</p>
        ) : (
          <p role="status">Caricamento…</p>
        ))}
    </details>
  );
}
