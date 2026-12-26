import { useState } from "react";
import {
  abilities,
  groupNames,
  harmOf,
  legendaryKey,
  skillsOf,
  type Block,
} from "../../packages/domain/creature";
import type { Table, Token } from "./board-table";

const written = groupNames.filter((name) => name !== "Azioni mitiche");
let last = 0;
const fresh = (move?: Block["moves"][number]) => ({ id: ++last, move });

/** What the master writes about an invented creature. */
export function CreatureForm({
  table,
  token,
  block,
}: {
  table: Table;
  token: Token;
  block?: Block;
}) {
  const { busy, call, board } = table;
  const [rows, set] = useState(() =>
    block?.moves.length ? block.moves.map((move) => fresh(move)) : [fresh()],
  );
  const [wrong, warn] = useState("");
  const kin = token.monster?.kin;
  const twins = kin
    ? (board?.tokens.filter((t) => t.monster?.kin === kin).length ?? 1) - 1
    : 0;
  async function save(form: HTMLFormElement) {
    const d = new FormData(form);
    const text = (name: string) => String(d.get(name) ?? "").trim();
    const number = (name: string) =>
      text(name) ? Number(text(name)) : undefined;
    const skills = text("skills");
    if (
      skillsOf(skills).length !==
      skills.split(/[,;\n]/).filter((part) => part.trim()).length
    )
      return warn("Scrivi le abilità così: Percezione +5, Furtività +6.");
    const moves: Block["moves"] = [];
    for (const { id } of rows) {
      const at = (name: string) => `${id}.${name}`;
      const name = text(at("name"));
      if (!name) continue;
      const harm = text(at("harm"));
      if (harm && !harmOf(harm))
        return warn(`Danni di ${name}: scrivi, ad esempio, 2d6+4 taglienti.`);
      if (!text(at("ability")) !== !text(at("dc")))
        return warn(`Tiro salvezza di ${name}: servono caratteristica e CD.`);
      const per = text(at("per"));
      const uses = number(at("uses"));
      if (per && !uses)
        return warn(`Usi di ${name}: scrivi quanti, o da che numero ricarica.`);
      if (per === "ricarica" && uses! > 6)
        return warn(`Ricarica di ${name}: il numero va da 2 a 6.`);
      // Empty fields are not kept.
      moves.push(
        JSON.parse(
          JSON.stringify({
            group: text(at("group")),
            name,
            hit: number(at("hit")),
            harm: harm || undefined,
            ability: text(at("ability")) || undefined,
            dc: number(at("dc")),
            uses: per ? uses : undefined,
            per: per || undefined,
            text: text(at("text")) || undefined,
          }),
        ),
      );
    }
    warn("");
    const sheet: Block = {
      scores: abilities.map(([key]) => number(key) ?? 10),
      saves: abilities.map(([key]) => number("ts-" + key) ?? null),
      skills,
      legendary: number("legendary") ?? 3,
      moves,
    };
    await call(
      "save_creature",
      {
        piece: token.id,
        block: sheet,
        start: number("init") ?? null,
        pace: number("speed") ?? null,
        together: d.has("together"),
      },
      { refused: "Scheda troppo lunga o non valida. Accorcia le descrizioni." },
    );
  }
  return (
    <details className="creature-form">
      <summary>{block ? "Modifica la scheda" : "Compila la scheda"}</summary>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          void save(e.currentTarget);
        }}
      >
        <div className="numbers">
          <label>
            Iniziativa
            <input
              name="init"
              type="number"
              min={-20}
              max={40}
              defaultValue={token.monster?.init}
            />
          </label>
          <label>
            Velocità in ft
            <input
              name="speed"
              type="number"
              min={0}
              max={999}
              step={5}
              defaultValue={token.monster?.speed}
            />
          </label>
        </div>
        <fieldset>
          <legend>Caratteristiche</legend>
          <div className="numbers">
            {abilities.map(([key, name], i) => (
              <label key={key}>
                {name}
                <input
                  name={key}
                  type="number"
                  min={1}
                  max={30}
                  defaultValue={block?.scores[i] ?? 10}
                />
              </label>
            ))}
          </div>
        </fieldset>
        <fieldset>
          <legend>Bonus ai tiri salvezza, se diverso</legend>
          <div className="numbers">
            {abilities.map(([key, name], i) => (
              <label key={key}>
                TS {name}
                <input
                  name={"ts-" + key}
                  type="number"
                  min={-10}
                  max={30}
                  defaultValue={block?.saves[i] ?? undefined}
                />
              </label>
            ))}
          </div>
        </fieldset>
        <label>
          Abilità
          <input
            name="skills"
            maxLength={300}
            placeholder="Percezione +5, Furtività +6"
            defaultValue={block?.skills}
          />
        </label>
        {rows.map(({ id, move }, i) => (
          <fieldset key={id}>
            <legend>Azione o tratto {i + 1}</legend>
            <label>
              Nome
              <input
                name={id + ".name"}
                maxLength={80}
                defaultValue={move?.name}
              />
            </label>
            <label>
              Tipo
              <select name={id + ".group"} defaultValue={move?.group}>
                {written.map((name) => (
                  <option key={name}>{name}</option>
                ))}
              </select>
            </label>
            <div className="numbers">
              <label>
                Bonus per colpire
                <input
                  name={id + ".hit"}
                  type="number"
                  min={-10}
                  max={30}
                  defaultValue={move?.hit}
                />
              </label>
              <label>
                Danni
                <input
                  name={id + ".harm"}
                  maxLength={100}
                  placeholder="2d6+4 taglienti"
                  defaultValue={move?.harm}
                />
              </label>
              <label>
                Tiro salvezza
                <select name={id + ".ability"} defaultValue={move?.ability}>
                  <option value="">Nessuno</option>
                  {abilities.map(([key, name]) => (
                    <option key={key}>{name}</option>
                  ))}
                </select>
              </label>
              <label>
                CD
                <input
                  name={id + ".dc"}
                  type="number"
                  min={1}
                  max={40}
                  defaultValue={move?.dc}
                />
              </label>
              <label>
                Limite
                <select name={id + ".per"} defaultValue={move?.per}>
                  <option value="">Nessuno</option>
                  <option value="giorno">Usi al giorno</option>
                  <option value="riposo">Usi per riposo</option>
                  <option value="ricarica">Ricarica col d6 da</option>
                </select>
              </label>
              <label>
                Numero
                <input
                  name={id + ".uses"}
                  type="number"
                  min={1}
                  max={20}
                  defaultValue={move?.uses}
                />
              </label>
            </div>
            <label>
              Descrizione
              <textarea
                name={id + ".text"}
                maxLength={1000}
                defaultValue={move?.text}
              />
            </label>
            <button
              type="button"
              onClick={() => set(rows.filter((row) => row.id !== id))}
            >
              Togli
            </button>
          </fieldset>
        ))}
        <button
          type="button"
          disabled={rows.length >= 20}
          onClick={() => set([...rows, fresh()])}
        >
          Aggiungi un’azione o un tratto
        </button>
        <label>
          {legendaryKey} per round
          <input
            name="legendary"
            type="number"
            min={1}
            max={9}
            defaultValue={block?.legendary ?? 3}
          />
        </label>
        {twins > 0 && (
          <label className="check-line">
            <input type="checkbox" name="together" defaultChecked />
            Vale anche per{" "}
            {twins === 1 ? "l’altra copia" : `le altre ${twins} copie`}
          </label>
        )}
        {wrong && <p role="alert">{wrong}</p>}
        <button className="turn-primary" disabled={busy}>
          Salva la scheda
        </button>
      </form>
    </details>
  );
}
