import { pick } from "./desk";

export function reveal(id: string) {
  const target = document.getElementById(id);
  if (target instanceof HTMLDetailsElement) pick(target, true);
  target?.focus({ preventScroll: true });
  target?.scrollIntoView({ block: "start" });
}
