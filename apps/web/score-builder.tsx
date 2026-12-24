import { stats, explain } from "../../packages/domain/sheet";
import {
  allowedStats, bonusChoices, budget, cost, setBase, spent, standard,
  type ScoreDraft,
} from "../../packages/domain/scores";

const signed = (n: number) => n >= 0 ? "+" + n : String(n);
export function ScoreBuilder({ draft, change }: {
  draft: ScoreDraft;
  change: (next: ScoreDraft) => void;
}) {
  const values = draft[draft.method];
  const buying = draft.method === "points";
  const remaining = budget - spent(draft.points);
  const choices = bonusChoices(draft.background);
  const eligible = allowedStats(draft.background);
  return (
    <section className="score-builder" aria-label="Assegnazione delle caratteristiche">
      <div className="score-methods" role="group" aria-label="Metodo di creazione">
        <button type="button" aria-pressed={!buying} aria-label="Serie standard"
          onClick={() => change({ ...draft, method: "standard" })}>
          <strong>Serie standard</strong>
          <small>15 · 14 · 13 · 12 · 10 · 8</small>
        </button>
        <button type="button" aria-pressed={buying} aria-label="Acquisto a punti"
          onClick={() => change({ ...draft, method: "points" })}>
          <strong>Acquisto a punti</strong>
          <small>27 punti · da 8 a 15</small>
        </button>
      </div>
      {buying ? (
        <div className="score-budget">
          <div>
            <strong role="status">{remaining} punti rimasti su {budget}</strong>
            <progress aria-label="Punti spesi" value={budget - remaining} max={budget} />
          </div>
          <button type="button" disabled={remaining === budget}
            onClick={() => change({ ...draft, points: stats.map(() => 8) })}>
            Azzera
          </button>
          <small>Spendi tutti i 27 punti. Ogni aumento costa 1 punto fino a 13 e 2 punti per arrivare a 14 e a 15. Riducendo un valore recuperi il costo.</small>
        </div>
      ) : (
        <small>Ogni valore si usa una sola volta. Seleziona un punteggio per scambiarlo con quello di un’altra caratteristica.</small>
      )}
      <div className="ability-list">
        {stats.map((name, i) => {
          const value = values[i], bonus = draft.bonus[i], total = value + bonus;
          const price = cost(value + 1) - cost(value);
          return (
            <div className="ability-line" key={name}>
              <div>
                <strong>{name}</strong>
                <small>{buying ? cost(value) + " pt spesi" : "Base " + value}
                  {bonus ? " · +" + bonus : ""}</small>
              </div>
              {buying ? (
                <div className="ability-stepper">
                  <button type="button" disabled={value <= 8} aria-label={"Riduci " + name}
                    onClick={() => change(setBase(draft, i, value - 1))}>−</button>
                  <b aria-label={"Base " + name}>{value}</b>
                  <button type="button" aria-label={"Aumenta " + name}
                    disabled={value >= 15 || price > remaining}
                    onClick={() => change(setBase(draft, i, value + 1))}>+</button>
                </div>
              ) : (
                <select aria-label={"Base " + name} value={value}
                  onChange={(e) => change(setBase(draft, i, Number(e.target.value)))}>
                  {standard.map((n) => <option key={n} value={n}>{n}</option>)}
                </select>
              )}
              <div className="ability-total">
                <strong key={total} aria-label={"Totale " + name}>{total}</strong>
                <small>Mod. {signed(explain(total).base)}</small>
              </div>
            </div>
          );
        })}
      </div>
      <div className="score-origin">
        <strong>Bonus del background · {draft.background}</strong>
        {eligible.length ? (
          <>
            <small>I bonus si sommano ai valori base senza consumare punti. Puoi aumentare {eligible.map((i) => stats[i]).join(", ")}.</small>
            <label>
              Distribuzione dei bonus
              <select value={draft.bonus.join("")} onChange={(e) => {
                const bonus = choices.find((v) => v.join("") === e.target.value);
                if (bonus) change({ ...draft, bonus });
              }}>
                {choices.map((bonus, i) => (
                  <option key={bonus.join("")} value={bonus.join("")}>
                    {i === 0 ? "+1 a tutte e tre" :
                      "+2 " + stats[bonus.indexOf(2)] + " e +1 " + stats[bonus.indexOf(1)]}
                  </option>
                ))}
              </select>
            </label>
          </>
        ) : <small>Background personalizzato. Nessun bonus automatico. Puoi tornare a Identità e scegliere un background del catalogo.</small>}
      </div>
    </section>
  );
}
