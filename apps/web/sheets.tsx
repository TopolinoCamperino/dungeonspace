import { Relic } from "./relics";
import { Figure } from "./figure";
import { tilt } from "./tilt";
import {
  kitItem,
  kitKey as kitKeyOf,
  kitPick,
  looseItems,
  toolChoices,
} from "../../packages/domain/tools";
import {
  kits,
  ancestry,
  traits,
  equipment,
  outfit,
  type Item,
} from "../../packages/domain/level-one";
import { Portrait } from "./portrait";
import { characterOptions } from "../../packages/domain/character-options";
import { readCharacters, readSheets, useSheetWindows } from "./sheet-window";
import { guidance, type Source } from "../../packages/domain/guidance";
import { randomCharacter } from "../../packages/domain/random-character";
import { ScoreBuilder } from "./score-builder";
import {
  allocation,
  scoreDraft,
  scoreFields,
  validScores,
  type Allocation,
  type ScoreDraft,
} from "../../packages/domain/scores";
import {
  campaignLevels,
  checkMagic,
  automaticMagic,
  modeKey,
  spellList,
} from "../../packages/domain/magic";
import {
  sheetIndex,
  characterRules,
  hasLibrary,
  readDetail,
} from "./static-catalog";
import {
  wearArmor,
  backgroundRule,
  bookRefs,
  importChoice,
  slotFor,
  originFields,
  sameEntry,
  type BookRef,
} from "../../packages/domain/sheet-library";
import { SheetLibrary } from "./sheet-library";
import { reveal } from "./reveal";
import { useEffect, useRef, useState } from "react";
import type { SupabaseClient } from "@supabase/supabase-js";
import { SheetOrigins, OriginHistory, type Origins } from "./sheet-origins";
import { SpellPicker, SpellSources, type Spellbook } from "./spellbook";
import { AutomaticMagic, identity, SheetPreview } from "./sheet-preview";
import { Chapter, SheetDetails } from "./sheet-details";
import {
  backgrounds,
  classSkillCount,
  classes,
  initialValues,
  masteryCount,
  rankKey,
  speciesRules,
  lookup,
} from "../../packages/domain/creation";
import "./sheets.css";
import {
  stats,
  manual,
  values,
  explain,
  inFeet,
  measure,
  adjustments,
  rest,
  proficiency,
} from "../../packages/domain/sheet";
type Fields = Record<string, string>;
export type Sheet = {
  sheet_id: string;
  revision: number;
  author: string;
  reason: string;
  player: string;
  /** The character of another player. */
  readOnly?: boolean;
  /** Only in the list of the player: where the character is now. */
  campaign_id?: string | null;
  campaign?: string | null;
  data: {
    formula: string;
    abilities?: Allocation;
    fields: Fields;
    origins?: Origins;
    library?: BookRef[];
    spellbook?: Spellbook;
  };
};
function fresh(uid: string): Sheet {
  return {
    sheet_id: crypto.randomUUID(),
    revision: 0,
    author: uid,
    player: uid,
    reason: "Creazione personaggio",
    data: {
      formula: "manual-v1",
      fields: {
        Nome: "",
        [modeKey]: "Guidata",
        Livello: "1",
        "Unità di misura": "ft",
        ...Object.fromEntries(stats.map((s) => [s, "10"])),
      },
    },
  };
}
/** The linked entries whose rules guide the choices. */
const keyOfRules = (links: BookRef[]) =>
  JSON.stringify(
    links.filter((r) =>
      [
        "class",
        "subclass",
        "race",
        "background",
        "feat",
        "optionalfeature",
      ].includes(r.category),
    ),
  );
const readRecord = async (entry: string) => (await readDetail(entry)).record;
const steps = [
  "Classe",
  "Specie",
  "Background",
  "Caratteristiche",
  "Competenze",
  "Talenti e privilegi",
  "Magia",
  "Equipaggiamento",
  "Identità",
  "Riepilogo e scheda",
];
const stages = [
  "class",
  "race",
  "background",
  undefined,
  undefined,
  "features",
] as const;

