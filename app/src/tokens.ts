// Uebertraegt design-tokens.json in CSS-Variablen. Einzige Stelle, an der Token-Werte gelesen werden.
import tokens from '../design-tokens.json';
import type { Einstellungen } from './zustand';

type Karte = Record<string, string>;
const ohneKommentar = (o: object): Karte =>
  Object.fromEntries(Object.entries(o).filter(([k, v]) => !k.startsWith('$') && typeof v === 'string')) as Karte;

export function aufgeloestesTheme(e: Einstellungen): 'hell' | 'dunkel' {
  if (e.theme !== 'system') return e.theme;
  return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dunkel' : 'hell';
}

export function farben(e: Einstellungen): Karte {
  const theme = aufgeloestesTheme(e);
  const f = { ...ohneKommentar(tokens.farbe[theme]) };
  const akzent = (tokens.akzent as unknown as Record<string, Karte>)[e.akzent];
  if (akzent) { f['akzent'] = akzent[theme]; f['akzent-text'] = akzent[`${theme}-text`]; }
  return f;
}

export function anwenden(e: Einstellungen): void {
  const theme = aufgeloestesTheme(e);
  const stil = document.documentElement.style;
  const setze = (name: string, wert: string) => stil.setProperty(`--${name}`, wert);

  for (const [k, v] of Object.entries(farben(e))) setze(`farbe-${k}`, v);
  for (const [k, v] of Object.entries(ohneKommentar(tokens.farbe.seitenleiste))) setze(`sl-${k}`, v);
  for (const [k, v] of Object.entries(tokens.abstand)) setze(`abstand-${k}`, v);
  for (const [k, v] of Object.entries(tokens.radius)) setze(`radius-${k}`, v);

  const skala = Number((tokens.schrift.skalierung as unknown as Karte)[e.schrift] ?? '1');
  for (const [k, v] of Object.entries(tokens.schrift.groesse)) setze(`schrift-${k}`, `${Math.round(parseFloat(v) * skala * 10) / 10}px`);
  setze('schrift-text', tokens.schrift.familie.text);
  setze('schrift-mono', tokens.schrift.familie.mono);
  for (const [k, v] of Object.entries(tokens.schrift.zeilenhoehe)) setze(`zeile-${k}`, v);
  for (const [k, v] of Object.entries(tokens.schrift.staerke)) setze(`staerke-${k}`, v);

  const k = tokens.kachel;
  setze('kachel-radius', k.radius);
  setze('kachel-innenabstand', k.innenabstand);
  setze('kachel-rahmenbreite', k.rahmenbreite);
  setze('kachel-schatten', theme === 'dunkel' ? k.schatten['ruhe-dunkel'] : k.schatten.ruhe);
  setze('kachel-schatten-hover', theme === 'dunkel' ? k.schatten['hover-dunkel'] : k.schatten.hover);
  setze('bewegung-schnell', tokens.bewegung.schnell);
  setze('bewegung-kurve', tokens.bewegung.kurve);

  document.documentElement.dataset.theme = theme;
  stil.colorScheme = theme === 'dunkel' ? 'dark' : 'light';
}

export const akzentNamen = Object.keys(tokens.akzent).filter((k) => !k.startsWith('$'));
export const schriftStufen = Object.keys(tokens.schrift.skalierung).filter((k) => !k.startsWith('$'));
export function akzentFarbe(name: string, e: Einstellungen): string {
  return (tokens.akzent as unknown as Record<string, Karte>)[name][aufgeloestesTheme(e)];
}

/** Farben und Schrift fuer den Report: immer das helle Theme, damit der Ausdruck lesbar bleibt. */
export function druckStil(): Karte {
  return { ...ohneKommentar(tokens.farbe.hell), schrift: tokens.schrift.familie.text };
}
