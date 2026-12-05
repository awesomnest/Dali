import { batchAmount } from '../inventory/batch.js';

export type PreparationNode = {
  id: string;
  mealId?: string | null;
  recipeId: string | null;
  recipeVersion: number | null;
  targetPortions: string;
  actualPortions: string | null;
  plannedAt: string;
  status: 'planned' | 'completed' | 'cancelled';
  storage: { method: 'fridge' | 'freezer' | 'other'; storedAt: string } | null;
  defrostAt: string | null;
  reservationIds: string[];
};
export type PreparationEdge = { id: string; sourceId: string; targetId: string; quantity: string; replacesIngredientIds?: string[] };
export type PreparationConflict = {
  code: 'shortage' | 'cancelled_dependency' | 'source_not_ready' | 'defrost_required' | 'defrost_timing' | 'storage_timing' | 'upstream_conflict';
  nodeId: string;
  targetId?: string;
  shortage?: string;
};
export type PreparationAnalysis = { conflicts: PreparationConflict[]; releaseReservationIds: string[] };

const uuid = (value: unknown): value is string => typeof value === 'string' && /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value);
function date(value: unknown): number {
  if (typeof value !== 'string') throw new RangeError('Invalid timestamp');
  const match=/^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2}):(\d{2})(?:\.\d{1,3})?(Z|[+-]\d{2}:\d{2})$/.exec(value);
  if (!match) throw new RangeError('Invalid timestamp');
  const [,y,m,d,h,minute,second,zone]=match;
  const year=Number(y), month=Number(m), day=Number(d), calendar=new Date(0);
  calendar.setUTCFullYear(year,month-1,day);
  if (year<1 || calendar.getUTCFullYear()!==year || calendar.getUTCMonth()!==month-1 || calendar.getUTCDate()!==day || Number(h)>23 || Number(minute)>59 || Number(second)>59 || (zone!=='Z' && (Number(zone.slice(1,3))>23 || Number(zone.slice(4,6))>59)) || !Number.isFinite(Date.parse(value))) throw new RangeError('Invalid timestamp');
  return Date.parse(value);
}
function quantity(value: unknown, positive = false): bigint {
  try { const result = batchAmount(value as string); if (positive && result === 0n) throw new RangeError(); return result; } catch { throw new RangeError('Invalid quantity'); }
}
function format(value: bigint): string {
  const whole=value/1000000n, fraction=(value%1000000n).toString().padStart(6,'0').replace(/0+$/, '');
  return fraction ? `${whole}.${fraction}` : whole.toString();
}

