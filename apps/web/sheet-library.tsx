import { useEffect, useState } from "react";
import { CatalogDetail } from "./catalog-detail";
import { hasLibrary, sheetIndex } from "./static-catalog";
import kinds from "../../packages/domain/catalog-kinds.json";
import {
  acceptsSubclass,
  sameEntry,
  type BookRef,
  type BookChoice,
} from "../../packages/domain/sheet-library";

type Row = Awaited<ReturnType<typeof sheetIndex>>[number];
const group = (key: string) =>
  Object.hasOwn(kinds, key) ? kinds[key as keyof typeof kinds] : key;
const normalize = (s: string) =>
  s.normalize("NFD").replace(/\p{M}/gu, "").trim().toLowerCase();
const groups = {
  identity: ["class", "race", "background", "subclass", "feat"],
  gear: [
    "baseitem",
    "item",
    "magicvariant",
    "itemGroup",
    "itemMastery",
    "language",
    "optionalfeature",
    "classFeature",
    "subclassFeature",
  ],
  magic: ["spell"],
  all: [],
};
const titles = {
  identity: "Origini dai manuali",
  gear: "Dotazione e capacità dai manuali",
  magic: "Grimorio dai manuali",
  all: "Compendio della scheda",
};

export function SheetLibrary({
  section = "all",
  links,
  characterClass = "",
  add,
  remove,
  disabled,
}: {
  section?: keyof typeof groups;
  links: BookRef[];
  characterClass?: string;
  add?: (choice: BookChoice, equip?: boolean) => void;
  remove?: (choice: BookRef) => void;
  disabled?: boolean;
}) {
  const [open, show] = useState(false);
  const [version, retry] = useState(0);
  const [index, set] = useState<Row[] | null>();
  const [query, find] = useState("");
  const [kind, select] = useState<string>(groups[section][0] ?? "");
  const [source, filter] = useState("");
  const [limit, more] = useState(6);
  useEffect(() => {
    if (!open || !hasLibrary) return;
    let active = true;
    sheetIndex().then(
      (rows) => {
        if (active) set(rows);
      },
      () => {
        if (active) set(null);
      },
    );
    return () => {
      active = false;
    };
  }, [open, version]);
  if ((!hasLibrary && !links.length) || (!add && !links.length)) return null;
  const rows = open && index ? index : [];
  const sources = [...new Set(rows.map((r) => r.source.split("-")[0]))].sort();
  const categories = [
    ...new Set([...groups[section], ...rows.map((r) => r.category)]),
  ].filter(
    (c) =>
      section === "identity" ||
      section === "all" ||
      !groups.identity.includes(c),
  );
  const term = normalize(query);
  const results = add
    ? rows.filter(
        (r) =>
          categories.includes(r.category) &&
          (!kind || r.category === kind) &&
          (!source || r.source.split("-")[0] === source) &&
          (!term ||
            normalize([r.label, r.alias, r.description].join(" ")).includes(
              term,
            )),
      )
    : [];
  return (
    <details
      className="sheet-library"
      onToggle={(e) => show(e.currentTarget.open)}
    >
      <summary>
        {add ? titles[section] : "Regole e fonti"}
        {links.length ? " · " + links.length : ""}
      </summary>
      {open && (
        <>
          {hasLibrary && index === undefined && (
            <p role="status">Caricamento dei manuali…</p>
          )}
          {index === null && (
            <p role="alert">
              Indice non disponibile.{" "}
              <button
                type="button"
                onClick={() => {
                  set(undefined);
                  retry((v) => v + 1);
                }}
              >
                Riprova
              </button>
            </p>
          )}
          {links.length > 0 && (
            <ul aria-label="Voci sulla scheda">
              {links.map((link, i) => {
                const live = rows.find((r) => sameEntry(r, link));
                return (
                  <li key={link.entry + link.revision + i}>
                    <div>
                      <strong>{link.label}</strong>
                      <small>
                        {group(link.category)} · {link.source}
                      </small>
                    </div>
                    {remove && (
                      <button
                        type="button"
                        disabled={disabled}
                        aria-label={"Scollega " + link.label}
                        onClick={() => remove(link)}
                      >
                        Scollega
                      </button>
                    )}
                    {live ? (
                      <CatalogDetail row={live} />
                    ) : (
                      (!hasLibrary || index) && (
                        <small>
                          Edizione non disponibile · {link.revision.slice(0, 8)}
                        </small>
                      )
                    )}
                  </li>
                );
              })}
            </ul>
          )}
          {remove && links.length > 0 && (
            <p>
              Scollegare una voce conserva i campi compilati e le preparazioni.
            </p>
          )}
          {add && index && (
            <>
              <div className="origin-grid">
                <label>
                  Categoria
                  <select
                    value={kind}
                    onChange={(e) => {
                      select(e.target.value);
                      more(6);
                    }}
                  >
                    <option value="">Tutte le categorie</option>
                    {categories.map((c) => (
                      <option key={c} value={c}>
                        {group(c)}
                      </option>
                    ))}
                  </select>
                </label>
                <label>
                  Manuale
                  <select
                    value={source}
                    onChange={(e) => {
                      filter(e.target.value);
                      more(6);
                    }}
                  >
                    <option value="">Tutti i volumi ({sources.length})</option>
                    {sources.map((s) => (
                      <option key={s}>{s}</option>
                    ))}
                  </select>
                </label>
              </div>
              <label>
                Cerca nei manuali
                <input
                  type="search"
                  value={query}
                  onChange={(e) => {
                    find(e.target.value);
                    more(6);
                  }}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") e.preventDefault();
                  }}
                />
              </label>
              <p role="status">
                {disabled
                  ? "Caricamento…"
                  : results.length
                    ? results.length + " risultati"
                    : "Nessuna voce trovata"}
              </p>
              <ul aria-label="Risultati dei manuali">
                {results.slice(0, limit).map((r) => {
                  const selected = links.some((l) => sameEntry(r, l));
                  const compatible = acceptsSubclass(r, characterClass);
                  return (
                    <li key={r.entry}>
                      <div>
                        <strong>{r.label}</strong>
                        <small>
                          {r.source} · {r.description}
                        </small>
                      </div>
                      <button
                        type="button"
                        disabled={disabled || selected || !compatible}
                        aria-label={
                          (selected ? "Collegato " : "Aggiungi ") + r.label
                        }
                        onClick={() => add(r)}
                      >
                        {selected
                          ? "Collegato"
                          : r.category === "spell"
                            ? "Al grimorio"
                            : "Aggiungi"}
                      </button>
                      {r.category === "baseitem" &&
                        /^(LA|MA|HA)\|/.test(r.itemType ?? "") && (
                          <button
                            type="button"
                            disabled={disabled}
                            onClick={() => add(r, true)}
                          >
                            Indossa e aggiorna CA
                          </button>
                        )}
                      {!compatible && (
                        <small>Richiede la classe {r.className}.</small>
                      )}
                      <CatalogDetail row={r} />
                    </li>
                  );
                })}
              </ul>
              {results.length > limit && (
                <button type="button" onClick={() => more(limit + 6)}>
                  Mostra altri risultati
                </button>
              )}
            </>
          )}
        </>
      )}
    </details>
  );
}
