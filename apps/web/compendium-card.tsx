import { Fragment } from "react";
import type { ReactNode } from "react";
import sources from "../../sources.lock.json";
import type { subclassesFor } from "./compendium-subclasses";

type RuleTable = { heading: string; headers: string[]; rows: string[][] };

export type CardData = {
  page: number;
  subtitle?: string;
  fields: [string, string][];
  abilities: [string, string, string, string][];
  sections: { heading: string; paragraphs: string[]; group?: boolean }[];
  tables?: RuleTable[];
};

const labels: Record<string, string> = {
  AC: "Classe Armatura",
  HP: "Punti ferita",
  CR: "Grado di sfida",
  Initiative: "Iniziativa",
  Speed: "Velocità",
  Skills: "Abilità",
  Senses: "Sensi",
  Languages: "Linguaggi",
  Resistances: "Resistenze",
  Immunities: "Immunità",
  Vulnerabilities: "Vulnerabilità",
  Gear: "Equipaggiamento",
  Traits: "Tratti",
  Actions: "Azioni",
  "Bonus Actions": "Azioni bonus",
  Reactions: "Reazioni",
  "Legendary Actions": "Azioni leggendarie",
  "Lair Actions": "Azioni di tana",
  Description: "Descrizione ed effetti",
  "Casting Time": "Tempo di lancio",
  Range: "Gittata",
  Components: "Componenti",
  Duration: "Durata",
  "Creature Type": "Tipo di creatura",
  Size: "Taglia",
  "Ability Scores": "Caratteristiche",
  Feat: "Talento",
  "Skill Proficiencies": "Competenze nelle abilità",
  "Tool Proficiency": "Competenza negli strumenti",
  "Tool Proficiencies": "Competenze negli strumenti",
  Equipment: "Equipaggiamento",
  "Primary Ability": "Caratteristica primaria",
  "Hit Point Die": "Dado vita",
  "Saving Throw": "Competenze nei tiri salvezza",
  "Weapon Proficiencies": "Competenze nelle armi",
  "Armor Training": "Addestramento nelle armature",
  "Starting Equipment": "Equipaggiamento iniziale",
  Type: "Tipo",
  Cost: "Costo",
  Weight: "Peso",
  Strength: "Forza minima",
  Stealth: "Furtività",
  Damage: "Danni",
  Properties: "Proprietà",
  Mastery: "Padronanza",
  Progression: "Progressione dal livello 1 al 20",
  Level: "Livello",
  "Proficiency Bonus": "Bonus di competenza",
  "Class Features": "Capacità di classe",
  Rages: "Utilizzi d’ira",
  "Rage Damage": "Danni dell’ira",
  "Weapon Mastery": "Padronanze delle armi",
  "Bardic Die": "Dado di ispirazione",
  "Channel Divinity": "Incanalare divinità",
  "Wild Shape": "Forma selvatica",
  "Second Wind": "Recuperare energie",
  "Martial Arts": "Arti marziali",
  "Focus Points": "Punti focus",
  "Unarmored Movement": "Movimento senza armatura",
  "Favored Enemy": "Nemico prescelto",
  "Sneak Attack": "Attacco furtivo",
  "Sorcery Points": "Punti stregoneria",
  "Eldritch Invocations": "Suppliche occulte",
  Amount: "Quantità",
  Storage: "Contenitore",
  Focus: "Focus",
  Symbol: "Simbolo",
  Ammunition: "Munizioni",
  "Arcane Focuses": "Focus arcani",
  "Druidic Focuses": "Focus druidici",
  "Holy Symbols": "Simboli sacri",
  "Carrying Capacity": "Capacità di carico",
  Crew: "Equipaggio",
  Passengers: "Passeggeri",
  "Cargo (Tons)": "Carico (tonnellate)",
  "Damage Threshold": "Soglia di danno",
  Cantrips: "Trucchetti",
  "Prepared Spells": "Incantesimi preparati",
  "Spell Slots": "Slot incantesimo",
  "Slot Level": "Livello slot",
  "Draconic Ancestors": "Antenati draconici",
  "Elven Lineages": "Stirpi elfiche",
  "Fiendish Legacies": "Retaggi immondi",
  Dragon: "Drago",
  "Damage Type": "Tipo di danno",
  Lineage: "Stirpe",
  Legacy: "Retaggio",
  "Level 1": "Livello 1",
  "Level 3": "Livello 3",
  "Level 5": "Livello 5",
  str: "Forza",
  dex: "Destrezza",
  con: "Costituzione",
  int: "Intelligenza",
  wis: "Saggezza",
  cha: "Carisma",
};

export function splitDescription(description: string) {
  const match = description.match(
    /^(.*?)\n(SRD 5\.2\.1 · p\. (\d+))\s*\n(This work includes material from the System Reference Document 5\.2\.1[\s\S]*)$/s,
  );
  if (!match) return { summary: description };
  return {
    summary: match[1],
    page: Number(match[3]),
    credit: match[4].replace(/\\([:/.])/g, "$1").replace(/\\\s*\n/g, "\n"),
  };
}

