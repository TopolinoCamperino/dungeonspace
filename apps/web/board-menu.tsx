import {
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type KeyboardEvent,
  type ReactNode,
  type RefObject,
} from "react";
import { Icon, IconButton, type IconName } from "./board-icons";

/** The sections of the bar under the map, in the order they are shown. */
const parts = {
  fight: "Combattimento",
  turn: "Turni",
  state: "Stato e scheda",
  sight: "Visibilità",
  place: "Posizione",
  shape: "Aspetto",
  remove: "Rimozione",
} as const;

/** One line of a menu. It acts, or opens more lines or a small form. */
export type Item = {
  label: string;
  icon: IconName;
  /** A few words on the right, such as a distance. */
  hint?: string;
  run?: () => void;
  items?: Item[];
  panel?: (close: () => void) => ReactNode;
  checked?: boolean;
  disabled?: boolean;
  danger?: boolean;
  /** The step expected now. */
  lit?: boolean;
  /** Starts a new group of lines. */
  apart?: boolean;
  /** Also a button of the bar under the map, in this section. */
  part?: keyof typeof parts;
  /** For pieces, also a line of the short menu of the right button. */
  menu?: boolean;
};
/** Where a menu opens, and what it is about. */
export type Popup = {
  x: number;
  y: number;
  /** Opens above the point, for the bar at the bottom. */
  above?: boolean;
  /** A piece. */
  piece?: string;
  /** A text or a picture on the map. */
  prop?: string;
  /** A measure or an area fixed on the map. */
  mark?: string;
  /** Only the form of this line. */
  only?: IconName;
  /** A square of the map, and the corner of it nearest to the pointer. */
  cell?: { x: number; y: number };
  spot?: { x: number; y: number };
  /** The point pressed, by quarters of a cell. */
  near?: { x: number; y: number };
  door?: number;
  /** A list opened from the top of the table. */
  list?:
    | "scenes"
    | "waiting"
    | "group"
    | "blast"
    | "area-settings"
    | "layers"
    | "text"
    | "image"
    | { copies: string };
};

/** Joins the lines that apply, dropping the others. */
export const lines = (...list: (Item | false | undefined | null | "")[]) =>
  list.filter((item): item is Item => !!item);

/** The menu of the right button: what regards the thing pointed, and little else. */
export const brief = (items: Item[]) => items.filter((item) => item.menu);

/** Only what opens from one button of the bar. */
export const opened = (items: Item[], icon: IconName) => {
  const item = items.find((one) => one.icon === icon);
  return { items: item?.items, panel: item?.panel };
};
/** Names what one button of the bar opens. */
export const titled = (items: Item[], icon: IconName, name: string) => {
  const item = items.find((one) => one.icon === icon);
  return item ? item.label.replace("…", "") + " · " + name : name;
};

/** Every action on what is chosen, one press away and grouped by purpose. */
export function BarActions({
  items,
  about,
  open,
}: {
  items: Item[];
  /** What the opened forms regard. */
  about: Pick<Popup, "piece" | "prop" | "mark" | "list">;
  open: (popup: Popup) => void;
}) {
  return (Object.keys(parts) as (keyof typeof parts)[]).map((part) => {
    const own = items.filter((item) => item.part === part);
    return (
      own.length > 0 && (
        <div
          key={part}
          className="piece-actions"
          role="group"
          aria-label={parts[part]}
        >
          {own.map((item) => (
            <IconButton
              key={item.icon}
              icon={item.icon}
              label={item.label}
              className={[item.lit && "lit", item.danger && "danger"]
                .filter(Boolean)
                .join(" ")}
              disabled={item.disabled}
              aria-pressed={item.checked}
              aria-haspopup={
                item.items ? "menu" : item.panel ? "dialog" : undefined
              }
              onClick={(event) => {
                if (!item.items && !item.panel) return item.run?.();
                const box = event.currentTarget.getBoundingClientRect();
                open({
                  x: box.left + box.width / 2,
                  y: box.top,
                  above: true,
                  ...about,
                  only: item.icon,
                });
              }}
            />
          ))}
        </div>
      )
    );
  });
}

