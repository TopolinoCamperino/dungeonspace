import {
  createContext,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { Artwork, Gallery } from "./catalog-art";
import { readDetail } from "./static-catalog";

import { presentation } from "./catalog-presentation";
const Media = createContext(false);
export type Value =
  string | number | boolean | null | Value[] | { [key: string]: Value };
export type Detail = {
  art?: string[];
  media?: boolean;
  category: string;
  body?: Value;
  links: {
    code?: string;
    group?: string;
    itemType?: string;
    script?: string;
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
const OpenEntry = createContext<((entry: string) => void) | null>(null);

const lookupCache = new WeakMap<Detail["links"], Map<string, string | null>>();
function lookup(links: Detail["links"]) {
  let map = lookupCache.get(links);
  if (map) return map;
  map = new Map();
  for (const r of links) {
    const kind = ["baseitem", "magicvariant", "itemGroup"].includes(r.category)
      ? "item"
      : r.category === "monster"
        ? "creature"
        : r.category === "optionalfeature"
          ? "optfeature"
          : r.category === "tableGroup"
            ? "table"
            : r.category;
    const key = [kind, r.code ?? r.label, r.group ?? "", r.source]
      .join("|")
      .toLowerCase();
    map.set(key, map.has(key) ? null : r.entry);
  }
  lookupCache.set(links, map);
  return map;
}
function LinkedName({ uid, kind = "spell" }: { uid: string; kind?: string }) {
  const [name, second, third, fourth] = uid.split("|");
  const grouped = kind === "deity" || kind === "card";
  const label = (grouped ? fourth : third) || name;
  const open = useContext(OpenEntry);
  const entry = lookup(useContext(Links)).get(
    [kind, name, grouped ? second : "", grouped ? third : second]
      .join("|")
      .toLowerCase(),
  );
  if (!entry || !open) return label;
  return (
    <button type="button" className="spell-link" onClick={() => open(entry)}>
      {label}
    </button>
  );
}

export function EntryDialog({
  entry,
  close,
}: {
  entry: string;
  close: () => void;
}) {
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
      aria-label={
        data && !data.spell ? "Dettagli voce" : "Dettagli incantesimo"
      }
      ref={ref}
      onClose={close}
    >
      <button type="button" onClick={() => ref.current?.close()}>
        Chiudi
      </button>
      {data ? (
        <OpenEntry.Provider value={null}>
          <h3>{String(data.record.name ?? data.record.abbreviation)}</h3>
          <Reading data={data} />
        </OpenEntry.Provider>
      ) : (
        <p role="status">
          {data === null ? "Voce non disponibile" : "Caricamento…"}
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
              <LinkedName key={r.entry} uid={r.label + "|" + r.source} />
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
  const markers: Record<string, string> = {
    h: "Hit: ",
    hom: "Hit or Miss: ",
    actSaveFail: "Failure: ",
    actSaveSuccess: "Success: ",
    actSaveSuccessOrFail: "Success or Failure: ",
    actTrigger: "Trigger: ",
    actResponse: "Response: ",
    recharge: "(Recharge 6)",
  };
  text = text.replace(/\{@(\w+)\}/g, (_, tag) => markers[tag] ?? "");
  let before;
  do {
    before = text;
    text = text.replace(
      /\{@(\w+) ([^{}]*)\}/g,
      (_, tag: string, body: string) => {
        const [name, second, display] = body.split("|");
        if (tag === "recharge") return "(Recharge " + name + "–6)";
        if (tag === "actSave") return name.toUpperCase() + " Saving Throw: ";
        if (tag === "actSaveFailBy") return "Failure by " + name + " or more: ";
        if (tag === "atk" || tag === "atkr")
          return (
            (name.includes("m")
              ? name.includes("r")
                ? "Melee or Ranged"
                : "Melee"
              : "Ranged") + " Attack Roll: "
          );
        if (tag === "area" || tag === "5etools" || tag === "tip") return name;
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

function EmbeddedArtwork({ value }: { value: Record<string, Value> }) {
  const enabled = useContext(Media);
  const href = value.href;
  if (
    !enabled ||
    !href ||
    typeof href !== "object" ||
    Array.isArray(href) ||
    typeof href.path !== "string"
  )
    return null;
  return (
    <Artwork
      path={href.path}
      title={typeof value.title === "string" ? plain(value.title) : undefined}
    />
  );
}
function content(value: Value | undefined): ReactNode {
  if (value == null) return null;
  if (typeof value === "string") {
    if (!value.includes("{@")) return plain(value);
    return value
      .replace(/\{@(?:i|b|note) ((?:[^{}]|\{[^{}]*\})*)\}/g, "$1")
      .split(
        /(\{@(?:spell|condition|status|action|item|itemMastery|itemProperty|feat|race|creature|variantrule|optfeature|table|legendaryGroup|hazard|trap|sense|language|object|facility|background|card|deity|reward|skill|disease|class) [^{}]+\})/g,
      )
      .map((part, i) =>
        i % 2 ? (
          <LinkedName
            key={i}
            kind={part.slice(2, part.indexOf(" "))}
            uid={part.slice(part.indexOf(" ") + 1, -1)}
          />
        ) : (
          plain(part)
        ),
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
  if (value.type === "image") return <EmbeddedArtwork value={value} />;
  if (value.type === "gallery") return content(value.images);
  if (value.type === "statblock")
    return (
      <LinkedName
        kind={String(value.tag)}
        uid={value.name + "|" + value.source}
      />
    );
  if (value.type === "abilityDc" || value.type === "abilityAttackMod")
    return (
      <p>
        {content(value.name)} · {value.type === "abilityDc" ? "DC = 8 + " : ""}
        proficiency bonus + {content(value.attributes)} modifier
      </p>
    );
  if (value.type === "spellcasting") {
    const groups = [
      ["daily", "giorno"],
      ["restLong", "riposo lungo"],
      ["legendary", "azioni leggendarie"],
      ["recharge", "ricarica"],
    ];
    return (
      <section>
        <h4>{content(value.name)}</h4>
        {content(value.headerEntries)}
        {value.will &&
          !(Array.isArray(value.hidden) && value.hidden.includes("will")) && (
            <div>
              <b>A volontà</b>
              {content(value.will)}
            </div>
          )}
        {groups.map(([key, label]) => {
          const group = value[key];
          if (
            !group ||
            typeof group !== "object" ||
            (Array.isArray(value.hidden) && value.hidden.includes(key))
          )
            return null;
          return Object.entries(group).map(([count, spells]) => (
            <div key={key + count}>
              <b>
                {count.replace("e", "")} / {label}
                {count.endsWith("e") ? " ciascuno" : ""}
              </b>
              {content(spells)}
            </div>
          ));
        })}
      </section>
    );
  }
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
          {Array.isArray(value.colLabelRows) ? (
            <thead>
              {value.colLabelRows.map((row, i) => (
                <tr key={i}>
                  {Array.isArray(row) &&
                    row.map((v, j) => (
                      <th
                        key={j}
                        colSpan={
                          typeof v === "object" && v && !Array.isArray(v)
                            ? Number(v.width ?? 1)
                            : 1
                        }
                      >
                        {content(v)}
                      </th>
                    ))}
                </tr>
              ))}
            </thead>
          ) : (
            Array.isArray(value.colLabels) && (
              <thead>
                <tr>
                  {value.colLabels.map((v, i) => (
                    <th key={i}>{content(v)}</th>
                  ))}
                </tr>
              </thead>
            )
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
        {content(value.footnotes)}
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
  return content(value.text ?? value.special);
}

export function Reading({ data }: { data: Detail }) {
  const [raw, showRaw] = useState(false);
  const { record, lore, features, references, classes } = data;
  const { facts, sections } = presentation(data);
  const stats = data.spell ?? facts;
  const requirements =
    references["optfeature|" + record.name + "|" + record.source]?.requirements;
  return (
    <Media.Provider value={!!data.media}>
      <Links.Provider value={data.links}>
        <References.Provider value={references}>
          <div className="catalog-reading" lang="en">
            {!!Object.keys(stats).length && (
              <dl className="spell-facts" lang="it">
                {Object.entries(stats).map(([label, value]) => (
                  <div
                    key={label}
                    className={
                      label === "Caratteristiche" ? "ability-scores" : undefined
                    }
                  >
                    <dt>{label}</dt>
                    {label === "Caratteristiche" ? (
                      value
                        .split(" · ")
                        .map((score) => <dd key={score}>{score}</dd>)
                    ) : (
                      <dd>{content(value)}</dd>
                    )}
                  </div>
                ))}
              </dl>
            )}
            {data.classes && <p>{data.classes.join(", ")}</p>}
            {requirements && <p>{requirements}</p>}
            {data.art && <Gallery paths={data.art} />}
            {content(lore)}
            {features && <ClassInfo record={record} />}
            {data.category === "gallery" && data.art
              ? null
              : content(data.body)}
            {data.spell && content(record.entriesHigherLevel)}
            {record.className && <ClassChoices feature={record} />}
            {content(features)}
            {sections.map(([key, value]) => (
              <section key={key}>
                {key && <h4>{key}</h4>}
                {content(value)}
              </section>
            ))}
            <details
              lang="it"
              onToggle={(event) => showRaw(event.currentTarget.open)}
            >
              <summary>Dati originali</summary>
              {raw && (
                <pre>
                  {JSON.stringify({ record, lore, features, classes }, null, 2)}
                </pre>
              )}
            </details>
          </div>
        </References.Provider>
      </Links.Provider>
    </Media.Provider>
  );
}

/** The entry of a spell named by another entry. */
export const spellEntry = (data: Detail, name: string, source: string) =>
  lookup(data.links).get(["spell", name, "", source].join("|").toLowerCase());

/** Names inside open the entry they speak of. */
export function Linked({
  data,
  children,
}: {
  data: Detail;
  children: ReactNode;
}) {
  const [entry, show] = useState<string>();
  return (
    <Links.Provider value={data.links}>
      <References.Provider value={data.references}>
        <OpenEntry.Provider value={show}>
          {children}
          {entry && (
            <EntryDialog
              key={entry}
              entry={entry}
              close={() => show(undefined)}
            />
          )}
        </OpenEntry.Provider>
      </References.Provider>
    </Links.Provider>
  );
}

/** A piece of an entry, written as in the manual. */
export function Passage({ value }: { value: unknown }) {
  return (
    <div className="catalog-reading" lang="en">
      {content(value as Value)}
    </div>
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
            <div>{content(data.body)}</div>
          ) : (
            <Linked data={data}>
              <Reading data={data} />
            </Linked>
          )
        ) : data === null ? (
          <p role="alert">Voce non disponibile. Riapri per riprovare.</p>
        ) : (
          <p role="status">Caricamento…</p>
        ))}
    </details>
  );
}