export function CatalogCard({
  label,
  description,
  data,
  subclasses,
}: {
  label: string;
  description: string;
  data?: CardData;
  subclasses: ReturnType<typeof subclassesFor>;
}) {
  const { summary, page } = splitDescription(description);
  const reference = data?.page ?? page;
  const source = reference && (
    <a
      className="catalog-source"
      href={sources.beta.evidence + "#page=" + reference}
      target="_blank"
      rel="noreferrer"
    >
      SRD 5.2.1 · p. {reference}
    </a>
  );
  if (!data)
    return (
      <div>
        <strong>{label}</strong>
        <p>{summary}</p>
        {!!subclasses.length && <SubclassIndex options={subclasses} />}
        {source}
      </div>
    );
  const isClass =
    !!subclasses.length ||
    data.tables?.some(({ heading }) => heading === "Progression");
  const rules = data.sections.map(({ heading, paragraphs, group }, index) => (
    <section
      className={group ? "catalog-rule catalog-rule-group" : "catalog-rule"}
      key={index}
      lang="en"
    >
      <h4 lang="it">{labels[heading] ?? heading}</h4>
      {paragraphs.map((text, i) => (
        <p key={i}>{text}</p>
      ))}
    </section>
  ));
  const subclassStart = subclasses.length
    ? data.sections.findIndex(({ heading }) =>
        heading.startsWith(label + " Subclass:"),
      )
    : -1;
  return (
    <details className="catalog-card">
      <summary>
        <strong>{label}</strong>
        <span>{data.subtitle ?? summary}</span>
      </summary>
      {!!data.fields.length && (
        <dl className="catalog-facts">
          {data.fields.map(([key, value]) => (
            <div key={key}>
              <dt>{labels[key] ?? key}</dt>
              <dd>{value}</dd>
            </div>
          ))}
        </dl>
      )}
      {!!data.abilities.length && (
        <table className="catalog-abilities" aria-label="Caratteristiche">
          <thead>
            <tr>
              <th>Caratteristica</th>
              <th>Valore</th>
              <th>Mod.</th>
              <th>TS</th>
            </tr>
          </thead>
          <tbody>
            {data.abilities.map(([ability, score, modifier, save]) => (
              <tr key={ability}>
                <th scope="row">{labels[ability.toLowerCase()] ?? ability}</th>
                <td>{score}</td>
                <td>{modifier}</td>
                <td>{save}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      {data.tables?.map((table) => (
        <CatalogTable key={table.heading} table={table} />
      ))}
      {isClass ? (
        <details className="catalog-class-rules">
          <summary>
            {subclasses.length
              ? "Capacità e incantesimi della classe"
              : "Capacità, incantesimi e sottoclassi"}
          </summary>
          {subclassStart < 0 ? rules : rules.slice(0, subclassStart)}
        </details>
      ) : (
        rules
      )}
      {!!subclasses.length && (
        <SubclassIndex
          options={subclasses}
          srdRules={
            subclassStart < 0 ? undefined : (
              <>
                {data.sections[subclassStart].paragraphs.map((text, i) => (
                  <p key={i} lang="en">
                    {text}
                  </p>
                ))}
                {rules.slice(subclassStart + 1)}
              </>
            )
          }
        />
      )}
      {source}
    </details>
  );
}

function SubclassIndex({
  options,
  srdRules,
}: {
  options: ReturnType<typeof subclassesFor>;
  srdRules?: ReactNode;
}) {
  return (
    <section className="catalog-subclasses">
      <h4>Sottoclassi</h4>
      {options.map(({ label, page, srd, levels }) => (
        <details key={label} className="catalog-subclass">
          <summary>
            <span lang="en">{label}</span>
            <small>
              {srd && srdRules ? "Regole SRD" : "Riferimento al manuale"}
            </small>
          </summary>
          <dl className="catalog-facts">
            {levels.map(({ level, features }) => (
              <div key={level}>
                <dt>Livello {level}</dt>
                <dd lang="en">{features.join(", ")}</dd>
              </div>
            ))}
          </dl>
          {srd && srdRules ? (
            srdRules
          ) : (
            <a
              href="https://www.dndbeyond.com/sources/dnd/phb-2024/character-classes"
              target="_blank"
              rel="noreferrer"
            >
              Manuale del Giocatore 2024 · p. {page}
            </a>
          )}
        </details>
      ))}
    </section>
  );
}

function CatalogTable({ table }: { table: RuleTable }) {
  const title = labels[table.heading] ?? table.heading;
  return (
    <div
      className="catalog-table"
      role="region"
      aria-label={title}
      tabIndex={0}
    >
      <table>
        <caption>{title}</caption>
        <thead>
          <tr>
            {table.headers.map((header) => (
              <th scope="col" key={header}>
                {labels[header] ?? header}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {table.rows.map(([heading, ...values], index) => (
            <tr key={index}>
              <th scope="row">{heading}</th>
              {values.map((value, i) => (
                <td key={i}>{value}</td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

const creditLinks =
  /(https:\/\/www\.dndbeyond\.com\/srd|https:\/\/creativecommons\.org\/licenses\/by\/4\.0\/legalcode)/g;

export function Credits({
  notices,
  enriched,
}: {
  notices: string[];
  enriched: boolean;
}) {
  return (
    <details className="catalog-credits">
      <summary>Fonti e licenze</summary>
      {notices.map((notice) => (
        <p key={notice}>
          {notice.split(creditLinks).map((text, i) =>
            i % 2 ? (
              <a key={i} href={text}>
                {text}
              </a>
            ) : (
              <Fragment key={i}>{text}</Fragment>
            ),
          )}
        </p>
      ))}
      {enriched && (
        <p>
          Le schede dettagliate riprendono le regole del documento ufficiale con
          etichette italiane e formattazione adattata a DungeonSpace.
        </p>
      )}
    </details>
  );
}