const inside = (element: EventTarget | null) =>
  element instanceof HTMLElement &&
  !!element.closest("input, select, textarea");

/** Keeps a floating box in the window, next to the point it starts from. */
function useSpot(
  box: RefObject<HTMLDivElement | null>,
  find: (width: number, height: number) => { left: number; top: number },
  key: unknown,
) {
  useLayoutEffect(() => {
    const element = box.current;
    if (!element) return;
    const place = () => {
      const { offsetWidth: w, offsetHeight: h } = element;
      const { left, top } = find(w, h);
      element.style.left =
        Math.max(8, Math.min(innerWidth - w - 8, left)) + "px";
      element.style.top =
        Math.max(8, Math.min(innerHeight - h - 8, top)) + "px";
    };
    place();
    const watch = new ResizeObserver(place);
    watch.observe(element);
    addEventListener("resize", place);
    return () => {
      watch.disconnect();
      removeEventListener("resize", place);
    };
  }, [key]);
}

function Lines({
  items,
  title,
  close,
  back,
}: {
  items: Item[];
  title: string;
  close: () => void;
  /** Returns to the lines this one was opened from. */
  back?: () => void;
}) {
  const [open, show] = useState<{ label: string; box: DOMRect }>();
  const timer = useRef<number>(undefined);
  const list = useRef<HTMLDivElement>(null);
  useEffect(() => () => clearTimeout(timer.current), []);
  const shown = items.find((item) => item.label === open?.label);
  const branch = (item: Item) => !!item.items || !!item.panel;
  const label = (target: Element) => target.getAttribute("data-line");
  const at = (target: Element) =>
    show({ label: label(target)!, box: target.getBoundingClientRect() });
  function keys(event: KeyboardEvent<HTMLDivElement>) {
    if (inside(event.target)) return;
    const buttons = [
      ...list.current!.querySelectorAll<HTMLElement>(
        ":scope > button:not(:disabled)",
      ),
    ];
    const now = buttons.indexOf(event.target as HTMLElement);
    const to = {
      ArrowDown: (now + 1) % buttons.length,
      ArrowUp: (Math.max(now, 0) + buttons.length - 1) % buttons.length,
      Home: 0,
      End: buttons.length - 1,
    }[event.key];
    if (to !== undefined) buttons[to]?.focus();
    else if (
      event.key === "ArrowRight" &&
      now >= 0 &&
      buttons[now].ariaHasPopup
    )
      at(buttons[now]);
    else if (event.key === "ArrowLeft" && back) back();
    else return;
    event.preventDefault();
    event.stopPropagation();
  }
  return (
    <>
      <div
        className="menu-lines"
        role="menu"
        aria-label={title}
        ref={list}
        onKeyDown={keys}
      >
        {items.map((item) => (
          <button
            key={item.label}
            type="button"
            data-line={item.label}
            role={item.checked === undefined ? "menuitem" : "menuitemcheckbox"}
            aria-checked={item.checked}
            aria-haspopup={
              item.items ? "menu" : item.panel ? "dialog" : undefined
            }
            aria-expanded={branch(item) ? item === shown : undefined}
            disabled={item.disabled}
            className={
              [
                item.danger && "danger",
                item.lit && "lit",
                item.apart && "apart",
              ]
                .filter(Boolean)
                .join(" ") || undefined
            }
            onPointerEnter={(event) => {
              if (event.pointerType !== "mouse") return;
              clearTimeout(timer.current);
              const line = event.currentTarget;
              // The pointer may cross other lines on its way to a form.
              timer.current = window.setTimeout(() => {
                if (inside(document.activeElement)) return;
                if (branch(item)) at(line);
                else show(undefined);
              }, 160);
            }}
            onClick={(event) => {
              clearTimeout(timer.current);
              if (branch(item)) return at(event.currentTarget);
              close();
              item.run?.();
            }}
          >
            <Icon name={item.icon} size={20} />
            <span>{item.label}</span>
            {item.hint && <small>{item.hint}</small>}
            {item.checked && <Icon name="check" size={18} />}
            {branch(item) && <Icon name="next" size={16} />}
          </button>
        ))}
      </div>
      {shown && open && branch(shown) && (
        <Branch
          key={shown.label}
          item={shown}
          box={open.box}
          close={close}
          keep={() => clearTimeout(timer.current)}
          back={() => {
            const line = [...(list.current?.children ?? [])].find(
              (child) => label(child) === shown.label,
            );
            show(undefined);
            (line as HTMLElement | undefined)?.focus();
          }}
        />
      )}
    </>
  );
}

