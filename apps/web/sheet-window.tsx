import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { createPortal } from "react-dom";
import type { SupabaseClient } from "@supabase/supabase-js";
import { inFeet } from "../../packages/domain/sheet";
import { SheetPreview } from "./sheet-preview";
import type { Play } from "./sheet-parts";
import type { Sheet } from "./sheets";

type Opened = {
  db: SupabaseClient;
  cid: string | null;
  sheet: Sheet;
  /** Its own window, or null when the browser has refused it. */
  popup?: Window | null;
};
/** At the table of the campaign a sheet is played, not only read. */
type Seat = {
  cid: string;
  play: (sheet: Sheet, last: string, tell: (roll: string) => void) => Seated;
};
export type Seated = { sheet: Sheet; play?: Play; head: ReactNode };
/** Without a campaign it edits every sheet of the player. */
type Editor = { cid?: string; edit: (sheet: Sheet) => void };
type Windows = {
  show: (opened: Omit<Opened, "popup">) => void;
  /** Straight in a window of its own. To be called while a press is handled. */
  detach: (opened: Omit<Opened, "popup">) => void;
  /** The table says how its sheets are played, as long as it is open. */
  sit: (seat: Seat | null) => void;
  close: (id: string) => void;
  clear: () => void;
  /** Newer versions read elsewhere reach the sheets already open. */
  refresh: (rows: Sheet[]) => void;
  /** The campaign page lends its editor while it is free. */
  lend: (editor: Editor) => () => void;
};

/** An empty window dressed as the page, or null when popups are blocked. */
function frameWindow() {
  const opened = window.open(
    "",
    "_blank",
    "popup=yes,width=1060,height=880,resizable=yes,scrollbars=yes",
  );
  if (!opened) return null;
  const doc = opened.document;
  const viewport = doc.createElement("meta");
  viewport.name = "viewport";
  viewport.content = "width=device-width, initial-scale=1";
  doc.head.append(viewport);
  document
    .querySelectorAll('style, link[rel="stylesheet"]')
    .forEach((node) => doc.head.append(node.cloneNode(true)));
  doc.documentElement.lang = "it";
  doc.body.className = "portal sheet-window";
  return opened;
}

const Context = createContext<Windows | null>(null);
export function useSheetWindows() {
  const windows = useContext(Context);
  if (!windows) throw Error("SheetWindows is missing");
  return windows;
}

/**
 * The sheets of a campaign, or null when they cannot be read. A player also
 * reads the characters of the others, after their own.
 */
export async function readSheets(
  db: SupabaseClient,
  cid: string | null,
): Promise<Sheet[] | null> {
  const [own, party] = await Promise.all([
    db.rpc("sheets", { cid }).then(listed),
    cid ? db.rpc("party_sheets", { cid }).then(listed) : [],
  ]);
  return (
    own && party && [...own, ...party.map((s) => ({ ...s, readOnly: true }))]
  );
}
/** The characters of the player, free or in a campaign. */
export async function readCharacters(db: SupabaseClient) {
  return listed(await db.rpc("my_characters"));
}
function listed({ data, error }: { data: unknown; error: unknown }) {
  if (error || !Array.isArray(data)) return null;
  return data.map((s: Sheet) => ({
    ...s,
    data: { ...s.data, fields: inFeet(s.data.fields) },
  }));
}

/** Holds the open sheets above every page, so they outlive the campaign desk. */
export function SheetWindows({ children }: { children: ReactNode }) {
  const [list, set] = useState<Opened[]>([]);
  const [editor, borrow] = useState<Editor>();
  const popups = useRef(new Map<string, Window>());
  const [seat, sit] = useState<Seat | null>(null);
  const windows = useMemo<Windows>(() => {
    const show = (opened: Opened) => {
      const id = opened.sheet.sheet_id;
      popups.current.get(id)?.focus();
      set((all) =>
        all.some((o) => o.sheet.sheet_id === id)
          ? all.map((o) => (o.sheet.sheet_id === id ? opened : o))
          : [...all, opened],
      );
    };
    return {
      show,
      detach(opened) {
        const there = popups.current.has(opened.sheet.sheet_id);
        show(there ? opened : { ...opened, popup: frameWindow() });
      },
      sit,
      close: (id) => set((all) => all.filter((o) => o.sheet.sheet_id !== id)),
      clear: () => set([]),
      refresh: (rows) =>
        set((all) =>
          all.map((o) => {
            const row = rows.find((r) => r.sheet_id === o.sheet.sheet_id);
            return row && row.revision > o.sheet.revision
              ? { ...o, sheet: row }
              : o;
          }),
        ),
      lend(editor) {
        borrow(editor);
        return () => borrow((now) => (now === editor ? undefined : now));
      },
    };
  }, []);
  return (
    <Context.Provider value={windows}>
      {children}
      {list.map((opened) => (
        <SheetWindow
          key={opened.sheet.sheet_id}
          {...opened}
          popups={popups.current}
          local={!!editor?.cid}
          played={seat?.cid === opened.cid ? seat.play : undefined}
          edit={
            editor && (!editor.cid || editor.cid === opened.cid)
              ? editor.edit
              : undefined
          }
        />
      ))}
    </Context.Provider>
  );
}

