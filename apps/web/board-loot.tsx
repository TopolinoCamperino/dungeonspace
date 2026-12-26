import { useEffect, useState } from "react";
import { IconButton } from "./board-icons";
import type { Table } from "./board-table";
import { coins } from "./sheet-details";
import type { Sheet } from "./sheets";

type Loot = {
  id: string;
  label: string;
  quantity: number;
  coin: boolean;
  note: string;
};

/** What the group has found. The sheets are those the person can write on. */
export function LootPanel({
  table,
  sheets,
}: {
  table: Table;
  sheets: Sheet[];
}) {
  const { db, cid, dm, busy, call, pulse } = table;
  const [rows, set] = useState<Loot[]>();
  const [failed, fail] = useState(false);
  const [coin, mint] = useState(false);
  const [hero, choose] = useState("");
  useEffect(() => {
    let active = true;
    const read = () =>
      void db.rpc("loot", { cid }).then(({ data, error }) => {
        if (!active) return;
        fail(!!error);
        if (!error) set(Array.isArray(data) ? data : []);
      });
    read();
    const timer = setInterval(read, 15000);
    return () => {
      active = false;
      clearInterval(timer);
    };
  }, [db, cid, pulse]);
  const taker = sheets.find((s) => s.sheet_id === hero) ?? sheets[0];
  return (
    <div className="loot">
      <h3>Bottino del gruppo</h3>
      {failed && <p role="alert">Bottino non disponibile. Riprovo tra poco.</p>}
      {rows?.length === 0 && (
        <p>
          {dm
            ? "Aggiungi monete e oggetti trovati: i giocatori li prendono da qui."
            : "Non c’è ancora nulla da spartire."}
        </p>
      )}
      {!!rows?.length && sheets.length > 1 && (
        <label>
          {dm ? "Consegna a" : "Prendi con"}
          <select
            value={taker?.sheet_id}
            onChange={(e) => choose(e.target.value)}
          >
            {sheets.map((s) => (
              <option key={s.sheet_id} value={s.sheet_id}>
                {s.data.fields.Nome}
              </option>
            ))}
          </select>
        </label>
      )}
      {rows?.map((row) => (
        <form
          key={row.id + row.quantity}
          className="loot-row"
          onSubmit={(e) => {
            e.preventDefault();
            void call("take_loot", {
              item: row.id,
              hero: taker?.sheet_id,
              quantity: Number(new FormData(e.currentTarget).get("quantity")),
            });
          }}
        >
          <p>
            <b>{row.label}</b>
            {row.quantity > 1 && " × " + row.quantity}
            {row.note && <small>{row.note}</small>}
          </p>
          <input
            aria-label={"Quantità di " + row.label}
            name="quantity"
            type="number"
            min={1}
            max={row.quantity}
            defaultValue={row.quantity}
          />
          <IconButton
            type="submit"
            icon="take"
            label={dm ? "Consegna" : "Prendi"}
            disabled={busy || !taker}
          />
          {dm && (
            <IconButton
              icon="close"
              label={"Togli " + row.label}
              disabled={busy}
              onClick={() => call("drop_loot", { item: row.id })}
            />
          )}
        </form>
      ))}
      {dm && rows?.some((row) => row.coin) && (
        <IconButton
          icon="coins"
          label="Dividi le monete fra i personaggi"
          disabled={busy}
          onClick={() => call("split_coins")}
        />
      )}
      {dm && (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            const form = e.currentTarget,
              d = new FormData(form);
            void call("add_loot", {
              rid: crypto.randomUUID(),
              label: d.get("label"),
              quantity: Number(d.get("quantity")),
              coin,
              note: d.get("note") ?? "",
            }).then(({ ok }) => ok && form.reset());
          }}
        >
          <h3>Aggiungi al bottino</h3>
          <label>
            Che cosa
            <select
              value={coin ? "coin" : "item"}
              onChange={(e) => mint(e.target.value === "coin")}
            >
              <option value="item">Oggetto</option>
              <option value="coin">Monete</option>
            </select>
          </label>
          <label>
            {coin ? "Moneta" : "Nome"}
            {coin ? (
              <select name="label" defaultValue="Oro">
                {coins.map((name) => (
                  <option key={name}>{name}</option>
                ))}
              </select>
            ) : (
              <input name="label" required maxLength={120} />
            )}
          </label>
          <label>
            Quantità
            <input
              name="quantity"
              type="number"
              required
              min={1}
              max={1000000}
              defaultValue={1}
            />
          </label>
          {!coin && (
            <label>
              Nota
              <input name="note" maxLength={200} />
            </label>
          )}
          <IconButton
            type="submit"
            icon="plus"
            label="Aggiungi"
            disabled={busy}
          />
        </form>
      )}
    </div>
  );
}
