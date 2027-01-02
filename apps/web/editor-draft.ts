import type { SupabaseClient } from "@supabase/supabase-js";
import { useEffect, useRef, useState } from "react";
import {
  closed,
  most,
  opened,
  type Draft,
  type Plan,
  type Point,
} from "../../packages/domain/plan-edit";
import type { Proposal } from "./find-walls";

export type Saving =
  "loading" | "failed" | "saved" | "waiting" | "saving" | "offline" | "clash";

/** Long enough not to keep a version for every stroke. */
const pause = 20_000,
  apart = 60_000,
  swift = 700;
type Kept = { base: number; plan: Plan };

const key = (mid: string) => "map-draft:" + mid;
function kept(mid: string): Kept | undefined {
  try {
    const value = JSON.parse(localStorage.getItem(key(mid)) ?? "null");
    return Array.isArray(value?.plan?.edges) ? value : undefined;
  } catch {
    return undefined;
  }
}

/**
 * The draft with its past, kept on this device at once and in the database at
 * every pause. Every save there is a version that can be taken back.
 */
export function useDraft({
  db,
  cid,
  mid,
  live,
  measure,
}: {
  db: SupabaseClient;
  /** Missing where a map is prepared for all the campaigns of the account. */
  cid: string | null;
  mid: string;
  /** At the table the others see every change at once. */
  live?: boolean;
  /** The size of the picture for squares this large, once it is known. */
  measure: (step: number) => Point | undefined;
}) {
  const [draft, set] = useState<Draft>({ step: 50, edges: [], marks: [] });
  const [past, before] = useState<Draft[]>([]),
    [future, after] = useState<Draft[]>([]);
  const [revision, rev] = useState<number>();
  const [saving, tell] = useState<Saving>("loading");
  const [recovered, recover] = useState(false);
  const saved = useRef<Draft>(undefined),
    proposal = useRef<Proposal>(undefined),
    last = useRef(0),
    busy = useRef<Promise<number | undefined>>(undefined);
  const now = useRef({ draft, revision, measure, saving });
  now.current = { draft, revision, measure, saving };

  useEffect(() => {
    let active = true;
    void db.rpc("plan_draft", { cid, mid }).then(({ data, error }) => {
      if (!active) return;
      if (error) return tell("failed");
      const revision: number = data?.[0]?.revision ?? 0;
      const plan = data?.[0]?.data as Plan | undefined;
      const first = plan ? opened(plan) : now.current.draft;
      saved.current = first;
      set(first);
      rev(revision);
      tell("saved");
      // What this device had not managed to send, if nobody saved after it.
      const local = kept(mid);
      if (local?.base === revision) {
        before([first]);
        set(opened(local.plan));
        recover(true);
        tell("waiting");
      }
    });
    return () => {
      active = false;
    };
  }, [db, cid, mid]);

  const dirty = saved.current !== undefined && saved.current !== draft;
  function local() {
    const { draft, revision, measure } = now.current;
    const size = measure(draft.step);
    if (!size || revision === undefined || saved.current === draft) return;
    try {
      const value: Kept = { base: revision, plan: closed(draft, size) };
      localStorage.setItem(key(mid), JSON.stringify(value));
    } catch {
      // Without room on the device the database is enough.
    }
  }

  /** The version saved, or undefined when it was refused. */
  function save(): Promise<number | undefined> {
    if (busy.current) return busy.current.then(() => save());
    const { draft, revision, measure } = now.current;
    const size = measure(draft.step);
    if (!size || revision === undefined) return Promise.resolve(undefined);
    if (saved.current === draft && revision) return Promise.resolve(revision);
    const run = async () => {
      tell("saving");
      last.current = Date.now();
      try {
        const { data, error } = await db.rpc("save_plan", {
          cid,
          mid,
          expected: revision,
          plan: closed(draft, size),
        });
        if (error) {
          if (error.code !== "PT409") throw error;
          // Somebody else has saved: the next save goes after theirs.
          const { data: theirs } = await db.rpc("plan_draft", { cid, mid });
          rev((now.current.revision = theirs?.[0]?.revision ?? revision));
          tell("clash");
          return undefined;
        }
        const version = data as number;
        rev((now.current.revision = version));
        saved.current = draft;
        if (now.current.draft === draft) {
          localStorage.removeItem(key(mid));
          tell("saved");
        } else tell("waiting");
        const found = proposal.current;
        if (found && draft.edges.length) {
          proposal.current = undefined;
          // It helps to improve the search. The draft is safe even without it.
          void db
            .rpc("keep_proposal", { cid, mid, version, proposal: found })
            .then(() => undefined);
        }
        return version;
      } catch {
        tell("offline");
        return undefined;
      } finally {
        busy.current = undefined;
      }
    };
    return (busy.current = run());
  }

  useEffect(() => {
    if (!dirty || saving === "clash") return;
    const near = setTimeout(local, 400);
    const far = setTimeout(
      () => void save(),
      live ? swift : Math.max(pause, last.current + apart - Date.now()),
    );
    return () => {
      clearTimeout(near);
      clearTimeout(far);
    };
  }, [draft, dirty, saving === "clash"]);
  useEffect(() => {
    /** After a clash only the master decides to go over the other version. */
    const pending = () =>
      saved.current &&
      saved.current !== now.current.draft &&
      now.current.saving !== "clash";
    const leave = () => {
      local();
      if (document.visibilityState === "hidden" && pending()) void save();
    };
    addEventListener("pagehide", local);
    document.addEventListener("visibilitychange", leave);
    return () => {
      removeEventListener("pagehide", local);
      document.removeEventListener("visibilitychange", leave);
      local();
      if (pending()) void save();
    };
  }, []);

  return {
    draft,
    revision,
    saving,
    recovered,
    dirty,
    save,
    /** False when the draft would be too large for the database. */
    change(next: Partial<Draft>) {
      const whole = { ...draft, ...next };
      if (whole.edges.length > most && whole.edges.length > draft.edges.length)
        return false;
      before([...past.slice(-99), draft]);
      after([]);
      set((now.current.draft = whole));
      if (saving !== "clash") tell("waiting");
      return true;
    },
    propose(found: Proposal) {
      proposal.current = found;
    },
    undo: past.length
      ? () => {
          after([draft, ...future]);
          before(past.slice(0, -1));
          set(past[past.length - 1]);
          if (saving !== "clash") tell("waiting");
        }
      : undefined,
    redo: future.length
      ? () => {
          before([...past, draft]);
          after(future.slice(1));
          set(future[0]);
          if (saving !== "clash") tell("waiting");
        }
      : undefined,
  };
}
