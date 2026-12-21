import {
  createContext,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { readDetail } from "./static-catalog";

type Value =
  string | number | boolean | null | Value[] | { [key: string]: Value };
export type Detail = {
  links: {
    entry: string;
    label: string;
    category: string;
    className?: string;
    classes?: string[];
    level?: number;
    source: string;
  }[];
  spell?: Record<string, string>;
  references: Record<
    string,
    { entry: string; label: string; requirements?: string }
  >;
  record: Record<string, Value>;
  lore?: Value[];
  features?: Value[];
  classes?: string[];
};
const References = createContext<Detail["references"]>({});
const Links = createContext<Detail["links"]>([]);
const OpenSpell = createContext<((entry: string) => void) | null>(null);

function SpellName({ uid }: { uid: string }) {
  const [name, source, display] = uid.split("|");
  const open = useContext(OpenSpell);
  const row = useContext(Links).find(
    (r) =>
      r.category === "spell" &&
      r.source === source?.toUpperCase() &&
      r.label.toLowerCase() === name.toLowerCase(),
  );
  if (!row || !open) return display || name;
  return (
    <button
      type="button"
      className="spell-link"
      onClick={() => open(row.entry)}
    >
      {display || row.label}
    </button>
  );
}

function SpellDialog({ entry, close }: { entry: string; close: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  const [data, set] = useState<Detail | null>();
  useEffect(() => {
    ref.current?.showModal();
    readDetail(entry)
      .then(set)
      .catch(() => set(null));
  }, [entry]);
  return (
    <dialog
      className="spell-dialog"
      aria-label="Dettagli incantesimo"
      ref={ref}
      onClose={close}
    >
      <button type="button" onClick={() => ref.current?.close()}>
        Chiudi
      </button>
      {data ? (
        <OpenSpell.Provider value={null}>
          <h3>{String(data.record.name)}</h3>
          <Reading data={data} />
        </OpenSpell.Provider>
      ) : (
        <p role="status">
          {data === null ? "Incantesimo non disponibile" : "Caricamento…"}
        </p>
      )}
    </dialog>
  );
}

function ClassChoices({ feature }: { feature: Record<string, Value> }) {
  const links = useContext(Links);
  const cls = feature.className;
  if (typeof cls !== "string") return null;
  if (feature.name === cls + " Subclass")
    return (
      <div className="subclass-options">
        {links
          .filter((r) => r.className === cls)
          .map((r) => (
            <CatalogDetail key={r.entry} row={r} nested />
          ))}
      </div>
    );
  if (!["Spellcasting", "Pact Magic"].includes(String(feature.name)))
    return null;
  const wizardList = ["Eldritch Knight", "Arcane Trickster"].includes(
    String(feature.subclassShortName),
  );
  const spells = links.filter(
    (r) =>
      r.classes?.includes(wizardList ? "Wizard" : cls) &&
      (!wizardList || (r.level ?? 0) <= 4),
  );
  return (
    <div className="class-spells">
      {wizardList && <p>Lista del Mago · fino al livello 4</p>}
      {Array.from({ length: 10 }, (_, level) => {
        const group = spells.filter((r) => r.level === level);
        if (!group.length) return null;
        return (
          <details key={level}>
            <summary>
              {level ? "Incantesimi di livello " + level : "Trucchetti"} (
              {group.length})
            </summary>
            {group.map((r) => (
              <SpellName key={r.entry} uid={r.label + "|" + r.source} />
            ))}
          </details>
        );
      })}
    </div>
  );
}

function Reference({ uid }: { uid: string }) {
  const row = useContext(References)[uid];
  return row ? <CatalogDetail row={row} nested /> : null;
}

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
  if (typeof value === "string") {
    if (!value.includes("{@spell ")) return plain(value);
    return value
      .split(/(\{@spell [^{}]+\})/g)
      .map((part, i) =>
        i % 2 ? <SpellName key={i} uid={part.slice(8, -1)} /> : plain(part),
      );
  }
  if (typeof value !== "object") return String(value);
  if (Array.isArray(value))
    return value.map((v, i) => <div key={i}>{content(v)}</div>);
  if (typeof value.type === "string" && value.type.startsWith("ref")) {
    const field = value.type.charAt(3).toLowerCase() + value.type.slice(4);
    const uid = value[field];
    if (typeof uid !== "string") return null;
    return (
      <Reference
        uid={(field === "optionalfeature" ? "optfeature" : field) + "|" + uid}
      />
    );
  }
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
        {value.className && <ClassChoices feature={value} />}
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
  const { record, lore, features, references, classes } = data;
  const isClass = !!(features || record.classSource || record.featureType);
  const requirements =
    references["optfeature|" + record.name + "|" + record.source]?.requirements;
  const blocks =
    isClass || data.spell
      ? []
      : Object.entries(record).filter(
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
    <Links.Provider value={data.links}>
      <References.Provider value={references}>
        <div className="catalog-reading" lang="en">
          {data.spell && (
            <dl className="spell-facts" lang="it">
              {Object.entries(data.spell).map(([label, value]) => (
                <div key={label}>
                  <dt>{label}</dt>
                  <dd>{content(value)}</dd>
                </div>
              ))}
            </dl>
          )}
          {data.classes && <p>{data.classes.join(", ")}</p>}
          {requirements && <p>{requirements}</p>}
          {content(lore)}
          {features && <ClassInfo record={record} />}
          {content(record.entries)}
          {data.spell && content(record.entriesHigherLevel)}
          {record.className && <ClassChoices feature={record} />}
          {content(features)}
          {blocks.map(([key, value]) => (
            <section key={key}>
              <h4>{key.replace(/([a-z])([A-Z])/g, "$1 $2")}</h4>
              {content(value)}
            </section>
          ))}
          <details lang="it">
            <summary>Dati originali</summary>
            <pre>
              {JSON.stringify({ record, lore, features, classes }, null, 2)}
            </pre>
          </details>
        </div>
      </References.Provider>
    </Links.Provider>
  );
}

function ClassInfo({ record }: { record: Detail["record"] }) {
  const die = record.hd;
  const tables = record.classTableGroups ?? record.subclassTableGroups;
  const saves = record.proficiency;
  return (
    <>
      {die && typeof die === "object" && !Array.isArray(die) && (
        <p>Dado vita · d{content(die.faces)}</p>
      )}
      {Array.isArray(saves) && (
        <p>Tiri salvezza · {saves.join(", ").toUpperCase()}</p>
      )}
      {record.spellcastingAbility && (
        <p>
          Caratteristica da incantatore ·{" "}
          {String(record.spellcastingAbility).toUpperCase()}
        </p>
      )}
      {record.startingEquipment && (
        <>
          <h4>Equipaggiamento iniziale</h4>
          {content(record.startingEquipment)}
        </>
      )}
      {Array.isArray(tables) &&
        tables.map((table, i) => {
          if (!table || typeof table !== "object" || Array.isArray(table))
            return null;
          const rows = table.rows ?? table.rowsSpellProgression;
          if (!Array.isArray(rows) || !Array.isArray(table.colLabels))
            return null;
          return (
            <details key={i}>
              <summary>
                {content(table.title ?? "Progressione per livello")}
              </summary>
              {content({
                colLabels: ["Livello", ...table.colLabels],
                rows: rows.map((row, n) => [
                  n + 1,
                  ...(Array.isArray(row) ? row : [row]),
                ]),
              })}
            </details>
          );
        })}
    </>
  );
}

export function CatalogDetail({
  row,
  nested = false,
}: {
  row: { entry: string; label: string; requirements?: string };
  nested?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [spell, showSpell] = useState<string>();
  const [data, setData] = useState<Detail | null>();
  useEffect(() => {
    if (!open) return;
    const controller = new AbortController();
    readDetail(row.entry)
      .then((value) => {
        if (!controller.signal.aborted) setData(value);
      })
      .catch(() => {
        if (!controller.signal.aborted) setData(null);
      });
    return () => controller.abort();
  }, [open, row]);
  return (
    <details
      className={nested ? "catalog-option" : "catalog-detail"}
      onToggle={(e) => {
        setOpen(e.currentTarget.open);
        if (!e.currentTarget.open) setData(undefined);
      }}
    >
      <summary aria-label={"Leggi " + row.label}>
        {nested ? (
          <>
            {row.label}
            {row.requirements && <small>{row.requirements}</small>}
          </>
        ) : (
          "Leggi la voce"
        )}
      </summary>
      {open &&
        (data ? (
          nested && !data.features ? (
            <div>{content(data.record.entries)}</div>
          ) : (
            <OpenSpell.Provider value={showSpell}>
              <Reading data={data} />
              {spell && (
                <SpellDialog entry={spell} close={() => showSpell(undefined)} />
              )}
            </OpenSpell.Provider>
          )
        ) : data === null ? (
          <p role="alert">Voce non disponibile. Riapri per riprovare.</p>
        ) : (
          <p role="status">Caricamento…</p>
        ))}
    </details>
  );
}
