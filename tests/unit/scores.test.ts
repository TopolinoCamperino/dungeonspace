import { readFileSync } from "node:fs";
import { expect, test } from "vitest";
import { classes } from "../../packages/domain/creation";
import { stats } from "../../packages/domain/sheet";
import backgrounds from "../../packages/domain/score-backgrounds.json";
import {
  allocation, allowedStats, bonusChoices, cost, scoreDraft, scoreFields,
  setBase, spent, standard, validScores, type Allocation,
} from "../../packages/domain/scores";

test("la serie standard è una permutazione anche dopo lo scambio", () => {
  for (const rule of classes) {
    const draft = scoreDraft(undefined, rule.names[0], "Guida", rule.array);
    for (const value of standard) {
      const next = setBase(draft, 0, value);
      expect(next.standard[0]).toBe(value);
      expect([...next.standard].sort((a,b) => b-a)).toEqual(standard);
      const plan = allocation(next);
      expect(validScores(plan, "Guida", scoreFields(plan))).toBe(true);
    }
    expect(setBase(draft, 0, 16)).toBe(draft);
  }
});

test("l'acquisto addebita e restituisce il costo marginale senza superare 27", () => {
  let d = scoreDraft(undefined, "Mago", "Sage");
  d.method = "points";
  expect(d.points).toEqual([8,8,8,8,8,8]);
  expect([8,9,10,11,12,13,14,15].map(cost)).toEqual([0,1,2,3,4,5,7,9]);
  for (const n of [7, 16, 8.5, NaN]) expect(setBase(d, 1, n)).toBe(d);
  for (let i = 0; i < 3; i++) d = setBase(d, i, 15);
  expect(spent(d.points)).toBe(27);
  expect(setBase(d, 3, 9)).toBe(d);
  d = setBase(d, 0, 14);
  expect(spent(d.points)).toBe(25);
  d = setBase(d, 3, 10);
  expect(setBase(d, 0, 15)).toBe(d);
  const plan = allocation(d);
  expect(validScores(plan, "Sage", scoreFields(plan))).toBe(true);
  expect(validScores({ ...plan, method: "standard" }, "Sage", scoreFields(plan))).toBe(false);
});

test("il cambio di background aggiorna solo i bonus e conserva entrambe le distribuzioni", () => {
  const d = setBase(scoreDraft(undefined, "Mago", "Sage"), 0, 8);
  const bought = setBase({ ...d, method: "points" }, 3, 15);
  const next = scoreDraft(bought, "Mago", "Soldato");
  expect(next.standard).toEqual(d.standard);
  expect(next.points).toEqual(bought.points);
  expect(next.bonus).toEqual([1,1,1,0,0,0]);
  expect(allowedStats("Archaeologist")).toEqual([1,3,4]);
  expect(bonusChoices("Personalizzato")).toEqual([[0,0,0,0,0,0]]);
});

test("sette distribuzioni legali per background e stesse regole lato server", () => {
  const sql = readFileSync("supabase/migrations/20261222010000_ability_scores.sql","utf8");
  expect(JSON.parse(sql.split("$rules$")[1])).toEqual(backgrounds);
  for (const name of Object.keys(backgrounds)) {
    const choices = bonusChoices(name);
    expect(new Set(choices.map((a) => a.join(""))).size).toBe(7);
    for (const bonus of choices) {
      const plan: Allocation = { method: "standard", base: standard, bonus };
      const fields = scoreFields(plan);
      expect(validScores(plan, name, fields)).toBe(true);
      expect(validScores(plan, name, { ...fields, Forza: "30" })).toBe(false);
      expect(validScores(plan, name, { ...fields, "mod-v1/Forza": "Extra +1" })).toBe(false);
      expect(stats.reduce((sum,k) => sum + Number(fields[k]),0)).toBe(75);
    }
  }
});
