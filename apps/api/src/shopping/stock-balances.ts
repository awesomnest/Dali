import type pg from 'pg';
import { pool } from '../auth.js';
/** A verified count resets earlier uncertainty; later uncertain events remain visible. */
export async function stockBalances(db:pg.Pool|pg.PoolClient=pool){return (await db.query(`WITH checkpoints AS (
 SELECT ingredient_id,variant_id,location,unit,MAX(created_at) AS at FROM inventory_events WHERE source='stock-check' AND confidence='exact' GROUP BY ingredient_id,variant_id,location,unit
) SELECT e.ingredient_id AS "ingredientId",e.variant_id AS "variantId",e.location,e.unit,SUM(e.delta)::text AS quantity,SUM(e.delta-e.reserved_delta)::text AS available,
 CASE WHEN bool_or(e.confidence='unknown') FILTER (WHERE e.created_at>=COALESCE(c.at,'-infinity'::timestamptz)) THEN 'unknown'
 WHEN bool_or(e.confidence='estimated') FILTER (WHERE e.created_at>=COALESCE(c.at,'-infinity'::timestamptz)) THEN 'estimated' ELSE 'exact' END AS confidence
 FROM inventory_events e LEFT JOIN checkpoints c ON c.ingredient_id=e.ingredient_id AND c.variant_id IS NOT DISTINCT FROM e.variant_id AND c.location=e.location AND c.unit=e.unit GROUP BY e.ingredient_id,e.variant_id,e.location,e.unit,c.at ORDER BY e.ingredient_id,e.location,e.unit`)).rows;}
