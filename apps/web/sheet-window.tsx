import { useEffect, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";

// Reserve the window in the click handler, before the asynchronous save.
export function useSheetWindow(onDismiss: () => void) {
  const current = useRef<Window | null>(null);
  const [target, setTarget] = useState<HTMLElement>();
  useEffect(() => {
    function close() {
      current.current?.close();
      current.current = null;
    }
    window.addEventListener("pagehide", close);
    return () => {
      window.removeEventListener("pagehide", close);
      close();
    };
  }, []);
  function close() {
    current.current?.close();
    current.current = null;
    setTarget(undefined);
  }
  function open(name: string) {
    close();
    const popup = window.open(
      "",
      "_blank",
      "popup=yes,width=940,height=850,resizable=yes,scrollbars=yes",
    );
    if (!popup) return false;
    current.current = popup;
    const doc = popup.document;
    doc.title = name + " · DungeonSpace";
    const viewport = doc.createElement("meta");
    viewport.name = "viewport";
    viewport.content = "width=device-width, initial-scale=1";
    doc.head.append(viewport);
    document
      .querySelectorAll('style, link[rel="stylesheet"]')
      .forEach((node) => doc.head.append(node.cloneNode(true)));
    doc.documentElement.lang = "it";
    doc.body.className = "portal sheet-window";
    const root = doc.createElement("div");
    root.className = "character-sheets";
    doc.body.append(root);
    popup.addEventListener(
      "pagehide",
      () => {
        if (current.current === popup) {
          current.current = null;
          setTarget(undefined);
          onDismiss();
        }
      },
      { once: true },
    );
    setTarget(root);
    return true;
  }
  function render(content: ReactNode) {
    return target ? createPortal(content, target) : content;
  }
  return { open, close, render, active: !!target };
}
