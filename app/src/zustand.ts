// Einstellungen: ein Objekt, in localStorage gehalten. Prozessdaten werden bewusst nicht gespeichert.
export type Theme = 'hell' | 'dunkel' | 'system';
export type Sprache = 'de' | 'en';
export interface Einstellungen { theme: Theme; sprache: Sprache; akzent: string; schrift: string }

const SCHLUESSEL = 'pavo:einstellungen';
/** Schluessel bis 0.9.4 ("BPMN-Werkbank"); wird einmal uebernommen. */
const SCHLUESSEL_ALT = 'bpmn-werkbank:einstellungen';
export const VORGABE: Einstellungen = { theme: 'system', sprache: 'de', akzent: 'blau', schrift: 'normal' };

export function pruefe(roh: unknown): Einstellungen {
  const r = (roh && typeof roh === 'object' ? roh : {}) as Record<string, unknown>;
  const aus = <T extends string>(wert: unknown, erlaubt: readonly T[], sonst: T): T =>
    erlaubt.includes(wert as T) ? (wert as T) : sonst;
  return {
    theme: aus(r.theme, ['hell', 'dunkel', 'system'] as const, VORGABE.theme),
    sprache: aus(r.sprache, ['de', 'en'] as const, VORGABE.sprache),
    akzent: aus(r.akzent, ['blau', 'petrol', 'violett'] as const, VORGABE.akzent),
    schrift: aus(r.schrift, ['klein', 'normal', 'gross'] as const, VORGABE.schrift),
  };
}

export function laden(): Einstellungen {
  try { return pruefe(JSON.parse(localStorage.getItem(SCHLUESSEL) ?? localStorage.getItem(SCHLUESSEL_ALT) ?? '{}')); } catch { return { ...VORGABE }; }
}
export function speichern(e: Einstellungen): void {
  try { localStorage.setItem(SCHLUESSEL, JSON.stringify(e)); localStorage.removeItem(SCHLUESSEL_ALT); } catch { /* privater Modus: Einstellung gilt nur fuer diese Sitzung */ }
}
export function zuruecksetzen(): void {
  try { localStorage.removeItem(SCHLUESSEL); localStorage.removeItem(SCHLUESSEL_ALT); } catch { /* nichts zu loeschen */ }
}
