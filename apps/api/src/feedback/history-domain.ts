export type Rating = { actorId: string; enjoyment: number; cookAgain: 'yes' | 'modified' | 'no'; details: Record<string, unknown> };
export type ExecutionHistory = {
  executionId: string; recipeId: string; recipeVersion: number; occurredAt: string; localDate: string | null; utcOffsetMinutes: number | null;
  mealTypeId: string | null; planId: string | null; mealId: string | null;
  participation: unknown[]; portions: { reference: string; planned: string; actual: string; stored: string };
  favourite: boolean; rejected: boolean; corrected: boolean; ratings: Rating[];
};
export type Score = { sum: number; count: number; average: number | null };
function weekStart(value: string): string { const d=new Date(value); const weekday=d.getUTCDay(); d.setUTCDate(d.getUTCDate()-((weekday+6)%7)); return d.toISOString().slice(0,10); }
const emptyScore = (): Score => ({ sum: 0, count: 0, average: null });
function add(score: Score, value: unknown): void {
  if (typeof value !== 'number' || !Number.isInteger(value) || value < 1 || value > 5) return;
  score.sum += value; score.count++; score.average = Math.round(score.sum * 100 / score.count) / 100;
}
/** Scoring only receives explicit feedback on confirmed, uncorrected executions. */
export function summarizeHistory(items: ExecutionHistory[], signals: {recipeId:string;favourite:boolean;rejected:boolean}[] = []) {
  const recipes = new Map<string, { recipeId: string; executionCount: number; lastExecutedAt: string | null; enjoyment: Score; taste: Score; cleanup: Score; negativeCount: number; favourite: boolean; rejected: boolean; unknownWeekCount: number; weeklyFrequency: {weekStart:string;count:number}[] }>();
  for (const item of items) {
    if (item.corrected) continue;
    let summary = recipes.get(item.recipeId);
    if (!summary) {
      summary = { recipeId: item.recipeId, executionCount: 0, lastExecutedAt: item.occurredAt, enjoyment: emptyScore(), taste: emptyScore(), cleanup: emptyScore(), negativeCount: 0, favourite: item.favourite, rejected: item.rejected, unknownWeekCount: 0, weeklyFrequency: [] };
      recipes.set(item.recipeId, summary);
    }
    summary.executionCount++;
    if(item.localDate){const week=weekStart(item.localDate); const bucket=summary.weeklyFrequency.find(x=>x.weekStart===week); if(bucket) bucket.count++; else summary.weeklyFrequency.push({weekStart:week,count:1});} else summary.unknownWeekCount++;
    if (!summary.lastExecutedAt || item.occurredAt > summary.lastExecutedAt) summary.lastExecutedAt = item.occurredAt;
    for (const rating of item.ratings) {
      add(summary.enjoyment, rating.enjoyment);
      add(summary.taste, rating.details.taste);
      add(summary.cleanup, rating.details.cleanup);
      if (rating.cookAgain === 'no') summary.negativeCount++;
    }
  }
  for (const signal of signals) if (!recipes.has(signal.recipeId)) recipes.set(signal.recipeId,{recipeId:signal.recipeId,executionCount:0,lastExecutedAt:null,enjoyment:emptyScore(),taste:emptyScore(),cleanup:emptyScore(),negativeCount:0,favourite:signal.favourite,rejected:signal.rejected,unknownWeekCount:0,weeklyFrequency:[]});
  return [...recipes.values()].map(item=>({...item,weeklyFrequency:item.weeklyFrequency.sort((a,b)=>a.weekStart.localeCompare(b.weekStart))}));
}