/** What a line opens: beside it, or over it where there is no room. */
function Branch({
  item,
  box,
  close,
  back,
  keep,
}: {
  item: Item;
  box: DOMRect;
  close: () => void;
  back: () => void;
  keep: () => void;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const narrow = innerWidth < 640;
  useSpot(
    ref,
    (w) => ({
      left: narrow
        ? box.left - 6
        : box.right + w + 14 < innerWidth
          ? box.right + 8
          : box.left - w - 8,
      top: box.top - 7,
    }),
    box,
  );
  useEffect(() => {
    ref.current
      ?.querySelector<HTMLElement>(
        "input:not([type=checkbox]), .menu-lines > button:not(:disabled), button:not(.menu-back)",
      )
      ?.focus({ preventScroll: true });
  }, []);
  return (
    <div
      className="flyout"
      ref={ref}
      role={item.panel ? "dialog" : undefined}
      aria-label={item.panel ? item.label : undefined}
      onPointerEnter={keep}
      onKeyDown={(event) => {
        if (event.key !== "Escape") return;
        event.stopPropagation();
        back();
      }}
    >
      {(narrow || item.panel) && (
        <p className="menu-title">
          {narrow && (
            <button
              type="button"
              className="menu-back"
              aria-label="Indietro"
              onClick={back}
            >
              <Icon name="back" size={18} />
            </button>
          )}
          {item.label}
        </p>
      )}
      {item.items ? (
        <Lines
          items={item.items}
          title={item.label}
          close={close}
          back={back}
        />
      ) : (
        <div className="menu-panel">{item.panel?.(close)}</div>
      )}
    </div>
  );
}

/** The menu of the right button, and the small forms of the bar. */
export function Flyout({
  popup,
  title,
  items,
  panel,
  close,
}: {
  popup: Popup;
  title: string;
  /** Read again at every change of the table: a menu never shows the past. */
  items?: Item[];
  panel?: Item["panel"];
  close: () => void;
}) {
  const ref = useRef<HTMLDivElement>(null);
  useSpot(
    ref,
    (w, h) => ({
      left: popup.above
        ? popup.x - w / 2
        : popup.x + w + 8 > innerWidth
          ? popup.x - w
          : popup.x + 2,
      top: popup.above ? popup.y - h - 8 : popup.y + 2,
    }),
    popup,
  );
  useEffect(() => {
    const before = document.activeElement;
    ref.current
      ?.querySelector<HTMLElement>(
        ".menu-lines > button:not(:disabled), input:not([type=checkbox]), button",
      )
      ?.focus({ preventScroll: true });
    return () => {
      // Where the focus was, unless an action has already moved it.
      if (
        before instanceof HTMLElement &&
        (!document.activeElement || document.activeElement === document.body)
      )
        before.focus({ preventScroll: true });
    };
  }, [popup]);
  const pressed = useRef(false);
  const gone = !panel && !items?.length;
  useEffect(() => {
    if (gone) close();
  }, [gone]);
  return (
    <div
      className="flyout-layer"
      onKeyDown={(event) => {
        if (event.key !== "Escape" && event.key !== "Tab") return;
        // In a form Tab goes from one field to the next.
        if (event.key === "Tab" && !items) return;
        if (
          event.key === "Tab" &&
          (event.target as Element).closest("[role=dialog]")
        )
          return;
        event.preventDefault();
        close();
      }}
    >
      <div
        className="flyout-back"
        onPointerDown={(event) => {
          pressed.current = event.button === 2;
          if (!pressed.current) close();
        }}
        onWheel={close}
        onContextMenu={(event) => {
          // A second press of the right button opens the menu of what is there.
          event.preventDefault();
          // The late echo of the press that has opened this one is not a second.
          if (!pressed.current) return;
          const { clientX, clientY } = event;
          close();
          requestAnimationFrame(() =>
            document.elementFromPoint(clientX, clientY)?.dispatchEvent(
              new MouseEvent("contextmenu", {
                bubbles: true,
                cancelable: true,
                clientX,
                clientY,
              }),
            ),
          );
        }}
      />
      <div
        className="flyout"
        ref={ref}
        role={items ? undefined : "dialog"}
        aria-label={items ? undefined : title}
        onContextMenu={(event) => {
          if (!inside(event.target)) event.preventDefault();
        }}
      >
        <p className="menu-title">{title}</p>
        {items ? (
          <Lines items={items} title={title} close={close} />
        ) : (
          <div className="menu-panel">{panel?.(close)}</div>
        )}
      </div>
    </div>
  );
}

/** Names the buttons made of an icon alone, when pointed or focused. */
export function Tips({ root }: { root: RefObject<HTMLElement | null> }) {
  const [tip, show] = useState<{ text: string; box: DOMRect; side: string }>();
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const area = root.current;
    if (!area) return;
    let timer: number | undefined;
    let current: Element | null = null;
    const hide = () => {
      clearTimeout(timer);
      current = null;
      show(undefined);
    };
    const point = (target: EventTarget | null, wait: number) => {
      const next =
        target instanceof Element ? target.closest("[data-tip]") : null;
      if (next === current) return;
      hide();
      current = next;
      if (!next) return;
      timer = window.setTimeout(() => {
        if (!next.isConnected) return;
        show({
          text: next.getAttribute("data-tip")!,
          box: next.getBoundingClientRect(),
          side:
            next.closest("[data-tips]")?.getAttribute("data-tips") ?? "above",
        });
      }, wait);
    };
    const over = (event: PointerEvent) =>
      event.pointerType === "mouse" && point(event.target, 220);
    const focus = (event: FocusEvent) =>
      (event.target as Element).matches(":focus-visible") &&
      point(event.target, 0);
    area.addEventListener("pointerover", over);
    area.addEventListener("pointerleave", hide);
    area.addEventListener("pointerdown", hide);
    area.addEventListener("focusin", focus);
    area.addEventListener("focusout", hide);
    addEventListener("scroll", hide, true);
    return () => {
      clearTimeout(timer);
      area.removeEventListener("pointerover", over);
      area.removeEventListener("pointerleave", hide);
      area.removeEventListener("pointerdown", hide);
      area.removeEventListener("focusin", focus);
      area.removeEventListener("focusout", hide);
      removeEventListener("scroll", hide, true);
    };
  }, [root]);
  useSpot(
    ref,
    (w, h) => {
      const { left, top, right, bottom, width, height } = tip!.box;
      if (tip!.side === "right" && innerWidth > 780)
        return { left: right + 8, top: top + (height - h) / 2 };
      if (tip!.side === "left" && innerWidth > 780)
        return { left: left - w - 8, top: top + (height - h) / 2 };
      return {
        left: left + (width - w) / 2,
        top: top - h - 8 < 8 ? bottom + 8 : top - h - 8,
      };
    },
    tip,
  );
  return tip ? (
    <div className="tip" ref={ref} aria-hidden="true">
      {tip.text}
    </div>
  ) : null;
}
