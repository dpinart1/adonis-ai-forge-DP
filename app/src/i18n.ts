// Zweisprachige Oberflaeche. Deutsch ist Leitfassung; fehlt ein englischer Schluessel, erscheint der deutsche Text.
import de from './i18n/de.json';
import en from './i18n/en.json';
import type { Sprache } from './zustand';

type Baum = { [k: string]: string | Baum };
const TEXTE: Record<Sprache, Baum> = { de, en };
let aktuell: Sprache = 'de';

function suche(baum: Baum, schluessel: string): string | undefined {
  let knoten: string | Baum | undefined = baum;
  for (const teil of schluessel.split('.')) {
    if (typeof knoten !== 'object') return undefined;
    knoten = knoten[teil];
  }
  return typeof knoten === 'string' ? knoten : undefined;
}

export function t(schluessel: string, werte: Record<string, string | number> = {}): string {
  const text = suche(TEXTE[aktuell], schluessel) ?? suche(TEXTE.de, schluessel) ?? schluessel;
  return text.replace(/\{(\w+)\}/g, (_, n: string) => String(werte[n] ?? ''));
}
export function hat(schluessel: string): boolean { return suche(TEXTE.de, schluessel) !== undefined; }
export function sprache(): Sprache { return aktuell; }

/** Setzt die Sprache und beschriftet alle statischen Elemente des Seitengeruests. */
export function setzeSprache(s: Sprache): void {
  aktuell = s;
  document.documentElement.lang = s;
  const jedes = (attr: string, tu: (el: HTMLElement, text: string) => void) =>
    document.querySelectorAll<HTMLElement>(`[${attr}]`).forEach((el) => tu(el, t(el.getAttribute(attr)!)));
  jedes('data-i18n', (el, text) => { el.textContent = text; });
  jedes('data-i18n-aria', (el, text) => el.setAttribute('aria-label', text));
  jedes('data-i18n-title', (el, text) => { el.title = text; });
  jedes('data-i18n-placeholder', (el, text) => el.setAttribute('placeholder', text));
  document.title = t('app.titel');
}
