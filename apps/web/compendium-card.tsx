import { Fragment } from "react";
import sources from "../../sources.lock.json";

export type CardData = {
  page: number;
  subtitle?: string;
  fields: [string, string][];
  abilities: [string, string, string, string][];
  sections: { heading: string; paragraphs: string[] }[];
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
}: {
  label: string;
  description: string;
  data?: CardData;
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
        {source}
      </div>
    );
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
      {data.sections.map(({ heading, paragraphs }, index) => (
        <section className="catalog-rule" key={index} lang="en">
          <h4 lang="it">{labels[heading] ?? heading}</h4>
          {paragraphs.map((text, i) => (
            <p key={i}>{text}</p>
          ))}
        </section>
      ))}
      {source}
    </details>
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
