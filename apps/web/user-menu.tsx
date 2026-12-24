import { useEffect, useRef, useState, type FormEvent } from "react";
import type { SupabaseClient, User } from "@supabase/supabase-js";
import "./user-menu.css";

/** Everything about the person signed in, at the top right of every page. */
export function UserMenu({ db, user }: { db: SupabaseClient; user: User }) {
  const root = useRef<HTMLDivElement>(null);
  const seal = useRef<HTMLButtonElement>(null);
  const [open, show] = useState(false);
  const [busy, wait] = useState(false);
  const [message, tell] = useState("");
  const email = user.email ?? "";
  useEffect(() => {
    if (!open) return;
    function outside(event: Event) {
      if (!root.current?.contains(event.target as Node)) show(false);
    }
    function key(event: KeyboardEvent) {
      if (event.key !== "Escape") return;
      show(false);
      seal.current?.focus();
    }
    addEventListener("pointerdown", outside);
    addEventListener("focusin", outside);
    addEventListener("keydown", key);
    return () => {
      removeEventListener("pointerdown", outside);
      removeEventListener("focusin", outside);
      removeEventListener("keydown", key);
    };
  }, [open]);
  async function perform(action: () => Promise<void>) {
    if (busy) return;
    wait(true);
    tell("");
    try {
      await action();
    } catch {
      tell("Operazione non riuscita. Controlla la connessione e riprova.");
    } finally {
      wait(false);
    }
  }
  function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const password = String(new FormData(form).get("password"));
    void perform(async () => {
      const { error } = await db.auth.updateUser({ password });
      if (error) {
        tell("Password non aggiornata. Prova con una password diversa.");
        return;
      }
      form.reset();
      tell("Password aggiornata.");
    });
  }
  function leave() {
    void perform(async () => {
      const { error } = await db.auth.signOut({ scope: "local" });
      if (error) throw error;
      try {
        // The next visit starts from the doors, not from the last table.
        for (const kept of ["campaign:", "table:"])
          sessionStorage.removeItem(kept + user.id);
      } catch {
        /* Storage is optional. */
      }
    });
  }
  return (
    <div className={"user-menu" + (open ? " open" : "")} ref={root}>
      <button
        ref={seal}
        className="user-seal"
        aria-label="Il tuo account"
        aria-expanded={open}
        aria-controls="utente"
        onClick={() => {
          show(!open);
          tell("");
        }}
      >
        <b aria-hidden="true">{email.charAt(0).toUpperCase() || "?"}</b>
        <em aria-hidden="true">{email.split("@")[0]}</em>
        <svg viewBox="0 0 12 8" aria-hidden="true">
          <path d="M1 1.5 6 6.5 11 1.5" />
        </svg>
      </button>
      {open && (
        <div
          id="utente"
          className="user-panel"
          role="group"
          aria-label="Il tuo account"
        >
          <p>
            <small>Accesso eseguito come</small>
            <strong>{email}</strong>
          </p>
          <details>
            <summary>Imposta password</summary>
            <form onSubmit={save}>
              <label>
                Nuova password
                <input
                  name="password"
                  type="password"
                  minLength={8}
                  required
                  autoComplete="new-password"
                  placeholder="Almeno 8 caratteri"
                />
              </label>
              <button disabled={busy}>Salva password</button>
            </form>
          </details>
          <button className="user-leave" disabled={busy} onClick={leave}>
            Esci
          </button>
          {message && <p role="status">{message}</p>}
        </div>
      )}
    </div>
  );
}
