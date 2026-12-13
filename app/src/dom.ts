// Kleiner Helfer zum Aufbau von Elementen; Text wird immer als Text gesetzt, nie als HTML.
type Attribute = Record<string, string | boolean | ((ev: Event) => void)>;
export function h<K extends keyof HTMLElementTagNameMap>(
  tag: K, attribute: Attribute = {}, ...kinder: (Node | string | null | undefined)[]
): HTMLElementTagNameMap[K] {
  const el = document.createElement(tag);
  for (const [name, wert] of Object.entries(attribute)) {
    if (typeof wert === 'function') el.addEventListener(name.replace(/^on/, ''), wert);
    else if (typeof wert === 'boolean') { if (wert) el.setAttribute(name, ''); }
    else el.setAttribute(name, wert);
  }
  for (const kind of kinder) if (kind != null) el.append(kind);
  return el;
}
export const nach = <T extends HTMLElement>(id: string): T => document.getElementById(id) as T;