export function Sheets({
  db,
  cid: desk,
  uid,
  players = [],
  names = {},
  canAssign = false,
  home,
  forge,
}: {
  db: SupabaseClient;
  /** The campaign whose sheets are listed. Without it, those of the player. */
  cid?: string;
  uid: string;
  players?: string[];
  /** How the players are called, when known. */
  names?: Record<string, string>;
  canAssign?: boolean;
  home?: {
    open: boolean;
    /** Changes when a campaign may have given back its characters. */
    version: number;
  };
  /** Only the guided creation, started at once, for who has to join with it. */
  forge?: { done: (saved: Sheet) => void; cancel: () => void };
}) {
  const [extraBackground, setBackground] =
    useState<ReturnType<typeof backgroundRule>>();
  const [visible, toggle] = useState(false),
    [list, set] = useState<Sheet[]>([]),
    [sheet, edit] = useState<Sheet>(),
    [versions, history] = useState<Sheet[]>([]),
    [error, warn] = useState(""),
    [busy, wait] = useState(false),
    [step, go] = useState(0),
    [refresh, update] = useState(0),
    [known, know] = useState(false);
  const windows = useSheetWindows();
  const place = (s?: Sheet) => desk ?? s?.campaign_id ?? null;
  const cid = place(sheet);
  const jumpTarget = useRef<number | undefined>(undefined);
  const [visited, visit] = useState<number[]>([]);
  const [drawn, draw] = useState(false),
    [drawing, setDrawing] = useState(false);
  const [toolRows, setTools] = useState<Awaited<ReturnType<typeof sheetIndex>>>(
    [],
  );
  const dialog = useRef<HTMLDialogElement>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const creating = sheet?.revision === 0;
  useEffect(() => {
    if (!creating || !dialog.current) return;
    if (!dialog.current.open) dialog.current.showModal();
    dialog.current.scrollTop = 0;
    heading.current?.focus();
    const tab = dialog.current.querySelector<HTMLElement>(
      "li[aria-current=step]",
    );
    if (tab && tab.parentElement)
      tab.parentElement.scrollLeft =
        tab.offsetLeft -
        tab.parentElement.offsetLeft -
        (tab.parentElement.clientWidth - tab.offsetWidth) / 2;
  }, [creating, step]);
  useEffect(() => {
    if (!(desk ? visible : home?.open)) return;
    let active = true;
    void (desk ? readSheets(db, desk) : readCharacters(db)).then((rows) => {
      if (!active) return;
      if (!rows) {
        warn(desk ? "Schede non disponibili." : "Personaggi non disponibili.");
        return;
      }
      know(true);
      set(rows);
      windows.refresh(rows);
    });
    return () => {
      active = false;
    };
  }, [db, desk, visible, home?.open, home?.version, refresh, windows]);
  const begin = useRef(startEditing);
  useEffect(() => {
    begin.current = startEditing;
  });
  // An open sheet can be edited here, unless another edit is under way.
  const free = !sheet,
    forging = !!forge;
  useEffect(() => {
    if (!free || forging) return;
    return windows.lend({
      cid: desk,
      edit: (s) => {
        begin.current(s);
        if (desk) reveal("schede");
      },
    });
  }, [free, forging, desk, windows]);
  useEffect(() => {
    if (forging) start();
    // Only when the page asks for it.
  }, [forging]);
  const fields = sheet?.data.fields ?? {};
  const inventory = useRef(new Map<string, Item>());
  const previous = useRef<Fields>({});
  const [scores, setScores] = useState<ScoreDraft>();
  const links = bookRefs(sheet?.data.library);
  const learned = links.filter((r) => r.category === "spell");
  const originsOf = sheet?.data.origins;
  const rule = lookup(classes, originsOf?.class?.label || fields.Classe);
  const backgroundName =
    originsOf?.background?.label || fields.Background || "";
  const background = lookup(
    extraBackground &&
      links.some(
        (r) =>
          r.category === "background" && r.label === extraBackground.names[0],
      )
      ? [extraBackground, ...backgrounds]
      : backgrounds,
    originsOf?.background?.label || fields.Background,
  );
  const classSkills = classSkillCount(rule);
  const [catalog, setCatalog] = useState<{
    cid: string | null;
    levels: Map<string, number>;
  }>();
  const needLevels =
    !!sheet &&
    (!hasLibrary || !!sheet.data.spellbook) &&
    (!creating || step >= 6);
  useEffect(() => {
    if (!needLevels || !cid) return;
    const controller = new AbortController();
    void db
      .rpc("compendium_page", {
        cid,
        book: "XPHB",
        kind: "spell",
        download: true,
      })
      .abortSignal(controller.signal)
      .then(({ data, error }) => {
        if (!controller.signal.aborted && !error && Array.isArray(data?.rows))
          setCatalog({ cid, levels: campaignLevels(data.rows) });
      });
    return () => controller.abort();
  }, [db, cid, needLevels]);
  const spells = spellList(
    sheet?.data.spellbook,
    learned,
    catalog?.cid === cid ? catalog.levels : new Map(),
  );
  const rulesKey = keyOfRules(links);
  const [loaded, setLoaded] = useState<{
    key: string;
    rows: Source[] | null;
  }>();
  const [attempt, retryRules] = useState(0);
  useEffect(() => {
    if (!hasLibrary || rulesKey === "[]") return;
    let active = true;
    characterRules(JSON.parse(rulesKey)).then(
      (rows) => {
        if (active) setLoaded({ key: rulesKey, rows });
      },
      () => {
        if (active) setLoaded({ key: rulesKey, rows: null });
      },
    );
    return () => {
      active = false;
    };
  }, [rulesKey, attempt]);
  const guiding = hasLibrary && fields[modeKey] === "Guidata";
  const waiting =
    guiding && rulesKey !== "[]" && (loaded?.key !== rulesKey || !loaded.rows);
  useEffect(() => {
    if (!hasLibrary || !creating) return;
    let active = true;
    sheetIndex().then(
      (rows) => {
        if (active) setTools(rows);
      },
      () => {
        if (active) warn("Strumenti non disponibili. Riprova dal catalogo.");
      },
    );
    return () => {
      active = false;
    };
  }, [creating, attempt]);
  const sources = loaded?.key === rulesKey ? (loaded.rows ?? []) : [];
  const tools = toolChoices(toolRows, sources, fields);
  const guide =
    guiding && loaded?.key === rulesKey && loaded.rows
      ? guidance(loaded.rows, fields, spells, background?.skills, tools.shared)
      : undefined;
  function featIssue() {
    if (!guiding || !creating) return;
    const rows = (loaded?.key === rulesKey ? (loaded.rows ?? []) : []).map(
      (r) => ({ ...r, source: r.source || "" }),
    );
    const options = characterOptions(
      rows,
      fields.Classe,
      1,
      backgroundName,
      fields,
      links,
    );
    const primary = links.find(
      (r) => r.category === "feat" && !r.additionalFeat,
    );
    const extras = links.filter((r) => r.additionalFeat);
    const allowed = (ref: BookRef) =>
      rows.some(
        (row) =>
          row.entry === ref.entry && options.feat(row, !!ref.additionalFeat),
      );
    if (
      primary
        ? !allowed(primary)
        : options.grants.length > 0 ||
          (!!fields.Talento &&
            fields.Talento !== background?.feat &&
            previous.current.Talento !== fields.Talento)
    )
      return {
        step: 2,
        text: "Scegli il talento previsto dal background. Riseleziona il background per applicare il talento fisso.",
      };
    if (
      extras.some((r) => !allowed(r)) ||
      fields["Talenti aggiuntivi"]
        ?.split("\n")
        .some((n) => n && !extras.some((r) => r.label === n))
    )
      return {
        step: 5,
        text: "Controlla i talenti aggiuntivi. Scollega quelli incompatibili o passa a Libera.",
      };
  }
  const magic = checkMagic(
    {
      ...fields,
      Classe: originsOf?.class?.label || fields.Classe,
      Specie: originsOf?.race?.label || fields.Specie,
      Talento: originsOf?.feat?.label || fields.Talento,
    },
    spells,
    guide,
    creating,
  );
  const magicInitiate = magic.initiate;
  const stage = creating ? stages[step] : undefined;
  const strict = creating && fields[modeKey] === "Guidata" && !!rule;
  const raceName = originsOf?.race?.label || fields.Specie || "";
  const species = lookup(speciesRules, raceName)?.names[0] || raceName;
  const trainingGuide =
    strict && rule
      ? guide?.className
        ? guide
        : guidance(
            [
              { category: "class", label: rule.names[1], entry: "class" },
              ...sources.filter((row) => row.category !== "class"),
              ...(!hasLibrary && species === "Umano"
                ? [
                    {
                      category: "race",
                      label: "Human",
                      entry: "race",
                      skillProficiencies: [{ any: 1 }],
                    },
                  ]
                : []),
              ...(!hasLibrary && species === "Elfo"
                ? [
                    {
                      category: "race",
                      label: "Elf",
                      entry: "race",
                      skillProficiencies: [
                        {
                          choose: {
                            from: ["insight", "perception", "survival"],
                          },
                        },
                      ],
                    },
                  ]
                : []),
              ...(!hasLibrary && ["Abile", "Skilled"].includes(fields.Talento)
                ? [{ category: "feat", label: "Skilled", entry: "feat" }]
                : []),
            ],
            fields,
            spells,
            background?.skills,
            tools.shared,
          )
      : undefined;
  const lineages = Object.hasOwn(ancestry, species)
    ? ancestry[species]
    : undefined;
  const sourceFor = (category: string) =>
    loaded?.key === rulesKey
      ? loaded.rows?.find((row) => row.category === category)
      : undefined;
  const sizes = sourceFor("race")?.size;
  const kitsFor = (category: string, gold: number) => {
    const choices = kits(sourceFor(category)?.startingEquipment);
    return choices.length
      ? choices
      : [{ id: "Oro", items: [], copper: gold * 100, label: gold + " mo" }];
  };
  const classKits = kitsFor("class", rule?.gold ?? 0),
    backgroundKits = kitsFor("background", 50);
  const kitKey = kitKeyOf(fields, tools.slots);
  const kitName = (name: string, category: string, values = fields) =>
    kitItem(name, category, tools.slots, toolRows, values);
  async function takeKits(name: string, id: string, picked: Fields = {}) {
    if (!sheet) return;
    const updated = {
      ...fields,
      ...picked,
      [name]: id,
      "Dotazione applicata": "",
    };
    change(updated);
    const selected = [
      classKits.find((k) => k.id === updated["Dotazione classe"]),
      backgroundKits.find((k) => k.id === updated["Dotazione background"]),
    ];
    const complete = selected.every(Boolean);
    wait(true);
    warn("");
    try {
      const items = selected.flatMap((kit, i) =>
        (kit?.items ?? []).map((item) => ({
          ...item,
          name: kitName(item.name, i ? "background" : "class", updated),
        })),
      );
      if (items.some((item) => !item.name)) {
        change({ ...updated, [name]: "" });
        warn("Scegli prima lo strumento della dotazione in Competenze.");
        return;
      }
      const taken = await outfit(
        { ...updated, "Dotazione applicata": complete ? kitKey : "" },
        links.filter((link) => !inventory.current.has(link.label)),
        {
          items,
          copper: selected.reduce((sum, kit) => sum + (kit?.copper ?? 0), 0),
        },
        await sheetIndex(),
        readRecord,
      );
      inventory.current = taken.items;
      const next = { ...taken.fields, CA: suggestions(fields).CA };
      const { library } = taken;
      edit((current) =>
        current?.sheet_id === sheet.sheet_id
          ? {
              ...current,
              data: { ...current.data, fields: gearValues(next), library },
            }
          : current,
      );
    } catch {
      change({ ...updated, [name]: "" });
      warn("Dotazione non disponibile. Riseleziona la scelta per riprovare.");
    } finally {
      wait(false);
    }
  }
  function gearValues(values: Fields) {
    if (!strict) return values;
    return equipment(
      { ...values, ...traits(species, values) },
      inventory.current.values(),
      (item) =>
        guide?.className
          ? !guide.untrained({
              weaponCategory: item.martial ? "martial" : "simple",
              properties: item.properties,
            })
          : !item.martial || values["Competenza armi"]?.includes("marziali"),
    );
  }
  const castingChoices = [
    ...(magicInitiate ? ["Caratteristica del talento"] : []),
    ...(["Elfo", "Gnomo", "Tiefling"].includes(species)
      ? ["Caratteristica della specie"]
      : []),
  ];
  const hasMagic =
    !strict ||
    rule?.magic ||
    magicInitiate ||
    guide?.limits.size ||
    guide?.fixed.size ||
    /^(elfo?|aasimar|gnome|gnomo|tiefling)$/i.test(raceName) ||
    spells.size ||
    magic.errors.length ||
    Number(fields["Incantesimo preparato · righe"]);
  const route = steps
    .map((_, i) => i)
    .filter((i) => i !== 6 || hasMagic || step === 6);
  const position = route.indexOf(step);
  const masteries = masteryCount(rule);
  const modeControl = (
    <>
      <label>
        {hasLibrary || creating ? "Modalità scheda" : "Modalità magia"}
        <select
          value={
            (
              hasLibrary || creating
                ? fields[modeKey] === "Guidata"
                : magic.guided
            )
              ? "Guidata"
              : "Libera"
          }
          disabled={busy || (!creating && !hasLibrary && !magic.supported)}
          onChange={(e) => {
            warn("");
            change({ ...fields, [modeKey]: e.target.value });
          }}
        >
          <option>Guidata</option>
          <option>Libera</option>
        </select>
      </label>
      {waiting &&
        (loaded?.key === rulesKey && !loaded.rows ? (
          <p role="alert">
            Regole non disponibili. Verifica la sessione o passa a Libera.{" "}
            <button
              type="button"
              onClick={() => {
                setLoaded(undefined);
                retryRules((v) => v + 1);
              }}
            >
              Riprova
            </button>
          </p>
        ) : (
          <small>Caricamento delle regole selezionate…</small>
        ))}
    </>
  );
  const magicControls = (
    <fieldset className="magic-controls">
      <legend>Regole della magia</legend>
      {!creating && !hasLibrary && modeControl}
      <small>
        {creating
          ? "I trucchetti conosciuti e le magie sempre preparate sono disponibili automaticamente."
          : !magic.supported
            ? "Verifica le preparazioni con il master. Il conteggio automatico copre le classi riconosciute al livello 1."
            : magic.guided
              ? "Le scelte restano salvabili se rispettano i limiti. Indica l’origine delle magie extra. Le altre contano per la classe."
              : "Puoi superare i limiti di classe. Tornando alla guida conserverai tutte le scelte."}
      </small>
      {magic.guided && (
        <>
          <div className="magic-counts" aria-live="polite">
            {magic.counters.map((item) => (
              <span key={item}>{item}</span>
            ))}
          </div>
          {magic.errors.length > 0 && (
            <ul role="alert">
              {magic.errors.map((item) => (
                <li key={item}>{item}</li>
              ))}
            </ul>
          )}
          {magic.errors.some((item) => item.startsWith("Slot di livello")) && (
            <button
              type="button"
              onClick={() => {
                const next = { ...fields };
                for (let i = 1; i <= 9; i++)
                  next["Slot " + i + " totali"] = String(
                    i === 1 ? magic.slots : 0,
                  );
                change(next);
                warn("");
              }}
            >
              Applica i totali della classe
            </button>
          )}
          {magic.review.map(
            (item) =>
              item.startsWith("Verifica") && <small key={item}>{item}</small>,
          )}
        </>
      )}
    </fieldset>
  );
  function outstanding() {
    const choices =
      rule?.choices.filter(
        (name) =>
          !background?.skills.includes(name) &&
          Number(fields[rankKey(name)]) > 0,
      ) ?? [];
    const missing: string[][] = steps.slice(0, -1).map(() => []);
    if (lineages && !Object.hasOwn(lineages, fields["Opzione · Ascendenza"]))
      missing[1].push("Ascendenza");
    if (guiding && !rule) missing[0].push("Scegli una classe del catalogo");
    if (!originsOf?.feat && !fields.Talento)
      missing[2].push("Talento di origine");
    if (guiding && tools.slots.some((t) => t.missing))
      missing[4].push("Completa le scelte degli strumenti");
    if (trainingGuide?.skillErrors.length)
      missing[4].push(
        "Rivedi le competenze · " + trainingGuide.skillErrors.join(", "),
      );
    if (trainingGuide && trainingGuide.masters.length > trainingGuide.expertise)
      missing[4].push("Troppe maestrie");
    const needed = trainingGuide
      ? trainingGuide.missingSkills
      : classSkills - choices.length;
    if (rule && needed > 0) missing[4].push("Abilità da scegliere: " + needed);
    if (
      rule?.names[0] === "Ladro" &&
      Object.entries(fields).filter(
        ([name, v]) => name.startsWith("Competenza · ") && v === "2",
      ).length < 2
    )
      missing[4].push("Verifica le due maestrie");
    const languages = new Set(
      (fields.Linguaggi || "")
        .toLowerCase()
        .split(/[,;\n]/)
        .map((s) => s.trim())
        .filter(Boolean),
    );
    if (!languages.has("comune") || languages.size < 3)
      missing[4].push("Due lingue oltre al Comune");
    if (
      hasLibrary &&
      masteries &&
      new Set(
        (fields["Maestrie nelle armi"] || "")
          .toLowerCase()
          .split(/[,;\n]/)
          .map((s) => s.trim())
          .filter(Boolean),
      ).size !== masteries
    )
      missing[5].push("Maestrie nelle armi · " + masteries);
    for (const key of castingChoices) if (!fields[key]) missing[6].push(key);
    if (guiding && fields["Dotazione applicata"] !== kitKey)
      missing[7].push("Applica le dotazioni di classe e background");
    if (
      !fields["Dotazione applicata"] &&
      !fields.Equipaggiamento?.trim() &&
      !Number(fields.Oro)
    )
      missing[7].push("Dotazione iniziale o monete");
    if (
      /^(human|umano)$/i.test(originsOf?.race?.label || fields.Specie) &&
      !(guiding
        ? loaded?.rows?.some(
            (row) =>
              row.featType === "O" &&
              links.some(
                (link) => link.additionalFeat && link.entry === row.entry,
              ),
          )
        : fields["Talenti aggiuntivi"])
    )
      missing[5].push("Talento di origine umano");
    if (
      rule?.names[0] === "Guerriero" &&
      (guiding
        ? !loaded?.rows?.some((row) => row.featType === "FS")
        : !fields["Stile di combattimento"])
    )
      missing[5].push("Stile di combattimento");
    if (!fields.Nome?.trim()) missing[8].push("Nome del personaggio");
    if (guide) {
      if (guide.order.length && !guide.chosenOrder)
        missing[5].push("Ordine della classe");
      for (const variant of guide.variants)
        if (!variant.options.includes(fields[variant.field]))
          missing[variant.field === "Opzione · " + raceName ? 1 : 5].push(
            variant.field,
          );
    }
    if (hasMagic)
      missing[6].push(
        ...magic.errors,
        ...magic.review.filter((note) => /\d+\/\d+$/.test(note)),
      );
    if (
      guide?.className === "Warlock" &&
      !loaded?.rows?.some(
        (r) =>
          r.category === "optionalfeature" && r.featureType?.includes("EI"),
      )
    )
      missing[5].push("Invocazione occulta");
    return missing;
  }
  function suggestions(current: Fields) {
    return initialValues(
      { ...current, Talento: originsOf?.feat?.label || current.Talento },
      rule,
      background,
      originsOf?.race?.label || current.Specie,
    );
  }
  function updateFeatBonuses(next: Fields) {
    if (!creating) return next;
    const before = suggestions(fields),
      after = suggestions(next);
    for (const name of ["PF massimi", "Iniziativa"]) {
      if (before[name] === after[name] || !before[name] || !after[name])
        continue;
      const delta = Number(after[name]) - Number(before[name]);
      for (const field of name === "Iniziativa" ? [name] : [name, "PF"]) {
        if (next[field]) next[field] = String(Number(next[field]) + delta);
      }
    }
    return next;
  }
  function applyDefaults(current: Fields) {
    const next = { ...current };
    for (const [name, value] of Object.entries(previous.current)) {
      if (next[name] === value) delete next[name];
    }
    const recommended = suggestions(next);
    for (const [name, value] of Object.entries(recommended)) {
      if (next[name] === undefined) next[name] = value;
    }
    if (trainingGuide)
      for (const name of trainingGuide.background) {
        const key = rankKey(name);
        recommended[key] = "1";
        if (!Number(next[key])) next[key] = "1";
      }
    previous.current = recommended;
    if (strict) {
      for (const key of [
        "Caratteristica del talento",
        "Caratteristica della specie",
      ])
        if (!castingChoices.includes(key)) delete next[key];
      if (!rule?.magic && !castingChoices.length && species !== "Aasimar")
        delete next["Caratteristica magica"];
      next["Magie concesse"] = [...(guide?.fixed ?? [])]
        .map(([spell, source]) => spell + " (" + source + ")")
        .join(", ");

      next["PF massimi"] = recommended["PF massimi"];
      next.PF = next["PF massimi"];
      next.Iniziativa = recommended.Iniziativa;
      next.CA = recommended.CA;
    }
    change(gearValues(next));
  }
  function assignScores(next: ScoreDraft) {
    warn("");
    setScores(next);
    applyDefaults({ ...fields, ...scoreFields(allocation(next)) });
  }
  function change(values: Fields) {
    if (!sheet) return;
    if (
      creating &&
      step < 3 &&
      [
        "Classe",
        "Specie",
        "Background",
        "Talento",
        "Taglia",
        ...Object.keys(values).filter((key) => key.startsWith("Opzione · ")),
      ].some((key) => values[key] !== fields[key])
    )
      visit((list) => list.filter((i) => i <= step));
    if (creating && hasLibrary && sources.length) {
      const updated = toolChoices(toolRows, sources, values);
      values = { ...values, Strumenti: updated.summary };
      const currentKeys = new Set(updated.slots.map((slot) => slot.key));
      for (const key of Object.keys(values))
        if (key.startsWith("Strumento · ") && !currentKeys.has(key))
          delete values[key];
    }
    const library = links.filter((ref) => {
      if (ref.additionalFeat) return true;
      const slot = slotFor(ref.category);
      if (slot) return values[originFields[slot]] === ref.label;
      if (ref.category === "subclass")
        return (
          values.Sottoclasse === ref.label && values.Classe === fields.Classe
        );
      return true;
    });
    if (values.Classe !== fields.Classe) delete values.Sottoclasse;
    edit({
      ...sheet,
      data: {
        ...sheet.data,
        fields: values,
        ...(links.length ? { library } : {}),
      },
    });
  }
  function libraryPicker(section: "identity" | "gear" | "magic") {
    if (!sheet) return null;
    const { data } = sheet;
    if (!hasLibrary)
      return section === "identity" ? (
        <>
          {origins}
          {manualOrigins}
          {creating && stage && stage !== "features" && !originsOf?.[stage] && (
            <label>
              {originFields[stage]} di base
              <select
                aria-label={originFields[stage] + " di base"}
                value={fields[originFields[stage]] ?? ""}
                onChange={(event) =>
                  change({
                    ...fields,
                    [originFields[stage]]: event.target.value,
                  })
                }
              >
                <option value="">Scegli</option>
                {(stage === "class"
                  ? classes
                  : stage === "race"
                    ? speciesRules
                    : backgrounds
                ).map((row) => (
                  <option key={row.names[0]}>{row.names[0]}</option>
                ))}
              </select>
            </label>
          )}
        </>
      ) : null;
    return (
      <SheetLibrary
        key={stage || section}
        stage={stage}
        creating={creating}
        wizardBook={!!rule?.bookSize}
        masteryCount={masteries}
        section={section}
        guide={guide}
        setOption={(name, value) =>
          change({
            ...fields,
            [name]: value,
            ...(name === "Opzione · Elf"
              ? { Velocità: value === "Wood Elf" ? "35" : "30" }
              : {}),
          })
        }
        guidedClass={fields[modeKey] === "Guidata" ? rule?.names : undefined}
        fields={fields}
        origins={originsOf}
        setText={(category, value) => {
          if (creating) visit((list) => list.filter((i) => i <= step));
          const slot = slotFor(category);
          const origins = { ...originsOf };
          if (slot) delete origins[slot];
          const updated = {
            ...fields,
            [slot ? originFields[slot] : "Sottoclasse"]: value,
          };
          if (creating && category === "race") {
            delete updated.Taglia;
            delete updated["Opzione · Ascendenza"];
          }
          const resetSubclass =
            category === "class" &&
            value !== (originsOf?.class?.label || fields.Classe);
          if (resetSubclass) delete updated.Sottoclasse;
          const clear = guiding && category === "background";
          if (clear) {
            delete updated.Talento;
            delete origins.feat;
          }
          const library = links.filter(
            (r) =>
              (!clear || r.category !== "feat" || r.additionalFeat) &&
              (r.category !== category || r.additionalFeat) &&
              !(resetSubclass && r.category === "subclass"),
          );
          edit({
            ...sheet,
            data: { ...data, fields: updated, origins, library },
          });
        }}
        links={links}
        characterClass={originsOf?.class?.label || fields.Classe}
        disabled={busy}
        add={async (choice, equip, granted) => {
          wait(true);
          warn("");
          try {
            const { record } = await readDetail(choice.entry);
            const slot = choice.additionalFeat
              ? undefined
              : slotFor(choice.category);

            if (creating && slot)
              visit((list) => list.filter((i) => i <= step));
            if (slot === "background")
              setBackground(backgroundRule(choice.label, record));
            edit((current) => {
              if (!current || current.sheet_id !== sheet.sheet_id)
                return current;
              const origins = { ...current.data.origins };
              if (slot) delete origins[slot];
              let imported = importChoice(
                current.data.fields,
                bookRefs(current.data.library),
                choice,
                record,
              );
              if (guiding && slot === "background") {
                delete origins.feat;
                delete imported.fields.Talento;
                imported.library = imported.library.filter(
                  (r) => r.category !== "feat" || r.additionalFeat,
                );
              }
              if (granted)
                imported = importChoice(
                  imported.fields,
                  imported.library,
                  granted,
                );
              if (slot === "race" && creating) {
                delete imported.fields.Taglia;
                delete imported.fields["Opzione · Ascendenza"];
                delete imported.fields["Tratti della specie"];
                delete imported.fields.Velocità;
                delete imported.fields["Opzione · Elf"];
              }
              if (choice.additionalFeat) updateFeatBonuses(imported.fields);
              if (equip)
                imported.fields = wearArmor(imported.fields, choice, record.ac);
              if (slot === "race" && !lookup(speciesRules, choice.label)) {
                const walk =
                  typeof record.speed === "object" &&
                  record.speed &&
                  !Array.isArray(record.speed)
                    ? record.speed.walk
                    : record.speed;
                if (typeof walk === "number")
                  imported.fields.Velocità = String(walk);
                if (Array.isArray(record.entries)) {
                  const traits = record.entries.flatMap((r) =>
                    r &&
                    typeof r === "object" &&
                    !Array.isArray(r) &&
                    typeof r.name === "string"
                      ? [r.name]
                      : [],
                  );
                  if (traits.length)
                    imported.fields["Tratti della specie"] = traits.join(", ");
                }
              }
              return {
                ...current,
                data: {
                  ...current.data,
                  ...imported,
                  origins,
                },
              };
            });
          } catch {
            warn("Voce non disponibile. Controlla la sessione e riprova.");
          } finally {
            wait(false);
          }
        }}
        remove={(choice) =>
          edit({
            ...sheet,
            data: {
              ...data,
              fields: choice.additionalFeat
                ? updateFeatBonuses({
                    ...fields,
                    "Talenti aggiuntivi": (fields["Talenti aggiuntivi"] || "")
                      .split("\n")
                      .filter((n) => n !== choice.label)
                      .join("\n"),
                  })
                : fields,
              library: links.filter((r) => !sameEntry(r, choice)),
            },
          })
        }
      >
        {section === "magic" &&
          Object.entries(data.spellbook ?? {}).map(([revision, spells]) =>
            Object.entries(spells).map(([entry, label]) => (
              <p key={revision + entry}>
                {label} · Campagna
                <button
                  type="button"
                  onClick={() => {
                    const spellbook = { ...data.spellbook };
                    const remaining = { ...spells };
                    delete remaining[entry];
                    if (Object.keys(remaining).length)
                      spellbook[revision] = remaining;
                    else delete spellbook[revision];
                    edit({ ...sheet, data: { ...data, spellbook } });
                  }}
                >
                  Rimuovi {label}
                </button>
              </p>
            )),
          )}
      </SheetLibrary>
    );
  }
  const sourceKey = (name: string) => "mod-v1/" + name;
  const modifiers = (name: string) =>
    adjustments(String(fields[sourceKey(name)] ?? ""));
  function field(name: string, minimum?: number) {
    const mods = modifiers(name);
    const score = stats.includes(name),
      max = score ? (creating ? 20 : 30) : name === "Livello" ? 20 : 99999,
      min = minimum ?? (score || name === "Livello" ? 1 : -9999);
    const val = String(fields[name] ?? ""),
      num = Number(val);
    const props = {
      value: val,
      readOnly:
        (score && !canAssign) ||
        (strict &&
          ["PF massimi", "CA", "Velocità", "Iniziativa"].includes(name)),
      onChange: (e: { target: { value: string } }) => {
        if (!score || canAssign) change({ ...fields, [name]: e.target.value });
      },
    };
    return (
      <label key={name}>
        {name === "Incantesimi"
          ? "Note sugli incantesimi"
          : name === "Velocità"
            ? "Velocità (ft)"
            : name}
        {manual.includes(name) ? (
          <textarea {...props} maxLength={3000} />
        ) : name === "Nome" ? (
          <input required maxLength={100} {...props} />
        ) : (
          <input
            aria-label={name === "Velocità" ? name : undefined}
            required={minimum !== undefined || min === 1}
            type="number"
            min={min}
            max={max}
            step={name === "Velocità" ? "any" : 1}
            {...props}
          />
        )}
        {Number.isInteger(num) &&
          num >= min &&
          num <= max &&
          (score ? (
            <small>
              {creating
                ? "Modificatore " + (num >= 10 ? "+" : "") + explain(num).base
                : "Base ⌊(" + num + " − 10) / 2⌋ = " + explain(num).base}
              {mods && mods.length > 0 && (
                <>
                  {" "}
                  {mods
                    .map(
                      ({ id, amount }) =>
                        " " +
                        (amount >= 0 ? "+" : "") +
                        amount +
                        " (" +
                        id +
                        ")",
                    )
                    .join("")}{" "}
                  · Modificatore {explain(num, mods).total}
                </>
              )}
            </small>
          ) : name === "Livello" ? (
            <small>
              Competenza +{proficiency(num)} · 2 + ⌊({num} − 1) / 4⌋
            </small>
          ) : null)}
      </label>
    );
  }
  function discard() {
    dialog.current?.close();
    edit(undefined);
    warn("");
    forge?.cancel();
  }
  function start() {
    visit([]);
    draw(false);
    inventory.current.clear();
    setBackground(undefined);
    warn("");
    previous.current = {};
    setScores(undefined);
    go(0);
    edit(fresh(uid));
  }
  /** A whole character at once, shown in the summary before saving it. */
  async function randomize() {
    if (busy) return;
    wait(true);
    setDrawing(true);
    warn("");
    try {
      const blank = fresh(uid);
      const rows = await sheetIndex();
      const made = await randomCharacter(
        { rows, rules: characterRules, read: readRecord },
        blank.data.fields,
      );
      // Same state as after going through every step by hand.
      inventory.current = made.items;
      previous.current = made.derived;
      setTools(rows);
      setLoaded({ key: keyOfRules(made.library), rows: made.sources });
      setBackground(made.extraBackground);
      setScores(made.scores);
      visit(steps.map((_, i) => i));
      draw(true);
      go(steps.length - 1);
      edit({
        ...blank,
        player: sheet?.player ?? uid,
        data: { ...blank.data, fields: made.fields, library: made.library },
      });
      if (dialog.current) dialog.current.scrollTop = 0;
    } catch {
      warn("Generazione non riuscita. Controlla la connessione e riprova.");
    } finally {
      setDrawing(false);
      wait(false);
    }
  }
  async function save(draft: Sheet, motive: FormDataEntryValue | null) {
    if (busy || waiting) return;
    if (
      creating &&
      (!draft.data.abilities ||
        !validScores(draft.data.abilities, backgroundName, draft.data.fields))
    ) {
      warn("Controlla i punteggi e i bonus del background.");
      go(3);
      return;
    }
    if (magic.errors.length) {
      warn("Controlla Magia e slot · " + magic.errors[0]);
      if (creating) go(6);
      return;
    }
    if (stats.some((name) => !modifiers(name))) {
      warn("Correggi i modificatori prima di salvare.");
      return;
    }
    if (creating || guide || catalog?.cid === cid) {
      const updated = { ...draft.data.fields };
      const automatic = automaticMagic(
        {
          ...updated,
          Classe: draft.data.origins?.class?.label ?? updated.Classe,
          "Magie automatiche": "",
        },
        spells,
        guide,
      );
      updated["Magie automatiche"] = [...automatic.values()].join("\n");
      draft = { ...draft, data: { ...draft.data, fields: updated } };
    }
    draft = {
      ...draft,
      data: { ...draft.data, fields: inFeet(draft.data.fields) },
    };
    if (new Blob([JSON.stringify(draft.data)]).size > 64000) {
      warn("Scheda troppo grande. Riduci il ritratto o le note.");
      return;
    }
    wait(true);
    try {
      const { error } = await db.rpc("save_sheet", {
        cid,
        sid: draft.sheet_id,
        expected: draft.revision,
        assignee: draft.player,
        payload: draft.data,
        motive,
      });
      if (error) {
        warn(
          error.code === "PT400"
            ? "Punteggi o bonus non validi. Le caratteristiche salvate può cambiarle solo il master della campagna."
            : error.code === "PT422"
              ? "Una scelta non è più disponibile. Aggiorna le origini o gli incantesimi e controlla le voci archiviate."
              : error.code === "PT409"
                ? "La scheda è cambiata. Annulla e riapri la versione aggiornata prima di riprovare."
                : "Salvataggio rifiutato. Controlla permessi e dati.",
        );
        return;
      }
      if (draft.revision === 0) {
        const saved = { ...draft, revision: 1 };
        if (forge) {
          dialog.current?.close();
          forge.done(saved);
          return;
        }
        set((latest) => [saved, ...latest]);
        discard();
        windows.show({ db, cid, sheet: saved });
      } else discard();
      history([]);
      update((n) => n + 1);
    } catch {
      warn("Salvataggio non confermato. Controlla la connessione.");
    } finally {
      wait(false);
    }
  }
  async function deleteSheet(target: Sheet) {
    const name = target.data.fields.Nome;
    if (
      busy ||
      !window.confirm(
        "Eliminare la scheda di " + name + " e tutte le sue revisioni?",
      )
    )
      return;
    if (
      !window.confirm(
        "Confermi la cancellazione definitiva di " +
          name +
          "? Verranno rimosse anche le pedine collegate. Non puoi annullare questa operazione.",
      )
    )
      return;
    wait(true);
    warn("");
    try {
      const { error } = await db.rpc("delete_sheet", {
        cid: place(target),
        sid: target.sheet_id,
        expected: target.revision,
      });
      if (error) {
        warn(
          error.code === "PT409"
            ? "Scheda aggiornata o pedina in combattimento. Controlla la revisione e lo scontro."
            : "Cancellazione non riuscita. Controlla i permessi e riprova.",
        );
        return;
      }
      windows.close(target.sheet_id);
      set((rows) => rows.filter((row) => row.sheet_id !== target.sheet_id));
      history([]);
    } catch {
      warn("Cancellazione non confermata. Controlla la connessione.");
    } finally {
      wait(false);
      update((n) => n + 1);
    }
  }
  /** Back to its player, with its history and without its pieces. */
  async function release(target: Sheet) {
    const name = target.data.fields.Nome;
    if (
      busy ||
      !window.confirm(
        target.player === uid
          ? `Ritirare ${name} dalla campagna? Torna libero con la sua cronologia. Le pedine collegate vengono rimosse.`
          : `Ritirare ${name} dalla campagna? Torna al suo giocatore e tu non vedrai più la scheda. Le pedine collegate vengono rimosse.`,
      )
    )
      return;
    wait(true);
    warn("");
    try {
      const { error } = await db.rpc("release_character", {
        cid: place(target),
        sid: target.sheet_id,
      });
      if (error)
        warn(
          error.code === "PT409"
            ? "Il personaggio è in uno scontro. Concludilo prima di ritirarlo."
            : "Ritiro non riuscito. Controlla i permessi e riprova.",
        );
      else windows.close(target.sheet_id);
    } catch {
      warn("Ritiro non confermato. Controlla la connessione.");
    } finally {
      wait(false);
      update((n) => n + 1);
    }
  }
  function startEditing(s: Sheet) {
    windows.close(s.sheet_id);
    edit(s);
    warn("");
    history([]);
  }
  // A character stays with its player, whoever edits it.
  const settled = !creating && !!sheet && players.includes(sheet.player);
  const assignment = sheet && (
    <label>
      Assegnazione
      <select
        aria-label="Assegnazione"
        value={sheet.player}
        onChange={(e) => edit({ ...sheet, player: e.target.value })}
      >
        {[...new Set([uid, ...players, sheet.player])].map((id) => (
          <option key={id} value={id}>
            {id === uid ? "Io" : (names[id] ?? id)}
          </option>
        ))}
      </select>
    </label>
  );
  // The catalog of origins belongs to a campaign. The manuals do not.
  const origins =
    sheet && !cid ? (
      <OriginHistory origins={sheet.data.origins} />
    ) : (
      sheet &&
      cid && (
        <SheetOrigins
          only={stage === "features" ? undefined : stage}
          creating={creating}
          db={db}
          cid={cid}
          origins={sheet.data.origins}
          change={(origins) => {
            const updated = { ...fields };
            for (const [slot, label] of identity)
              if (origins[slot]) delete updated[label];
            const changedClass =
              origins.class?.label !== originsOf?.class?.label;
            if (changedClass) delete updated.Sottoclasse;
            const library = links.filter((r) => {
              if (r.additionalFeat) return true;
              const slot = slotFor(r.category);
              return slot
                ? !origins[slot]
                : r.category !== "subclass" || !changedClass;
            });
            edit({
              ...sheet,
              data: {
                ...sheet.data,
                fields: updated,
                origins,
                ...(links.length ? { library } : {}),
              },
            });
          }}
        />
      )
    );
  const spellPicker = sheet && cid && !hasLibrary && (
    <SpellPicker
      disabled={busy}
      db={db}
      cid={cid}
      book={sheet.data.spellbook}
      levels={catalog?.cid === cid ? catalog.levels : undefined}
      requireLevel={creating}
      maxLevel={
        creating ? (rule?.bookSize ? 1 : 0) : magic.guided ? 1 : undefined
      }
      change={(spellbook) =>
        edit({ ...sheet, data: { ...sheet.data, spellbook } })
      }
    />
  );
  function details(
    part:
      | "profile"
      | "languages"
      | "identity"
      | "checks"
      | "gear"
      | "magic"
      | "play",
  ) {
    return (
      <SheetDetails
        part={part}
        fields={fields}
        change={change}
        spells={
          part === "magic"
            ? new Map(
                [...spells].filter(
                  ([key]) => !automaticMagic(fields, spells, guide).has(key),
                ),
              )
            : spells
        }
        guide={trainingGuide}
        guided={magic.guided}
        lockFeats={strict}
      />
    );
  }
  const manualOrigins = sheet && (!creating || (!cid && !hasLibrary)) && (
    <div className="origin-grid">
      <datalist id="species-list">
        {speciesRules.map((c) => (
          <option key={c.names[0]} value={c.names[0]} />
        ))}
      </datalist>
      <datalist id="class-list">
        {classes.map((c) => (
          <option key={c.names[0]} value={c.names[0]} />
        ))}
      </datalist>
      <datalist id="background-list">
        {backgrounds.map((b) => (
          <option key={b.names[0]} value={b.names[0]} />
        ))}
      </datalist>
      {identity.map(
        ([slot, label]) =>
          (!creating || slot === stage) &&
          !sheet.data.origins?.[slot] && (
            <label key={slot}>
              {label} (manuale)
              <input
                maxLength={100}
                list={
                  slot === "race"
                    ? "species-list"
                    : slot === "feat"
                      ? undefined
                      : slot + "-list"
                }
                value={fields[label] ?? ""}
                onChange={(e) => change({ ...fields, [label]: e.target.value })}
              />
            </label>
          ),
      )}
    </div>
  );
  const content = (
    <>
      {!sheet && error && <p role="alert">{error}</p>}
      {!sheet && !forge && (
        <>
          <button type="button" className="sheet-primary" onClick={start}>
            {desk ? "Nuova scheda" : "Nuovo personaggio"}
          </button>
          {hasLibrary && (
            <button
              type="button"
              disabled={busy}
              onClick={() => void randomize()}
            >
              {drawing ? "Generazione in corso…" : "Personaggio casuale"}
            </button>
          )}
          {!desk && known && !list.length && (
            <p>
              Non hai ancora personaggi. Creane uno adesso, oppure quando entri
              in una campagna.
            </p>
          )}
          {!!list.length && (
            <div className="character-cards">
              {list.map((s) => (
                <div key={s.sheet_id} className="character-card" {...tilt}>
                  <Figure
                    fields={s.data.fields}
                    names={{
                      class: s.data.origins?.class?.label,
                      race: s.data.origins?.race?.label,
                    }}
                  />
                  <button
                    type="button"
                    aria-haspopup="dialog"
                    onClick={() =>
                      windows.show({ db, cid: place(s), sheet: s })
                    }
                  >
                    {String(s.data.fields.Nome)} · v{s.revision}
                  </button>
                  <small>
                    {[
                      s.data.origins?.race?.label || s.data.fields.Specie,
                      s.data.origins?.class?.label || s.data.fields.Classe,
                      s.data.fields.Livello &&
                        "livello " + s.data.fields.Livello,
                    ]
                      .filter(Boolean)
                      .join(" · ")}
                  </small>
                  {!desk && (
                    <p className={s.campaign_id ? "where" : "where free"}>
                      {s.campaign_id
                        ? "In «" + (s.campaign ?? "Campagna") + "»"
                        : "Libero"}
                    </p>
                  )}
                  {s.readOnly ? (
                    <p className="where">
                      {names[s.player]
                        ? "Di " + names[s.player]
                        : "Di un altro giocatore"}
                    </p>
                  ) : (
                    <div className="card-tools">
                      {(desk
                        ? canAssign && players.includes(s.player)
                        : s.campaign_id) && (
                        <button
                          type="button"
                          disabled={busy}
                          aria-label={"Ritira " + s.data.fields.Nome}
                          onClick={() => void release(s)}
                        >
                          Ritira{desk ? "" : " dalla campagna"}
                        </button>
                      )}
                      <button
                        type="button"
                        aria-label={
                          "Modifica " + s.data.fields.Nome + " · v" + s.revision
                        }
                        onClick={() => startEditing(s)}
                      >
                        Modifica
                      </button>
                      {(s.player === uid ||
                        (canAssign && !players.includes(s.player))) && (
                        <button
                          type="button"
                          disabled={busy}
                          aria-label={"Elimina " + s.data.fields.Nome}
                          onClick={() => void deleteSheet(s)}
                        >
                          Elimina
                        </button>
                      )}
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </>
      )}
      {sheet && creating && (
        <dialog
          className="sheet-dialog"
          aria-labelledby="sheet-wizard-title"
          ref={dialog}
          onCancel={(event) => {
            event.preventDefault();
            if (!busy) discard();
          }}
        >
          <header className="sheet-dialog-header">
            <h2 id="sheet-wizard-title">Nuovo personaggio</h2>
            <p>
              Livello 1 · Passaggio {position + 1} di {route.length}
            </p>
            <ol>
              {route.map((index) => (
                <li
                  key={steps[index]}
                  aria-current={index === step ? "step" : undefined}
                  className={visited.includes(index) ? "lit" : undefined}
                >
                  <button
                    type="button"
                    disabled={
                      busy ||
                      waiting ||
                      index === step ||
                      !visited.includes(index)
                    }
                    aria-label={"Vai a " + steps[index]}
                    onClick={() => {
                      warn("");
                      if (index < step) {
                        go(index);
                        return;
                      }
                      const form = dialog.current?.querySelector("form");
                      if (form) {
                        jumpTarget.current = index;
                        form.requestSubmit();
                        jumpTarget.current = undefined;
                      }
                    }}
                  >
                    {steps[index]}
                  </button>
                </li>
              ))}
            </ol>
          </header>
          <aside className="wizard-figure">
            <Figure
              fields={fields}
              names={{
                class: originsOf?.class?.label,
                race: originsOf?.race?.label,
              }}
            />
          </aside>
          <form
            className="character-editor sheet-wizard"
            onSubmit={(event) => {
              event.preventDefault();
              if (step < 3) {
                const [slot, label] = identity[step];
                if (!originsOf?.[slot] && !fields[label]?.trim()) {
                  warn("Completa la scelta · " + label);
                  return;
                }
              }
              if (step === 8 && !fields.Nome.trim()) {
                warn("Indica il nome del personaggio.");
                return;
              }
              warn("");
              if (waiting) return;
              const issue = featIssue();
              if (issue && step >= issue.step) {
                go(issue.step);
                warn(issue.text);
                return;
              }
              if (step === 6 && magic.errors.length) {
                warn("Correggi le scelte indicate in Magia.");
                return;
              }
              if (step < steps.length - 1) {
                if (step === 2) {
                  assignScores(
                    scoreDraft(
                      scores,
                      originsOf?.class?.label || fields.Classe,
                      backgroundName,
                      rule?.array,
                    ),
                  );
                }
                if (step === 3) {
                  if (
                    !scores ||
                    !validScores(allocation(scores), backgroundName, fields)
                  ) {
                    warn("Distribuisci tutti i 27 punti prima di continuare.");
                    return;
                  }
                  change({
                    ...fields,
                    PF: fields["PF massimi"],
                    "PF temporanei": "0",
                  });
                }
                if (step === 5 && strict) applyDefaults(fields);
                if (step === 6 && strict && !rule?.magic)
                  change({
                    ...fields,
                    "Caratteristica magica":
                      fields[castingChoices[0]] ||
                      (species === "Aasimar" ? "Carisma" : ""),
                  });
                if (
                  step === 7 &&
                  hasLibrary &&
                  fields["Dotazione applicata"] !== kitKey
                ) {
                  warn("Scegli e applica le dotazioni di classe e background.");
                  return;
                }
                if (step === 7 && strict) change(gearValues(fields));
                const target = jumpTarget.current ?? -1;
                const next =
                  visited.includes(target) && route.includes(target)
                    ? target
                    : route[position + 1];
                visit((list) => [...new Set([...list, step, next])]);
                go(next);
                return;
              }
              if (hasLibrary && fields["Dotazione applicata"] !== kitKey) {
                go(7);
                warn("Scegli e applica le dotazioni di classe e background.");
                return;
              }
              if (
                (strict || guiding) &&
                outstanding().some((items) => items.length)
              ) {
                warn("Completa le scelte indicate prima di salvare.");
                return;
              }
              const motive = "Creazione personaggio";
              void save(
                {
                  ...sheet,
                  data: {
                    ...sheet.data,
                    abilities: scores && allocation(scores),
                    fields: { ...fields, Nome: fields.Nome.trim() },
                  },
                },
                motive,
              );
            }}
          >
            <h3 ref={heading} tabIndex={-1}>
              {steps[step]}
            </h3>
            <fieldset key={step} disabled={busy} className="wizard-step">
              {step === 0 && (
                <>
                  {hasLibrary && !visited.length && (
                    <div className="draw-character">
                      <button type="button" onClick={() => void randomize()}>
                        {drawing ? "Generazione in corso…" : "Genera a caso"}
                      </button>
                      <small>
                        Crea subito una scheda completa. Potrai rivederla prima
                        di salvare.
                      </small>
                    </div>
                  )}
                  {libraryPicker("identity")}
                  {rule && (
                    <p>
                      d{rule.die} · Competenza +2 · Salvezze{" "}
                      {rule.saves.join(", ")} · {rule.armor} · {rule.weapons} ·{" "}
                      {rule.features}
                    </p>
                  )}
                </>
              )}
              {step === 1 && (
                <>
                  {libraryPicker("identity")}
                  <p>{lookup(speciesRules, raceName)?.traits}</p>
                  {lineages && (
                    <label>
                      Ascendenza
                      <select
                        value={fields["Opzione · Ascendenza"] || ""}
                        onChange={(e) =>
                          change({
                            ...fields,
                            "Opzione · Ascendenza": e.target.value,
                          })
                        }
                      >
                        <option value="">Scegli</option>
                        {Object.keys(lineages).map((name) => (
                          <option key={name}>{name}</option>
                        ))}
                      </select>
                    </label>
                  )}
                  {(!strict ||
                    (sizes
                      ? sizes.length > 1
                      : /^(human|umano|aasimar|tiefling|changeling)$/i.test(
                          raceName,
                        ))) && (
                    <label>
                      Taglia
                      <select
                        value={fields.Taglia || "Media"}
                        onChange={(e) =>
                          change({ ...fields, Taglia: e.target.value })
                        }
                      >
                        <option>Media</option>
                        <option>Piccola</option>
                      </select>
                    </label>
                  )}
                </>
              )}
              {step === 2 && (
                <>
                  {libraryPicker("identity")}
                  {background && (
                    <p>
                      Il background assegna {background.feat},{" "}
                      {background.skills.join(" e ")} e{" "}
                      {background.tool.toLowerCase()}.
                    </p>
                  )}
                </>
              )}
              {step === 3 && (
                <>
                  {scores && (
                    <ScoreBuilder draft={scores} change={assignScores} />
                  )}
                  <p>
                    {rule
                      ? "PF massimi di base = " +
                        rule.die +
                        " + modificatore di Costituzione. "
                      : ""}
                    La CA si aggiorna con armatura e scudo. Velocità in feet
                    (ft).
                  </p>
                  <div className="score-grid">
                    {field("CA", 0)}
                    {field("PF massimi", 1)}
                    {field("Velocità", 0)}
                    {field("Iniziativa", -99)}
                  </div>
                </>
              )}
              {step === 4 && (
                <>
                  <p>
                    Controlla le competenze di background e i tiri salvezza.{" "}
                    {rule && (
                      <>
                        Scegli {trainingGuide?.classCount ?? classSkills}{" "}
                        abilità di classe tra{" "}
                        {(trainingGuide?.classChoices ?? rule.choices).join(
                          ", ",
                        )}
                        .
                        {trainingGuide && (
                          <strong>
                            {" "}
                            Abilità a scelta ·{" "}
                            {trainingGuide.skillCount -
                              trainingGuide.missingSkills}
                            /{trainingGuide.skillCount} comprese le altre fonti.
                          </strong>
                        )}{" "}
                        {rule.names[0] === "Ladro" &&
                          "Scegli maestria in due abilità in cui sei competente."}
                      </>
                    )}
                  </p>
                  {trainingGuide && trainingGuide.background.length > 0 && (
                    <p>
                      Competenze già assegnate ·{" "}
                      {trainingGuide.background.join(", ")}
                    </p>
                  )}
                  {details("checks")}
                  {details("languages")}
                  {hasLibrary && (
                    <fieldset>
                      <legend>Strumenti</legend>
                      {!!tools.fixed.length && (
                        <p>Già assegnati · {tools.fixed.join(", ")}</p>
                      )}
                      {!tools.slots.length && !tools.fixed.length && (
                        <p>Nessuna competenza negli strumenti.</p>
                      )}
                      {tools.slots.map(
                        ({ key, source, options, value, shared }, i) => (
                          <label key={key}>
                            Strumento {i + 1} · {source.label}
                            <select
                              value={value}
                              onChange={(event) =>
                                change({ ...fields, [key]: event.target.value })
                              }
                            >
                              <option value="">
                                {shared
                                  ? "Usa una scelta per un’abilità"
                                  : "Scegli"}
                              </option>
                              {[...new Set(options.map((o) => o.group))].map(
                                (group) => (
                                  <optgroup key={group} label={group}>
                                    {options
                                      .filter((o) => o.group === group)
                                      .map((o) => (
                                        <option
                                          key={o.name}
                                          disabled={
                                            o.name !== value &&
                                            (tools.selected.has(o.name) ||
                                              (shared &&
                                                !value &&
                                                !trainingGuide?.missingSkills))
                                          }
                                        >
                                          {o.name}
                                        </option>
                                      ))}
                                  </optgroup>
                                ),
                              )}
                            </select>
                          </label>
                        ),
                      )}
                      {tools.slots.some((t) => t.shared) && (
                        <small>
                          Skilled · tre scelte complessive tra abilità e
                          strumenti.
                        </small>
                      )}
                    </fieldset>
                  )}
                </>
              )}
              {step === 5 && (
                <>
                  <p>
                    Talento di origine ·{" "}
                    {originsOf?.feat?.label ||
                      fields.Talento ||
                      "Da scegliere nel background"}
                  </p>
                  <p>
                    {fields["Capacità di classe"]} ·{" "}
                    {fields["Tratti della specie"]}
                  </p>
                  {!hasLibrary && (
                    <>
                      {species === "Umano" && (
                        <label>
                          Talento di origine aggiuntivo
                          <select
                            value={fields["Talenti aggiuntivi"] || ""}
                            onChange={(event) =>
                              change({
                                ...fields,
                                "Talenti aggiuntivi": event.target.value,
                              })
                            }
                          >
                            <option value="">Scegli</option>
                            {[
                              "Allerta",
                              "Abile",
                              "Robusto",
                              "Guaritore",
                              "Fortunato",
                              "Musicista",
                              "Attaccante selvaggio",
                              "Iniziato alla magia",
                            ]
                              .filter((name) => name !== fields.Talento)
                              .map((name) => (
                                <option key={name}>{name}</option>
                              ))}
                          </select>
                        </label>
                      )}
                      {rule?.names[0] === "Guerriero" && (
                        <label>
                          Stile di combattimento
                          <select
                            value={fields["Stile di combattimento"] || ""}
                            onChange={(e) =>
                              change({
                                ...fields,
                                "Stile di combattimento": e.target.value,
                              })
                            }
                          >
                            <option value="">Scegli</option>
                            {[
                              "Combattere alla cieca",
                              "Combattere con armi possenti",
                              "Combattere con due armi",
                              "Combattere senz’armi",
                              "Difesa",
                              "Duellare",
                              "Intercettazione",
                              "Protezione",
                              "Tiro",
                              "Combattere con armi da lancio",
                            ].map((style) => (
                              <option key={style}>{style}</option>
                            ))}
                          </select>
                        </label>
                      )}
                    </>
                  )}
                  {libraryPicker("gear")}
                </>
              )}
              {step === 7 && (
                <>
                  <p>
                    Scegli per ogni fonte la dotazione o le monete. Potrai
                    decidere cosa indossare dopo il salvataggio.
                  </p>
                  {hasLibrary ? (
                    <>
                      {[classKits, backgroundKits].map((choices, i) => {
                        const name = i
                          ? "Dotazione background"
                          : "Dotazione classe";
                        const category = i ? "background" : "class";
                        const listed = (item: string) =>
                          looseItems(item, category, tools.slots, toolRows);
                        const looseName =
                          choices
                            .find((kit) => kit.id === fields[name])
                            ?.items.find((item) => listed(item.name).length)
                            ?.name ?? "";
                        const loose = listed(looseName);
                        return (
                          <fieldset key={name}>
                            <legend>{name}</legend>
                            {choices.map((kit) => (
                              <label key={kit.id}>
                                <input
                                  type="radio"
                                  name={name}
                                  checked={fields[name] === kit.id}
                                  onChange={() => void takeKits(name, kit.id)}
                                />
                                {kit.id} ·{" "}
                                {kit.label.replace(
                                  /instrumentMusical_toolArtisan|instrumentMusical|toolArtisan|setGaming/g,
                                  (k) =>
                                    kitName(k, i ? "background" : "class") ||
                                    "strumento a scelta",
                                )}
                              </label>
                            ))}
                            {loose.length > 0 && (
                              <label>
                                Oggetto a scelta
                                <select
                                  value={kitName(looseName, category)}
                                  onChange={(event) =>
                                    void takeKits(name, fields[name], {
                                      [kitPick(category)]: event.target.value,
                                    })
                                  }
                                >
                                  {loose.map((row) => (
                                    <option key={row.entry}>{row.label}</option>
                                  ))}
                                </select>
                              </label>
                            )}
                          </fieldset>
                        );
                      })}
                      {fields["Dotazione applicata"] === kitKey && (
                        <p>Dotazioni applicate</p>
                      )}
                    </>
                  ) : (
                    rule && (
                      <button
                        type="button"
                        onClick={() =>
                          change({ ...fields, Oro: String(rule.gold + 50) })
                        }
                      >
                        Usa l’oro iniziale · {rule.gold} di classe + 50 di
                        background
                      </button>
                    )
                  )}
                  {hasLibrary &&
                    (fields["Dotazione classe"] ||
                      fields["Dotazione background"]) && (
                      <p>
                        {fields.Equipaggiamento} · {fields.Oro} mo ·{" "}
                        {fields.Argento} ma · {fields.Rame} mr
                      </p>
                    )}
                  {!hasLibrary && fields.Oro && <p>{fields.Oro} mo</p>}
                </>
              )}
              {step === 6 && (
                <>
                  {castingChoices.map((key) => (
                    <label key={key}>
                      {key}
                      <select
                        value={fields[key] || ""}
                        onChange={(event) =>
                          change({ ...fields, [key]: event.target.value })
                        }
                      >
                        <option value="">Scegli</option>
                        <option>Intelligenza</option>
                        <option>Saggezza</option>
                        <option>Carisma</option>
                      </select>
                    </label>
                  ))}
                  <p>
                    Impara i trucchetti e scegli le magie concesse dalle tue
                    fonti.
                    {rule?.bookSize
                      ? " Compila anche il libro degli incantesimi."
                      : ""}{" "}
                    Potrai preparare gli altri incantesimi dalla scheda salvata.
                  </p>
                  {magicControls}
                  {libraryPicker("magic")}
                  {!hasLibrary && spellPicker}
                  <AutomaticMagic
                    fields={fields}
                    spells={spells}
                    guide={guide}
                  />
                </>
              )}
              {step === 8 && (
                <>
                  {field("Nome")}
                  {canAssign && !settled && assignment}
                  <p>Solo il nome del personaggio è obbligatorio.</p>
                  {details("profile")}
                  <Portrait
                    value={fields.Ritratto}
                    set={(value) =>
                      edit((current) =>
                        current?.sheet_id === sheet.sheet_id
                          ? {
                              ...current,
                              data: {
                                ...current.data,
                                fields: {
                                  ...current.data.fields,
                                  Ritratto: value,
                                },
                              },
                            }
                          : current,
                      )
                    }
                  />
                </>
              )}
              {step === 9 && (
                <>
                  {drawn && (
                    <div className="draw-character">
                      <button type="button" onClick={() => void randomize()}>
                        {drawing ? "Generazione in corso…" : "Genera un altro"}
                      </button>
                      <small>
                        Sostituisce tutta la bozza. Per cambiare solo una scelta
                        usa i passaggi in alto.
                      </small>
                    </div>
                  )}
                  {(strict || guiding) &&
                    outstanding().some((items) => items.length > 0) && (
                      <p role="alert" className="review-missing">
                        Scheda incompleta. Completa le scelte evidenziate prima
                        di salvare.
                      </p>
                    )}
                  <div className="review-links">
                    {outstanding().map(
                      (items, index) =>
                        items.length > 0 &&
                        route.includes(index) && (
                          <button
                            type="button"
                            key={steps[index]}
                            className="review-missing"
                            onClick={() => {
                              warn("");
                              go(index);
                            }}
                          >
                            Rivedi {steps[index].toLowerCase()}
                            {(strict || guiding) && (
                              <ul>
                                {items.map((item) => (
                                  <li key={item}>{item}</li>
                                ))}
                              </ul>
                            )}
                          </button>
                        ),
                    )}
                  </div>
                  <SheetPreview {...sheet.data} guide={guide} />
                </>
              )}
            </fieldset>
            {error && <p role="alert">{error}</p>}
            <footer className="sheet-wizard-actions">
              <button type="button" disabled={busy} onClick={discard}>
                Annulla
              </button>
              {step > 0 && (
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => {
                    warn("");
                    go(route[position - 1]);
                  }}
                >
                  Indietro
                </button>
              )}
              <button className="sheet-primary" disabled={busy}>
                {step === steps.length - 1 ? "Salva scheda" : "Continua"}
              </button>
            </footer>
          </form>
        </dialog>
      )}
      {sheet && !creating && (
        <form
          className="character-editor"
          onSubmit={(event) => {
            event.preventDefault();
            void save(sheet, new FormData(event.currentTarget).get("reason"));
          }}
        >
          <SheetPreview {...sheet.data} playable />
          <small>Manuale v1 · revisione {sheet.revision}</small>
          <fieldset>
            <legend>In partita</legend>
            <div className="score-grid">
              {["PF", "PF massimi", "PF temporanei"].map((name) => field(name))}
            </div>
            {details("play")}
          </fieldset>
          {field("Nome")}
          {hasLibrary && modeControl}
          {libraryPicker("identity")}
          {[1, 2, 3, 4].includes(Number(fields.Livello)) && (
            <button
              type="button"
              onClick={() =>
                change({
                  ...fields,
                  Livello: String(Number(fields.Livello) + 1),
                  Scelte: [
                    fields.Scelte,
                    "Livello " +
                      (Number(fields.Livello) + 1) +
                      " · verifica PF, capacità e risorse.",
                  ]
                    .filter(Boolean)
                    .join("\n"),
                })
              }
            >
              Avanza al livello {Number(fields.Livello) + 1}
            </button>
          )}
          <label>
            Scelte pendenti
            <textarea
              maxLength={3000}
              value={String(fields.Scelte ?? "")}
              onChange={(e) => change({ ...fields, Scelte: e.target.value })}
            />
          </label>
          {canAssign && !settled && assignment}
          <Chapter title="Identità, storia e capacità">
            {details("identity")}
          </Chapter>
          <Chapter title="Abilità e tiri salvezza">{details("checks")}</Chapter>
          <Chapter title="Armi, armature, monete e sintonia">
            {libraryPicker("gear")}
            {details("gear")}
          </Chapter>
          <Chapter title="Magia e slot">
            {magicControls}
            {libraryPicker("magic")}
            <AutomaticMagic fields={fields} spells={spells} guide={guide} />
            {details("magic")}
          </Chapter>
          <fieldset>
            <legend>Caratteristiche</legend>
            {!canAssign && (
              <small>
                Solo il master può modificare i punteggi e i loro modificatori
                dopo la creazione.
              </small>
            )}
            <div className="score-grid">{stats.map((name) => field(name))}</div>
          </fieldset>
          <details open={stats.some((name) => !modifiers(name)) || undefined}>
            <summary>Bonus e malus · v1</summary>
            <p>
              Una fonte per riga, ad esempio “Stanchezza -1”. Ogni fonte conta
              una volta per caratteristica. Le condizioni e la loro scadenza si
              gestiscono a mano, anche dopo un riposo.
            </p>
            {stats.map((name) => (
              <label key={name}>
                Modificatori per {name.toLowerCase()}
                <textarea
                  maxLength={1000}
                  readOnly={!canAssign}
                  value={String(fields[sourceKey(name)] ?? "")}
                  onChange={(e) =>
                    canAssign &&
                    change({ ...fields, [sourceKey(name)]: e.target.value })
                  }
                  aria-invalid={!modifiers(name)}
                />
                {!modifiers(name) && (
                  <small role="alert">
                    Indica la fonte e un intero da −9999 a 9999. Verifica
                    eventuali valori discordanti.
                  </small>
                )}
              </label>
            ))}
          </details>
          <fieldset>
            <legend>Livello e combattimento</legend>
            <div className="score-grid">
              {values
                .filter((name) => !name.startsWith("PF"))
                .map((name) => field(name))}
            </div>
          </fieldset>
          {spellPicker}
          <fieldset>
            <legend>Abilità e risorse</legend>
            <div className="origin-grid">
              {manual
                .filter(
                  (name) =>
                    !["Incantesimi appresi", "Linguaggi"].includes(name),
                )
                .map((name) => field(name))}
            </div>
            <p>
              Nell’equipaggiamento scrivi un oggetto per riga, ad esempio “Corda
              × 2 · Zaino”. Nelle risorse indica gli usi rimasti e massimi, ad
              esempio “Ira 2/3 · riposo lungo”.
            </p>
          </fieldset>
          <button
            type="button"
            disabled={!fields["PF massimi"]}
            onClick={() => change(rest(fields))}
          >
            Riposo lungo · recupera PF, dadi vita e slot
          </button>
          <label>
            Motivo della modifica
            <input name="reason" required maxLength={300} />
          </label>
          {error && <p role="alert">{error}</p>}
          <button className="sheet-primary" disabled={busy}>
            Salva scheda
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={() => {
              edit(undefined);
              warn("");
              history([]);
              update((n) => n + 1);
            }}
          >
            Annulla
          </button>
          {sheet.revision > 0 && (
            <button
              type="button"
              onClick={async () => {
                const { data } = await db.rpc("sheets", {
                  cid,
                  history: sheet.sheet_id,
                });
                history(data ?? []);
              }}
            >
              Cronologia
            </button>
          )}
          {versions
            .filter((s) => s.sheet_id === sheet.sheet_id)
            .map((s) => (
              <details key={s.revision}>
                <summary>
                  v{s.revision} · {s.reason} · {s.author}
                </summary>
                <OriginHistory origins={s.data.origins} />
                <SpellSources book={s.data.spellbook} />
                <SheetLibrary links={bookRefs(s.data.library)} />
                {Object.entries(inFeet(s.data.fields)).map(([k, v]) => (
                  <p key={k}>
                    {k} · {measure(k, String(v))}
                  </p>
                ))}
              </details>
            ))}
        </form>
      )}
    </>
  );
  if (!desk) return <div className="character-sheets">{content}</div>;
  return (
    <details
      id="schede"
      tabIndex={-1}
      className="character-sheets"
      onToggle={(e) => {
        toggle(e.currentTarget.open);
        history([]);
      }}
    >
      <summary>
        <Relic name="schede" />
        Schede personaggio
      </summary>
      <button
        type="button"
        hidden={creating}
        onClick={() => reveal("catalogo")}
      >
        Consulta il compendio
      </button>
      {content}
    </details>
  );
}
