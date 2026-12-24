import type { Guidance } from "../../packages/domain/guidance";
import { spellKey, modeKey } from "../../packages/domain/magic";
import {
  grantsFeat,
  characterOptions,
} from "../../packages/domain/character-options";
import { useEffect, useState } from "react";
import { CatalogDetail } from "./catalog-detail";
import { hasLibrary, sheetIndex } from "./static-catalog";
import type { Origins } from "./sheet-origins";
import kinds from "../../packages/domain/catalog-kinds.json";
import {
  originFields,
  slotFor,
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

const identity = {
  class: originFields.class,
  race: originFields.race,
  background: originFields.background,
  feat: originFields.feat,
  subclass: "Sottoclasse",
};
type Origin = keyof typeof identity;
const isOrigin = (key: string) => Object.hasOwn(identity, key);
const gear = [
  "baseitem",
  "item",
  "magicvariant",
  "itemGroup",
  "weapon",
  "armor",
  "tool",
];
const itemFilters = [
  { id: "weapons", label: "Armi", types: ["M", "R"] },
  {
    id: "armor-shields",
    label: "Armature e scudi",
    types: ["LA", "MA", "HA", "S"],
  },
  { id: "tools", label: "Strumenti", types: ["AT", "T", "INS", "GS"] },
];
function matchesCategory(row: Row, kind: string) {
  if (!kind) return true;
  if (kind === "equipment") return gear.includes(row.category);
  const filter = itemFilters.find((f) => f.id === kind);
  return filter
    ? gear.includes(row.category) &&
        filter.types.includes(row.itemType?.split("|")[0] ?? "")
    : row.category === kind;
}
const titles = {
  identity: "Origini e classe",
  gear: "Equipaggiamento e capacità",
  magic: "Grimorio",
};

function OriginMenu({
  category,
  rows,
  link,
  label,
  free,
  allowManual,
  characterClass,
  add,
  setText,
  disabled,
}: {
  category: Origin;
  rows: Row[];
  link?: BookRef;
  label: string;
  free: boolean;
  allowManual: boolean;
  characterClass: string;
  add: (choice: BookChoice) => void;
  setText: (value: string) => void;
  disabled?: boolean;
}) {
  const [manual, write] = useState(false);
  const choices = rows.filter(
    (r) =>
      r.category === category && (free || acceptsSubclass(r, characterClass)),
  );
  const current = link && choices.find((r) => sameEntry(r, link));
  const title = identity[category];
  const missing = !free && category === "subclass" && !characterClass;
  const custom = manual && !link && (free || category !== "feat");
  return (
    <div>
      <label>
        {title}
        <select
          aria-label={title}
          disabled={
            disabled ||
            (!free &&
              category === "feat" &&
              (choices.length === 0 || (choices.length === 1 && !!current)))
          }
          value={custom ? "manual" : (current?.entry ?? (label ? "saved" : ""))}
          onChange={(event) => {
            const value = event.target.value;
            const row = choices.find((r) => r.entry === value);
            write(value === "manual");
            if (row) add(row);
            else setText(value === "manual" ? label : "");
          }}
        >
          <option value="">
            {missing ? "Prima scegli la classe" : "Da scegliere"}
          </option>
          {label && !current && !custom && (
            <option value="saved" disabled>
              {label} · salvata
            </option>
          )}
          {choices.map((r) => (
            <option key={r.entry} value={r.entry}>
              {r.label}
            </option>
          ))}
          {allowManual && (free || category !== "feat") && (
            <option value="manual">Inserisci a mano…</option>
          )}
        </select>
      </label>
      {!free && choices.length > 0 && link && !current && (
        <small role="alert">
          Scelta incompatibile con classe, livello o background. Cambia opzione
          o passa a Libera.
        </small>
      )}
      {custom && (
        <input
          aria-label={title + " (manuale)"}
          value={label}
          maxLength={100}
          onChange={(e) => setText(e.target.value)}
        />
      )}
      {current ? (
        <>
          <small>
            {current.source} · {current.description}
          </small>
          <CatalogDetail key={current.entry} row={current} />
        </>
      ) : (
        !missing && (
          <small>
            {category === "feat" && !free
              ? choices.length
                ? "Scegli 1 tra " + choices.length + " opzioni del background"
                : "Scegli un background con un talento previsto."
              : choices.length + " opzioni"}
          </small>
        )
      )}
    </div>
  );
}

export function SheetLibrary({
  section,
  stage,
  creating = false,
  wizardBook = false,
  masteryCount = 0,
  links,
  characterClass = "",
  guidedClass,
  guide,
  setOption,
  add,
  remove,
  disabled,
  fields,
  origins,
  setText,
  children,
}: {
  masteryCount?: number;
  creating?: boolean;
  wizardBook?: boolean;
  stage?: "class" | "race" | "background" | "features";
  section?: keyof typeof titles;
  links: BookRef[];
  characterClass?: string;
  guidedClass?: string[];
  guide?: Guidance;
  setOption?: (name: string, value: string) => void;
  add?: (choice: BookChoice, equip?: boolean, granted?: BookChoice) => void;
  remove?: (choice: BookRef) => void;
  disabled?: boolean;
  fields?: Record<string, string>;
  origins?: Origins;
  setText?: (category: Origin, value: string) => void;
  children?: React.ReactNode;
}) {
  const [open, show] = useState(!!section);
  const [version, retry] = useState(0);
  const [index, set] = useState<Row[] | null>();
  const [query, find] = useState("");
  const [kind, select] = useState(
    section === "gear" && stage !== "features" ? "equipment" : "",
  );
  const [source, filter] = useState("");
  const [extras, includeExtras] = useState(false);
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
  if (section ? !hasLibrary : !links.length) return null;
  const rows = open && index ? index : [];
  const free = fields?.[modeKey] !== "Guidata";
  const options = characterOptions(
    rows,
    characterClass,
    Number(fields?.Livello || 1),
    origins?.background?.label || fields?.Background || "",
    { ...fields, Specie: origins?.race?.label || fields?.Specie || "" },
    links,
    guide?.className ? guide : undefined,
  );
  const magic = section === "magic";
  const progress = guide?.progress ?? options.progression;
  // A subclass can grant spellcasting even if the base class has no slots.
  const maxLevel = progress
    ? progress.slots.findLastIndex(Boolean) + 1
    : Number(fields?.Livello) === 1
      ? 1
      : 9;
  const incompatible = savedFeatIssues();
  function savedFeatIssues() {
    if (free || !index || section !== "gear") return [];
    return links.filter(
      (ref) =>
        ref.additionalFeat &&
        rows.some((r) => sameEntry(ref, r) && !options.feat(r, true)),
    );
  }
  const belongs = (category: string) =>
    magic
      ? category === "spell"
      : category !== "spell" &&
        !isOrigin(category) &&
        (stage !== "features" || !gear.includes(category));
  const saved = section
    ? links.filter((r) => belongs(r.category) || (!magic && r.additionalFeat))
    : links;
  function featureEligible(row: Row) {
    if (stage === "features" && !free && row.category !== "optionalfeature")
      return false;
    if (!guide?.className) return true;
    const level = Number(fields?.Livello || 1);
    if (row.category === "classFeature" || row.category === "subclassFeature")
      return (
        row.featureClass === guide.className &&
        (row.level ?? 1) <= level &&
        (!row.subclassShortName || row.subclassShortName === guide.subclass)
      );
    if (row.category === "optionalfeature" && row.featureType?.length)
      return (
        options.requirements(row) &&
        guide.features.some(
          (group) =>
            group.featureType.some((type) => row.featureType?.includes(type)) &&
            links.filter(
              (ref) =>
                ref.entry !== row.entry &&
                ref.category === "optionalfeature" &&
                rows.some(
                  (r) =>
                    sameEntry(r, ref) &&
                    group.featureType.some((t) => r.featureType?.includes(t)),
                ),
            ).length < (group.progression[level - 1] ?? 0),
        )
      );
    return true;
  }
  const available =
    !section || section === "identity"
      ? []
      : rows.filter(
          (r) =>
            (belongs(r.category) && featureEligible(r)) ||
            (!magic &&
              (free || stage !== "features") &&
              r.category === "feat" &&
              (free || options.feat(r, true))),
        );
  const sources = [...new Set(rows.map((r) => r.source.split("-")[0]))].sort();
  const categories = [...new Set(available.map((r) => r.category))].sort(
    (a, b) => group(a).localeCompare(group(b), "it"),
  );
  const term = normalize(query);
  const results = available.filter(
    (r) =>
      (!creating ||
        !magic ||
        (!guide?.fixed.has(spellKey(r.label)) &&
          ((r.level === 0 && (guide?.canAdd(r) ?? true)) ||
            (r.level === 1 &&
              guide?.canAdd(r) &&
              (wizardBook || guide.canAddGranted(r)))))) &&
      (!magic ||
        !guidedClass ||
        (guide?.className && !extras
          ? guide.canAdd(r) || links.some((link) => sameEntry(link, r))
          : (r.level ?? 0) <= maxLevel &&
            (extras ||
              !r.classes?.length ||
              guidedClass.some((name) => r.classes?.includes(name))))) &&
      (!kind ||
        (magic && guidedClass && Number(kind) > maxLevel) ||
        (magic ? String(r.level) === kind : matchesCategory(r, kind))) &&
      (!source || r.source.split("-")[0] === source) &&
      (!term ||
        normalize([r.label, r.alias, r.description].join(" ")).includes(term)),
  );
  const content = (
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
      {section === "identity" && add && setText && (
        <div className="origin-grid">
          {(Object.keys(identity) as Origin[]).map((category) => {
            if (
              stage &&
              category !== stage &&
              !(category === "feat" && stage === "background")
            )
              return null;
            if (category === "subclass" && !free && !options.subclass) {
              const saved = fields?.Sottoclasse;
              return (
                <div key={category}>
                  <small>
                    {characterClass
                      ? "Sottoclasse disponibile dal livello " +
                        options.subclassLevel +
                        "."
                      : "Scegli una classe per conoscere il livello della sottoclasse."}
                  </small>
                  {saved && (
                    <p>
                      Scelta precedente fuori livello · {saved}{" "}
                      <button
                        type="button"
                        disabled={disabled}
                        onClick={() => setText("subclass", "")}
                      >
                        Rimuovi sottoclasse
                      </button>
                    </p>
                  )}
                </div>
              );
            }
            const slot = slotFor(category);
            const link = links.find(
              (r) => r.category === category && !r.additionalFeat,
            );
            return (
              <OriginMenu
                free={free}
                allowManual={!creating}
                key={category}
                category={category}
                rows={
                  !free && category === "feat"
                    ? rows.filter(
                        (r) => r.category === "feat" && options.feat(r, false),
                      )
                    : rows
                }
                link={link}
                label={
                  (slot && origins?.[slot]?.label) ||
                  fields?.[identity[category]] ||
                  ""
                }
                characterClass={characterClass}
                add={(choice) => {
                  const grants =
                    rows.find((r) => r.entry === choice.entry)?.grants ?? [];
                  const matches =
                    !free && category === "background"
                      ? rows.filter((r) => grantsFeat(grants, r))
                      : [];
                  add(
                    choice,
                    false,
                    matches.length === 1 ? matches[0] : undefined,
                  );
                }}
                setText={(value) => setText(category, value)}
                disabled={disabled}
              />
            );
          })}
        </div>
      )}
      {!free &&
        section === "identity" &&
        (!stage || stage === "background") &&
        options.grants.length === 1 &&
        options.grants[0].includes("|") && (
          <small>
            Talento assegnato dal background ·{" "}
            {fields?.Talento || "verifica la voce nel manuale"}
          </small>
        )}
      {!free && section === "gear" && fields?.Livello === "1" && (
        <>
          {options.human && (
            <p>
              Umano · talento di origine aggiuntivo · {options.origins} di 1
            </p>
          )}
          {options.style && (
            <p>Stile di combattimento · {options.styles} di 1</p>
          )}
        </>
      )}
      {(section === "identity" || stage === "features") &&
        guide &&
        setOption && (
          <div className="origin-grid">
            {[
              ...((!stage || stage === "features") && guide.order.length
                ? [{ field: "Ordine", options: guide.order }]
                : []),
              ...guide.variants.filter(
                (v) =>
                  !stage ||
                  (v.field === "Opzione · " + fields?.Specie
                    ? stage === "race"
                    : stage === "features"),
              ),
            ].map(({ field, options }) => (
              <label key={field}>
                {field}
                <select
                  aria-label={field}
                  disabled={disabled}
                  value={
                    options.includes(fields?.[field] ?? "")
                      ? fields?.[field]
                      : ""
                  }
                  onChange={(event) => setOption(field, event.target.value)}
                >
                  <option value="">Scegli…</option>
                  {options.map((name) => (
                    <option key={name}>{name}</option>
                  ))}
                </select>
              </label>
            ))}
          </div>
        )}
      {stage === "features" && !free && add && index && (
        <>
          {[
            {
              show: options.human,
              label: "Talento di origine aggiuntivo",
              type: "O",
            },
            {
              show: options.style,
              label: "Stile di combattimento",
              type: "FS",
            },
          ].map(({ show, label, type }) => {
            if (!show) return null;
            const choices = rows.filter(
              (row) =>
                row.category === "feat" &&
                row.featType?.startsWith(type) &&
                options.feat(row, true),
            );
            const current = choices.find((row) =>
              links.some((link) => link.additionalFeat && sameEntry(link, row)),
            );
            return (
              <label key={type}>
                {label}
                <select
                  aria-label={label}
                  value={current?.entry ?? ""}
                  disabled={!!current || disabled}
                  onChange={(event) => {
                    const row = choices.find(
                      (r) => r.entry === event.target.value,
                    );
                    if (row) add({ ...row, additionalFeat: true });
                  }}
                >
                  <option value="">Scegli…</option>
                  {choices.map((row) => (
                    <option key={row.entry} value={row.entry}>
                      {row.label}
                    </option>
                  ))}
                </select>
                {current && <small>Per cambiare selezione usa Scollega.</small>}
              </label>
            );
          })}
        </>
      )}
      {stage === "features" && masteryCount > 0 && setOption && !free && (
        <div className="origin-grid">
          {Array.from({ length: masteryCount }, (_, i) => {
            const key = "Maestrie nelle armi";
            const selected = (fields?.[key] || "").split(", ");
            return (
              <label key={i}>
                Maestria nelle armi {i + 1}
                <select
                  value={selected[i] || ""}
                  onChange={(event) => {
                    selected[i] = event.target.value;
                    setOption(key, selected.join(", "));
                  }}
                >
                  <option value="">Scegli un’arma</option>
                  {rows
                    .filter(
                      (row) =>
                        row.category === "baseitem" &&
                        row.weaponCategory &&
                        !guide?.untrained(row),
                    )
                    .map((row) => (
                      <option
                        disabled={
                          selected.includes(row.label) &&
                          selected[i] !== row.label
                        }
                        key={row.entry}
                      >
                        {row.label}
                      </option>
                    ))}
                </select>
              </label>
            );
          })}
        </div>
      )}
      {magic && guide && (
        <>
          {!!guide.fixed.size && (
            <details>
              <summary>Magie concesse · {guide.fixed.size}</summary>
              {[...guide.fixed].map(([key, from]) => {
                const spell = rows.find(
                  (r) => r.category === "spell" && spellKey(r.label) === key,
                );
                return (
                  <div key={key}>
                    {spell?.label ?? key} · {from}
                    {spell && <CatalogDetail row={spell} />}
                  </div>
                );
              })}
            </details>
          )}
          {Number(fields?.Livello) > 1 && guide.invalid.length > 0 && (
            <p>
              Verifica origine, livello e quantità delle magie o passa a Libera
              · {guide.invalid.join(", ")}
            </p>
          )}
          {guide.variants.some(
            (v) => !v.options.includes(fields?.[v.field] ?? ""),
          ) && <p>Completa le opzioni di specie e talento.</p>}
        </>
      )}
      {incompatible.map((ref) => (
        <p role="alert" key={ref.entry}>
          {ref.label} · Verifica livello, classe, caratteristiche e talenti
          richiesti. Scollega la voce o passa a Libera.
        </p>
      ))}
      {!free && section === "gear" && !stage && (
        <small>
          Verifica i requisiti di campagna e l’addestramento prima di usare la
          dotazione. Possedere un’armatura non concede l’addestramento.
        </small>
      )}
      {magic && guidedClass && !progress && index && (
        <small>
          La classe base non indica slot. Verifica con il master le magie di
          sottoclasse, specie e talenti.
        </small>
      )}
      {magic && guidedClass && progress && Number(fields?.Livello) > 1 && (
        <div aria-live="polite">
          <p>
            Trucchetti di classe {progress.cantrips} · Preparati{" "}
            {progress.prepared} · Livello massimo {maxLevel}
          </p>
          {Array.from({ length: 9 }, (_, i) => {
            const total = Number(fields?.["Slot " + (i + 1) + " totali"] || 0);
            const spent = Number(fields?.["Slot " + (i + 1) + " spesi"] || 0);
            const expected = progress.slots[i] ?? 0;
            return (
              (total !== expected || spent > total || spent < 0) && (
                <p key={i}>
                  Slot di livello {i + 1} · previsti {expected}, indicati{" "}
                  {total}, spesi {spent}. Correggi i campi o verifica con il
                  master.
                </p>
              )
            );
          })}
        </div>
      )}
      {children}
      {section !== "identity" && saved.length > 0 && (
        <ul aria-label="Voci sulla scheda">
          {saved.map((link, i) => {
            const live = rows.find((r) => sameEntry(r, link));
            return (
              <li key={link.entry + link.revision + i}>
                <div>
                  <strong>{link.label}</strong>
                  <small>
                    {group(link.category)} · {link.source}
                    {magic &&
                      guide?.assigned.has(spellKey(link.label)) &&
                      " · " + guide.assigned.get(spellKey(link.label))}
                    {live &&
                      guide?.untrained(live) &&
                      " · Addestramento da verificare"}
                    {live &&
                      !link.additionalFeat &&
                      !featureEligible(live) &&
                      " · Verifica classe e livello"}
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
      {section !== "identity" && remove && saved.length > 0 && (
        <p>Scollegare una voce conserva i campi compilati e le preparazioni.</p>
      )}
      {section !== "identity" &&
        add &&
        index &&
        (stage !== "features" || free || available.length > 0) && (
          <>
            {magic && guidedClass && !creating && (
              <label>
                <input
                  type="checkbox"
                  checked={extras}
                  onChange={(e) => includeExtras(e.target.checked)}
                />
                Includi altre liste per specie e talenti
              </label>
            )}
            <div className="origin-grid">
              <label>
                {magic ? "Livello magia" : "Categoria"}
                <select
                  aria-label={magic ? "Livello magia" : "Categoria"}
                  value={
                    magic && guidedClass && Number(kind) > maxLevel ? "" : kind
                  }
                  onChange={(e) => {
                    select(e.target.value);
                    more(6);
                  }}
                >
                  <option value="">
                    {magic ? "Tutti i livelli" : "Tutte le categorie"}
                  </option>
                  {magic ? (
                    Array.from(
                      { length: guidedClass ? maxLevel + 1 : 10 },
                      (_, i) => (
                        <option key={i} value={i}>
                          {i ? "Livello " + i : "Trucchetti"}
                        </option>
                      ),
                    )
                  ) : (
                    <>
                      {stage !== "features" && (
                        <>
                          <option value="equipment">
                            Tutto l’equipaggiamento
                          </option>
                          {itemFilters.map((f) => (
                            <option key={f.id} value={f.id}>
                              {f.label}
                            </option>
                          ))}
                        </>
                      )}
                      {categories.map((c) => (
                        <option key={c} value={c}>
                          {c === "feat" ? "Talenti aggiuntivi" : group(c)}
                        </option>
                      ))}
                    </>
                  )}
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
              {magic ? "Cerca incantesimo" : "Cerca equipaggiamento e capacità"}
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

                return (
                  <li key={r.entry}>
                    <div>
                      <strong>{r.label}</strong>
                      <small>
                        {r.source} · {r.description}
                        {guide?.untrained(r) &&
                          " · Puoi possederlo. Verifica l’addestramento prima di usarlo."}
                      </small>
                    </div>
                    <button
                      type="button"
                      disabled={disabled || selected}
                      aria-label={
                        (selected ? "Collegato " : "Aggiungi ") + r.label
                      }
                      onClick={() =>
                        add(
                          r.category === "feat"
                            ? { ...r, additionalFeat: true }
                            : r,
                        )
                      }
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
  );
  if (section)
    return (
      <fieldset className="sheet-library" disabled={disabled}>
        <legend>
          {stage === "features"
            ? "Privilegi e talenti aggiuntivi"
            : titles[section]}
        </legend>
        {index && (
          <p>
            {sources.length} volumi ·{" "}
            {section === "identity"
              ? "Scegli le origini del personaggio"
              : magic
                ? "Aggiungi gli incantesimi da preparare"
                : stage === "features"
                  ? "Scelte disponibili per il personaggio"
                  : "Aggiungi oggetti o cerca altre capacità"}
          </p>
        )}
        {content}
      </fieldset>
    );
  return (
    <details
      className="sheet-library"
      onToggle={(e) => show(e.currentTarget.open)}
    >
      <summary>Regole e fonti · {links.length}</summary>
      {open && content}
    </details>
  );
}
