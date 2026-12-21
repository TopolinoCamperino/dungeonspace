import assert from "node:assert/strict";

// Materialize only the modifiers encountered in the pinned supplements.
export function expand(record, lookup) {
  const { _copy: copy, ...own } = record;
  if (!copy) return own;
  const parent = lookup(copy);
  assert(parent, JSON.stringify(copy).slice(0, 100));
  const data = { ...structuredClone(expand(parent, lookup)), ...own };
  for (const [path, ops] of Object.entries(copy._mod ?? {})) {
    const parts = path.split("."),
      key = parts.pop();
    const target = parts.reduce((o, p) => o[p], data);
    for (const m of [ops].flat()) {
      if (m === "remove") {
        delete target[key];
        continue;
      }
      if (m.mode === "setProp") {
        target[key] = m.value;
        continue;
      }
      if (m.mode === "replaceTxt") {
        for (const field of [
          "trait",
          "action",
          "bonus",
          "reaction",
          "legendary",
          "spellcasting",
          "entries",
          "headerEntries",
          "footerEntries",
        ]) {
          if (!data[field]) continue;
          data[field] = JSON.parse(
            JSON.stringify(data[field]).replace(
              new RegExp(m.replace, "g" + (m.flags ?? "")),
              m.with,
            ),
          );
        }
        continue;
      }
      if (m.mode === "addSkills") {
        const cr = Number(data.cr?.cr ?? data.cr);
        const prof = Number.isFinite(cr)
          ? Math.max(2, Math.ceil(cr / 4) + 1)
          : 2;
        for (const [skill, n] of Object.entries(m.skills)) {
          data.skill ??= {};
          const value = Math.floor((data.wis - 10) / 2) + prof * n;
          data.skill[skill] = (value >= 0 ? "+" : "") + value;
        }
        continue;
      }
      if (m.mode === "addSpells") {
        (data.spellcasting[0].will ??= []).push(...m.will);
        continue;
      }
      const list = (target[key] ??= []),
        items = [m.items].flat();
      switch (m.mode) {
        case "appendArr":
          list.push(...items);
          break;
        case "prependArr":
          list.unshift(...items);
          break;
        case "appendIfNotExistsArr":
          for (const v of items) if (!list.includes(v)) list.push(v);
          break;
        case "removeArr":
          target[key] = list.filter((x) => ![m.names].flat().includes(x.name));
          break;
        case "replaceArr": {
          const i = list.findIndex((x) => x.name === m.replace);
          assert(i >= 0, JSON.stringify(m).slice(0, 90));
          list.splice(i, 1, ...items);
          break;
        }
        default:
          throw Error(m.mode);
      }
    }
  }
  return data;
}
