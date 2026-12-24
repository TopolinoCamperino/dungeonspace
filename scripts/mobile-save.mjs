import assert from "node:assert/strict";

export async function verifyMobileSave({ guest, player, second, cid, call, expect }) {
  const size = guest.viewportSize();
  await guest.setViewportSize({ width: 360, height: 800 });
  const button = (name) => guest.getByRole("button", { name, exact: true });
  const sheets = guest.getByText("Schede personaggio", { exact: true });
  const name = guest.getByLabel("Nome", { exact: true });
  const notes = guest.getByLabel("Note sugli incantesimi");
  const picker = guest.getByRole("combobox", { name: "Classe", exact: true });
  const spell = guest.getByRole("checkbox", { name: "Prova spell" });
  const read = (user, args = {}) =>
    call("rest/v1/rpc/sheets", { cid, ...args }, user.access_token);
  const save = async (reason, revision) => {
    if(revision>1) await guest.getByLabel("Motivo della modifica").fill(reason);
    await button("Salva scheda").click();
    await expect(button("Olmo · v" + revision)).toBeVisible();
  };
  await sheets.click();
  await button("Nuova scheda").click();
  await picker.selectOption({ label: "Prova class" });
  await button("Consulta il compendio").click();
  await guest.getByLabel("Cerca per nome").fill("Prova class");
  await expect(guest.locator(".catalog li")).toContainText(["Prova class"]);
  await button("Vai alle schede").click();
  await button("Continua").click();
  await guest.getByLabel("Specie (manuale)").fill("Umano");
  await button("Continua").click();
  await guest.getByLabel("Background (manuale)").fill("Guida");
  await button("Continua").click();
  await guest.getByLabel("CA", { exact: true }).fill("12");
  await guest.getByLabel("PF massimi", { exact: true }).fill("10");
  await guest.getByLabel("Velocità", { exact: true }).fill("30");
  for (let step = 1; step < 4; step++) await button("Continua").click();
  await guest.getByText("Incantesimi e slot", { exact: true }).click();
  await notes.fill("Nota manuale");
  await button("Continua").click();
  await button("Continua").click();
  await name.fill("Olmo");
  await button("Continua").click();
  await save("Creazione", 1);
  await button("Modifica Olmo · v1").click();
  await expect(guest.locator(".character-editor .score-grid").getByRole("spinbutton", { name: /^Forza/ })).toHaveJSProperty("readOnly", true);
  await expect(guest.getByLabel("Modificatori per forza", { exact: true })).toHaveJSProperty("readOnly", true);
  await guest.getByLabel("Cerca incantesimo").fill("Prova spell");
  await spell.check();
  await save("Apprendimento", 2);
  await guest.reload();
  await sheets.click();
  await button("Modifica Olmo · v2").click();
  await expect(name).toHaveValue("Olmo");
  await expect(notes).toHaveValue("Nota manuale");
  await expect(picker.locator("option:checked")).toHaveText("Prova class");
  await expect(spell).toBeChecked();
  assert.ok(await guest.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  await guest.setViewportSize(size);

  const sheet = (await read(player)).find((s) => s.data.fields.Nome === "Olmo");
  assert.equal(sheet.data.abilities.method, "standard");
  const invalid = structuredClone(sheet.data);
  invalid.fields.Forza = "30";
  assert.equal(await call("rest/v1/rpc/save_sheet", {
    cid, sid: sheet.sheet_id, expected: sheet.revision, assignee: player.user.id,
    payload: invalid, motive: "Punteggio non ammesso",
  }, player.access_token, true), 400);
  const history = { history: sheet.sheet_id };
  const versions = await read(player, history);
  assert.deepEqual(versions.map((v) => v.revision), [2, 1]);
  for (const { data } of versions) {
    assert.equal(data.fields.Nome, "Olmo");
    assert.equal(data.fields.Incantesimi, "Nota manuale");
    assert.equal(data.origins.class.label, "Prova class");
  }
  assert.deepEqual(versions[1].data.spellbook ?? {}, {});
  assert.deepEqual(sheet.data.spellbook, { "1": { spell: "Prova spell" } });
  assert.equal(sheet.data.fields["Incantesimi appresi"], "Prova spell");
  assert.ok(!(await read(second)).some((s) => s.sheet_id === sheet.sheet_id));
  assert.deepEqual(await read(second, history), []);
  for (const assignee of [player.user.id, second.user.id]) {
    const status = await call("rest/v1/rpc/save_sheet", {
      cid,
      sid: sheet.sheet_id,
      expected: sheet.revision,
      assignee,
      payload: { formula: "manual-v1", fields: { Nome: "Modifica altrui" } },
      motive: "Verifica permessi",
    }, second.access_token, true);
    assert.equal(status, 403);
  }
  assert.deepEqual(await read(player, history), versions);
  console.log("Scheda mobile, due revisioni, note, incantesimo e isolamento verificati");
}
