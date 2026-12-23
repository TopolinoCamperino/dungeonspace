import { test, expect } from "vitest";
import { inFeet, measure } from "../../packages/domain/sheet";
import { initialValues } from "../../packages/domain/creation";
test("la conversione delle schede precedenti non si ripete", () => {
  const key = "Incantesimo preparato 1 · Gittata";
  const data = inFeet({ Velocità: "10.5", [key]: "9 metri", Nome: "9 metri" });
  expect(data).toMatchObject({
    Velocità: "35",
    [key]: "30 ft",
    Nome: "9 metri",
  });
  expect(inFeet(data)).toEqual(data);
  expect(inFeet({ ...data, [key]: "1 mi" })[key]).toBe("5280 ft");
  expect(measure("Velocità", "30")).toBe("30 ft");
  expect(initialValues({}, undefined, undefined, "Goliath").Velocità).toBe(
    "35",
  );
  expect(initialValues({}, undefined, undefined, "Human").Velocità).toBe("30");
});
