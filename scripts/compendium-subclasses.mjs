import { readFileSync } from "node:fs";
import { fetchBooks, hashes, revision } from "./beta-books.mjs";

const source = "XPHB";
const shortLabel = (label) =>
  typeof label === "string" &&
  label.length > 0 &&
  label.length < 100 &&
  !/[\r\n{}<>]/.test(label);

function references(review) {
  if (
    review.scope !== "private-review" ||
    review.revision !== revision ||
    JSON.stringify(review.hashes) !== JSON.stringify(hashes)
  ) {
    throw Error("Indice di revisione non corrispondente alla fonte fissata");
  }
  const entries = review.entries.filter((entry) => entry.source === source);
  const classes = entries.filter(({ kind }) => kind === "class");
  const subclasses = entries.filter(
    ({ kind, record }) => kind === "subclass" && record.classSource === source,
  );
  const features = entries.filter(
    ({ kind, record }) =>
      kind === "subclassFeature" &&
      record.classSource === source &&
      record.subclassSource === source,
  );
  if (classes.length !== 12 || subclasses.length !== 48) {
    throw Error("Conteggio delle classi o delle sottoclassi inatteso");
  }

  return Object.fromEntries(
    classes.map((item) => {
      const choices = subclasses.filter(
        ({ record }) => record.className === item.label,
      );
      if (
        choices.length !== 4 ||
        choices.filter(({ record }) => record.srd52 === true).length !== 1
      ) {
        throw Error("Sottoclassi inattese per " + item.label);
      }
      const options = choices.map(({ id, label, page, record }) => {
        if (!shortLabel(label) || !Number.isInteger(page) || page < 1) {
          throw Error("Riferimento non valido per " + id);
        }
        const levels = new Map();
        for (const feature of features) {
          if (
            feature.record.className !== item.label ||
            feature.record.subclassShortName !== record.shortName ||
            feature.label === label
          )
            continue;
          const { level } = feature.record;
          if (
            !shortLabel(feature.label) ||
            !Number.isInteger(level) ||
            level < 3 ||
            level > 20
          ) {
            throw Error("Capacità non valida per " + id);
          }
          const names = levels.get(level) ?? new Set();
          names.add(feature.label);
          levels.set(level, names);
        }
        if (!levels.size) throw Error("Capacità mancanti per " + id);
        return {
          label,
          page,
          srd: record.srd52 === true,
          levels: [...levels]
            .sort(([left], [right]) => left - right)
            .map(([level, names]) => ({ level, features: [...names] })),
        };
      });
      if (new Set(options.map(({ label }) => label)).size !== 4) {
        throw Error("Sottoclasse duplicata per " + item.label);
      }
      return [item.id, options];
    }),
  );
}

const [file] = process.argv.slice(2);
const review = file
  ? JSON.parse(readFileSync(file, "utf8"))
  : await fetchBooks();
process.stdout.write(JSON.stringify(references(review), null, 2) + "\n");
