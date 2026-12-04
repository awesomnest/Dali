import { BadRequestException } from '@nestjs/common';
import { pool } from '../auth.js';
import { uuid } from '../household/input.js';
import { summarizeHistory, type ExecutionHistory, type Rating } from './history-domain.js';

type Query = { recipeId?: unknown; from?: unknown; to?: unknown };
function historicalDay(v: unknown): string | null {
  if(typeof v!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(v)||!Number.isFinite(Date.parse(v))||new Date(v).toISOString().slice(0,10)!==v) return null;
  return v;
}
function day(v: unknown): string | null {
  if (v === undefined) return null;
  if (typeof v !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(v) || !Number.isFinite(Date.parse(v)) || new Date(v).toISOString().slice(0, 10) !== v) throw new BadRequestException('Invalid history date');
  return v;
}
/** The pinned plan revision supplies historical meal scope; absent legacy data stays unknown. */
const validOffset=(v:unknown): v is number => typeof v==='number' && Number.isInteger(v) && v>=-840 && v<=840;
export async function history(query: Query) {
  if (Object.keys(query).some(k => !['recipeId','from','to'].includes(k))) throw new BadRequestException('Invalid history filter');
  const recipeId = query.recipeId === undefined ? null : uuid(query.recipeId);
  const from = day(query.from), to = day(query.to);
  if (from && to && from > to) throw new BadRequestException('Invalid history date range');
  const result = await pool.query(`SELECT e.id AS "executionId",e.recipe_id AS "recipeId",e.recipe_version AS "recipeVersion",e.occurred_at AS "occurredAt",e.data,r.favourite,(r.state='rejected') AS rejected,(c.id IS NOT NULL) AS corrected,
    (SELECT meal->>'mealTypeId' FROM jsonb_array_elements(COALESCE(pr.data->'meals','[]'::jsonb)) meal WHERE meal->>'id'=e.data->>'mealId' LIMIT 1) AS "mealTypeId"
    FROM recipe_executions e JOIN recipes r ON r.id=e.recipe_id
    LEFT JOIN recipe_execution_corrections c ON c.execution_id=e.id
    LEFT JOIN meal_plan_revisions pr ON pr.plan_id::text=e.data->>'planId' AND pr.revision::text=e.data->>'planRevision'
    WHERE ($1::uuid IS NULL OR e.recipe_id=$1)
    ORDER BY e.occurred_at DESC,e.id`, [recipeId]);
  const responses = await pool.query(`SELECT f.execution_id AS "executionId",f.actor_id AS "actorId",f.quick,f.details FROM feedback_responses f JOIN recipe_executions e ON e.id=f.execution_id ORDER BY f.created_at,f.actor_id`);
  const byExecution = new Map<string, Rating[]>();
  for (const row of responses.rows) {
    const list = byExecution.get(row.executionId) ?? [];
    list.push({actorId:row.actorId,enjoyment:row.quick.enjoyment,cookAgain:row.quick.cookAgain,details:row.details}); byExecution.set(row.executionId,list);
  }
  // Legacy executions without validated local provenance remain visible in unfiltered history,
  // but cannot be assigned to a date range without inventing their local date.
  const filtered = result.rows.filter(row => {
    if (!from && !to) return true;
    const localDate=validOffset(row.data.utcOffsetMinutes)?historicalDay(row.data.localDate):null;
    return localDate!==null && (!from || localDate>=from) && (!to || localDate<=to);
  });
  const items: ExecutionHistory[] = filtered.map(row => ({ executionId:row.executionId,recipeId:row.recipeId,recipeVersion:row.recipeVersion,occurredAt:new Date(row.occurredAt).toISOString(),localDate:validOffset(row.data.utcOffsetMinutes)?historicalDay(row.data.localDate):null,utcOffsetMinutes:historicalDay(row.data.localDate)&&validOffset(row.data.utcOffsetMinutes)?row.data.utcOffsetMinutes:null,mealTypeId:row.mealTypeId ?? null,planId:row.data.planId ?? null,mealId:row.data.mealId ?? null,participation:row.data.participation ?? [],portions:{reference:row.data.referencePortions,planned:row.data.plannedPortions,actual:row.data.actualPortions,stored:row.data.storedPortions},favourite:row.favourite,rejected:row.rejected,corrected:row.corrected,ratings:byExecution.get(row.executionId) ?? [] }));
  const signals = await pool.query(`SELECT id AS "recipeId",favourite,(state='rejected') AS rejected FROM recipes WHERE (favourite OR state='rejected') AND ($1::uuid IS NULL OR id=$1)`,[recipeId]);
  return { items, recipes: summarizeHistory(items,signals.rows) };
}
