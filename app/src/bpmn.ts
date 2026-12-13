// Liest eine bestehende BPMN-2.0-Datei (zum Beispiel aus ARIS exportiert) in das Prozess-JSON zurueck,
// damit sie bearbeitet und analysiert werden kann. Was das Prozess-JSON nicht kennt, wird gezaehlt und ausgelassen.
import { BpmnModdle } from 'bpmn-moddle';
import { FORMAT, type Typ } from './prozess';

/* eslint-disable @typescript-eslint/no-explicit-any */
export interface Verweis { art: 'schritt' | 'lane' | 'pool'; id: string }
export interface Uebernahme { roh: unknown; ids: Map<string, Verweis>; ausgelassen: number;
  /** Inklusive, ereignisbasierte und komplexe Gateways: das Prozess-JSON kennt nur Entweder-oder und Parallel. */
  gateways: number }

const AUFGABEN = ['Task', 'UserTask', 'ServiceTask', 'ManualTask', 'SendTask', 'ReceiveTask', 'ScriptTask', 'BusinessRuleTask', 'SubProcess', 'CallActivity', 'Transaction', 'AdHocSubProcess'];
const TYP: Record<string, Typ> = {
  ...Object.fromEntries(AUFGABEN.map((a) => [a, 'aufgabe' as Typ])),
  StartEvent: 'start', EndEvent: 'ende',
  IntermediateThrowEvent: 'zwischenereignis', IntermediateCatchEvent: 'zwischenereignis', BoundaryEvent: 'zwischenereignis',
  ExclusiveGateway: 'entscheidung', InclusiveGateway: 'entscheidung', EventBasedGateway: 'entscheidung', ComplexGateway: 'entscheidung',
  ParallelGateway: 'parallel',
};
const ANDERE_GATEWAYS = ['InclusiveGateway', 'EventBasedGateway', 'ComplexGateway'];
const kurz = (el: any): string => String(el?.$type ?? '').replace(/^bpmn:/, '');
const doku = (el: any): string => (el?.documentation ?? []).map((d: any) => String(d.text ?? '').trim()).filter(Boolean).join('\n\n');

export async function ausBpmn(xml: string, ersatzName: string): Promise<Uebernahme> {
  const { rootElement, warnings } = await new BpmnModdle().fromXML(xml);
  const defs = rootElement as any;
  const wurzeln: any[] = defs.rootElements ?? [];
  const kollab = wurzeln.find((r) => kurz(r) === 'Collaboration');
  const prozesse = wurzeln.filter((r) => kurz(r) === 'Process');

  const vergeben = new Set<string>();
  const ids = new Map<string, Verweis>();
  const neu = (orig: string, art: Verweis['art'], vor: string): string => {
    let basis = String(orig ?? '').replace(/[^A-Za-z0-9_-]/g, '_');
    if (!/^[A-Za-z_]/.test(basis)) basis = vor + basis;
    let id = basis;
    for (let i = 2; vergeben.has(id); i++) id = `${basis}_${i}`;
    vergeben.add(id);
    ids.set(orig, { art, id });
    return id;
  };

  const beteiligte: { id: string; name: string; prozess: any }[] = kollab
    ? (kollab.participants ?? []).map((t: any) => ({ id: t.id, name: t.name, prozess: t.processRef }))
    : prozesse.map((p) => ({ id: `${p.id}_pool`, name: p.name, prozess: p }));

  // Was der Leser nicht versteht (zum Beispiel unzulaessige IDs), fehlt im Ergebnis und zaehlt als ausgelassen
  let ausgelassen = warnings.length, gateways = 0;
  const pools: any[] = [];
  const schritte: any[] = [];
  const kanten: { von: string; zu: string; name: string }[] = [];
  const poolMitSchritten = new Set<string>();

  for (const b of beteiligte) {
    const poolId = neu(b.id, 'pool', 'p_');
    const pool: any = { id: poolId, name: b.name || b.prozess?.name || poolId };
    pools.push(pool);
    if (!b.prozess) continue;

    // Lanes: nur die innersten, verschachtelte Lanes werden flach gemacht
    const laneVon = new Map<string, string>();
    const lanes: any[] = [];
    const sammle = (liste: any[] = []) => {
      for (const l of liste) {
        if (l.childLaneSet?.lanes?.length) { sammle(l.childLaneSet.lanes); continue; }
        const id = neu(l.id, 'lane', 'l_');
        lanes.push({ id, name: l.name || id });
        for (const k of l.flowNodeRef ?? []) laneVon.set(k.id, id);
      }
    };
    for (const ls of b.prozess.laneSets ?? []) sammle(ls.lanes);
    if (lanes.length) pool.lanes = lanes;

    for (const el of b.prozess.flowElements ?? []) {
      const t = kurz(el);
      if (t === 'SequenceFlow') { kanten.push({ von: el.sourceRef?.id, zu: el.targetRef?.id, name: el.name ?? '' }); continue; }
      const typ = TYP[t];
      if (!typ) { ausgelassen++; continue; }
      if (ANDERE_GATEWAYS.includes(t)) gateways++;
      const id = neu(el.id, 'schritt', 's_');
      ausgelassen += (el.flowElements ?? []).length; // Inhalt eines Teilprozesses
      schritte.push({ id, typ, name: el.name ?? '', lane: laneVon.get(el.id) ?? lanes[0]?.id ?? poolId, beschreibung: doku(el), weiter: [] });
      poolMitSchritten.add(b.id);
      // Angeheftetes Ereignis: haengt im Ablauf hinter seiner Aufgabe
      if (t === 'BoundaryEvent' && el.attachedToRef) kanten.push({ von: el.attachedToRef.id, zu: el.id, name: '' });
    }
  }

  const schritt = new Map(schritte.map((s) => [s.id, s]));
  const alsSchritt = (orig: string) => (ids.get(orig)?.art === 'schritt' ? ids.get(orig)!.id : undefined);
  for (const k of kanten) {
    const von = alsSchritt(k.von), zu = alsSchritt(k.zu);
    if (!von || !zu) { ausgelassen++; continue; }
    schritt.get(von).weiter.push(k.name ? { zu, bedingung: k.name } : zu);
  }

  const nachrichten: any[] = [];
  for (const n of kollab?.messageFlows ?? []) {
    const ende = (el: any): string | undefined => {
      if (kurz(el) === 'Participant') return poolMitSchritten.has(el.id) ? undefined : ids.get(el.id)?.id;
      return alsSchritt(el?.id);
    };
    const von = ende(n.sourceRef), nach = ende(n.targetRef);
    if (!von || !nach) { ausgelassen++; continue; }
    nachrichten.push({ von, nach, name: n.name ?? '' });
  }

  const name = kollab?.name || (prozesse.length === 1 ? prozesse[0].name : '') || ersatzName;
  return { roh: { format: FORMAT, name, zusammenfassung: doku(kollab), pools, schritte, nachrichten }, ids, ausgelassen, gateways };
}