/** Validate an acyclic preparation graph and derive conflicts without changing inventory. */
export function analyzePreparationGraph(nodes: PreparationNode[], edges: PreparationEdge[]): PreparationAnalysis {
  if (!Array.isArray(nodes) || !Array.isArray(edges) || nodes.length > 500 || edges.length > 2000) throw new RangeError('Invalid graph');
  const byId = new Map<string, PreparationNode>();
  const times = new Map<string, number>(), linkedMeals = new Set<string>();
  for (const n of nodes) {
    if (!n || !uuid(n.id) || byId.has(n.id)) throw new RangeError('Invalid or duplicate node id');
    if (n.mealId!=null) { if (!uuid(n.mealId) || (n.status==='planned' && linkedMeals.has(n.mealId.toLowerCase()))) throw new RangeError('Invalid or duplicate linked meal'); if(n.status==='planned')linkedMeals.add(n.mealId.toLowerCase()); }
    if ((n.recipeId === null) !== (n.recipeVersion === null) || (n.recipeId !== null && (!uuid(n.recipeId) || !Number.isSafeInteger(n.recipeVersion) || n.recipeVersion! < 1))) throw new RangeError('Invalid recipe reference');
    quantity(n.targetPortions, true);
    if (n.actualPortions !== null) quantity(n.actualPortions);
    if (!['planned','completed','cancelled'].includes(n.status)) throw new RangeError('Invalid status');
    if (n.status==='completed' && n.actualPortions===null) throw new RangeError('Completed preparation requires actual yield');
    if (n.storage !== null) { if (!n.storage || !['fridge','freezer','other'].includes(n.storage.method)) throw new RangeError('Invalid storage'); date(n.storage.storedAt); }
    if (n.defrostAt !== null) date(n.defrostAt);
    if (!Array.isArray(n.reservationIds) || n.reservationIds.length > 500 || n.reservationIds.some(id => !uuid(id)) || new Set(n.reservationIds).size !== n.reservationIds.length) throw new RangeError('Invalid reservations');
    byId.set(n.id,n); times.set(n.id,date(n.plannedAt));
  }
  const edgeIds = new Set<string>(), incoming = new Map<string, number>(), outgoing = new Map<string, PreparationEdge[]>();
  for (const n of nodes) { incoming.set(n.id,0); outgoing.set(n.id,[]); }
  for (const e of edges) {
    if (!e || !uuid(e.id) || edgeIds.has(e.id)) throw new RangeError('Invalid or duplicate edge id');
    if (!byId.has(e.sourceId) || !byId.has(e.targetId)) throw new RangeError('Unknown graph endpoint');
    if (e.replacesIngredientIds !== undefined && (!Array.isArray(e.replacesIngredientIds) || e.replacesIngredientIds.length>500 || e.replacesIngredientIds.some(id=>!uuid(id)) || new Set(e.replacesIngredientIds.map(id=>id.toLowerCase())).size!==e.replacesIngredientIds.length)) throw new RangeError('Invalid ingredient mapping');
    quantity(e.quantity,true); edgeIds.add(e.id); incoming.set(e.targetId,incoming.get(e.targetId)!+1); outgoing.get(e.sourceId)!.push(e);
  }
  const queue=nodes.filter(n=>incoming.get(n.id)===0).map(n=>n.id), order:string[]=[];
  for (let i=0;i<queue.length;i++) { const id=queue[i]; order.push(id); for (const e of outgoing.get(id)!) { const remaining=incoming.get(e.targetId)!-1; incoming.set(e.targetId,remaining); if (!remaining) queue.push(e.targetId); } }
  if (order.length!==nodes.length) throw new RangeError('Preparation graph has a cycle');
  const conflicts:PreparationConflict[]=[], affected=new Set<string>(), released=new Set<string>();
  const add=(conflict:PreparationConflict)=>{ conflicts.push(conflict); affected.add(conflict.nodeId); if (conflict.targetId) affected.add(conflict.targetId); };
  for (const id of order) {
    const n=byId.get(id)!, links=outgoing.get(id)!;
    if (n.status==='cancelled') n.reservationIds.forEach(r=>released.add(r));
    const active=links.filter(e=>byId.get(e.targetId)!.status!=='cancelled');
    const required=active.reduce((sum,e)=>sum+quantity(e.quantity),0n);
    const yieldAmount=quantity(n.actualPortions ?? n.targetPortions);
    if (n.status!=='cancelled' && required>yieldAmount) add({code:'shortage',nodeId:id,shortage:format(required-yieldAmount)});
    if (n.storage && date(n.storage.storedAt)<times.get(id)!) add({code:'storage_timing',nodeId:id});
    const upstream=affected.has(id);
    for (const e of active) {
      const target=byId.get(e.targetId)!;
      if (n.status==='cancelled') add({code:'cancelled_dependency',nodeId:id,targetId:target.id});
      if (times.get(id)!>times.get(target.id)!) add({code:'source_not_ready',nodeId:id,targetId:target.id});
      if (n.storage && date(n.storage.storedAt)>times.get(target.id)!) add({code:'storage_timing',nodeId:id,targetId:target.id});
      if (n.storage?.method==='freezer') {
        if (n.defrostAt===null) add({code:'defrost_required',nodeId:id,targetId:target.id});
        else if (date(n.defrostAt)<date(n.storage.storedAt) || date(n.defrostAt)>times.get(target.id)!) add({code:'defrost_timing',nodeId:id,targetId:target.id});
      }
      if (upstream) add({code:'upstream_conflict',nodeId:id,targetId:target.id});
    }
  }
  return {conflicts,releaseReservationIds:[...released]};
}