function SheetWindow({
  db,
  cid,
  sheet,
  popup: given,
  popups,
  local,
  edit,
  played,
}: Opened & {
  popups: Map<string, Window>;
  local: boolean;
  edit?: (sheet: Sheet) => void;
  played?: Seat["play"];
}) {
  const { close, refresh } = useSheetWindows();
  const id = sheet.sheet_id;
  const [popup, setPopup] = useState<Window | null>(given ?? null);
  const [blocked, block] = useState(given === null);
  const [last, tell] = useState("");
  const table = played?.(sheet, last, tell);
  const { data } = table?.sheet ?? sheet;
  const name = String(data.fields.Nome);
  const frame = useRef<HTMLDialogElement>(null);
  const scroll = useRef(0);
  // The same element moves between the page and the window: what was unfolded
  // or rolled on the sheet stays there.
  const [host] = useState(() => {
    const element = document.createElement("div");
    element.className = "character-sheets sheet-page";
    return element;
  });
  const dismiss = useCallback(() => close(id), [close, id]);

  useLayoutEffect(() => {
    if (popup) popup.document.body.append(host);
    else {
      frame.current?.append(host);
      if (!frame.current?.open) frame.current?.showModal();
    }
    host.scrollTop = scroll.current;
  }, [popup, host]);

  useEffect(() => {
    if (!popup) return;
    popups.set(id, popup);
    const shut = () => popup.close();
    popup.addEventListener("pagehide", dismiss);
    window.addEventListener("pagehide", shut);
    return () => {
      popups.delete(id);
      popup.removeEventListener("pagehide", dismiss);
      window.removeEventListener("pagehide", shut);
      shut();
    };
  }, [popup, popups, id, dismiss]);

  useEffect(() => {
    if (popup) popup.document.title = name + " · DungeonSpace";
  }, [popup, name]);

  // A sheet can stay open for a whole session, next to the map.
  useEffect(() => {
    let active = true;
    const timer = setInterval(() => {
      void readSheets(db, cid).then((rows) => {
        if (!active || !rows) return;
        if (rows.some((r) => r.sheet_id === id)) refresh(rows);
        else dismiss();
      });
    }, 10000);
    return () => {
      active = false;
      clearInterval(timer);
    };
  }, [db, cid, id, refresh, dismiss]);

  function detach() {
    const opened = frameWindow();
    block(!opened);
    if (!opened) return;
    scroll.current = host.scrollTop;
    setPopup(opened);
  }
  function attach() {
    scroll.current = host.scrollTop;
    setPopup(null);
    window.focus();
  }

  return (
    <>
      {!popup && (
        <div className="portal sheet-layer">
          <dialog
            ref={frame}
            className="sheet-viewer"
            aria-label={name}
            onClose={dismiss}
            onMouseDown={(event) => {
              // Only the dark around the sheet is the dialog itself.
              if (event.target === event.currentTarget)
                event.currentTarget.close();
            }}
          />
        </div>
      )}
      {createPortal(
        <>
          <div className="window-tools">
            {edit && !sheet.readOnly && (
              <button
                type="button"
                className="sheet-primary"
                onClick={() => {
                  window.focus();
                  edit(sheet);
                }}
              >
                {local ? "Modifica nella campagna" : "Modifica"}
              </button>
            )}
            <button type="button" onClick={popup ? attach : detach}>
              {popup ? "Riaggancia alla pagina" : "Sgancia in una finestra"}
            </button>
            <button
              type="button"
              onClick={() => (popup ? dismiss() : frame.current?.close())}
            >
              Chiudi scheda
            </button>
            {blocked && (
              <p role="alert">
                Il browser ha bloccato la finestra. Consenti i popup per questo
                sito e riprova.
              </p>
            )}
          </div>
          {/* One tree in and out of the table, so the open chapters stay. */}
          <div className={table && "field-sheet"}>
            {table?.head}
            <SheetPreview {...data} playable play={table?.play} />
          </div>
        </>,
        host,
      )}
    </>
  );
}
