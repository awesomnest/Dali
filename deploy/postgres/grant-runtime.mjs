import pg from 'pg';
const client = new pg.Client({ connectionString: process.env.DATABASE_URL });
try {
  await client.connect();
  await client.query('BEGIN');
  await client.query('GRANT SELECT ON TABLE users TO dali_runtime');
  await client.query('GRANT EXECUTE ON FUNCTION public.dali_claim_admin(uuid, text, text, text) TO dali_runtime');
  await client.query('GRANT UPDATE (locale) ON TABLE users TO dali_runtime');
  await client.query('GRANT EXECUTE ON FUNCTION public.dali_create_account(uuid, text, text, text, text) TO dali_runtime');
  await client.query('GRANT EXECUTE ON FUNCTION public.dali_update_account(uuid, text, text, text, text) TO dali_runtime');
  await client.query('GRANT SELECT, UPDATE (name) ON TABLE household TO dali_runtime');
  await client.query('GRANT SELECT, INSERT ON TABLE household_members TO dali_runtime');
  await client.query('GRANT UPDATE (name, age_group, portion_equivalent, meal_participation, dietary_constraints, dietary_preferences, account_id) ON TABLE household_members TO dali_runtime');
  await client.query('GRANT SELECT, INSERT ON TABLE household_attendance TO dali_runtime');
  await client.query('GRANT SELECT, INSERT, DELETE ON TABLE household_attendance_members, household_attendance_guests TO dali_runtime');
  await client.query('GRANT SELECT, UPDATE (revision, "values") ON TABLE household_settings TO dali_runtime');
  await client.query('GRANT SELECT, INSERT (user_id, revision, "values"), UPDATE (revision, "values") ON TABLE user_settings TO dali_runtime');
  await client.query('GRANT SELECT, UPDATE (revision, steps) ON TABLE household_onboarding TO dali_runtime');
  await client.query('GRANT SELECT, INSERT, UPDATE ON TABLE catalogue_ingredients, catalogue_products, catalogue_variants, catalogue_candidates TO dali_runtime');
  await client.query('GRANT SELECT, INSERT ON TABLE inventory_commands, inventory_events, inventory_reservations, inventory_reservation_releases, prepared_batches, prepared_batch_events TO dali_runtime');
  await client.query('GRANT SELECT, INSERT, UPDATE (state, current_version, favourite, needs_improvement) ON TABLE recipes TO dali_runtime');
  await client.query('GRANT SELECT, INSERT ON TABLE recipe_versions, recipe_version_ingredients TO dali_runtime');
  await client.query('GRANT SELECT, INSERT, UPDATE ON TABLE recipe_view_preferences TO dali_runtime');
  await client.query('GRANT SELECT, INSERT, UPDATE (status, recipe_id) ON TABLE recipe_import_reviews TO dali_runtime');
  await client.query('GRANT SELECT, INSERT, UPDATE ON TABLE monet_sync_cursors, monet_purchase_reviews, monet_catalogue_products TO dali_runtime');
  await client.query('GRANT DELETE ON TABLE monet_sync_cursors TO dali_runtime');
  await client.query('GRANT SELECT, UPDATE (generation) ON TABLE monet_recovery_state TO dali_runtime');
  await client.query('GRANT SELECT, UPDATE ON TABLE monet_schedule TO dali_runtime');
  await client.query('GRANT SELECT, INSERT ON TABLE monet_purchase_links TO dali_runtime');
  await client.query('GRANT SELECT, UPDATE (revision, types) ON TABLE plan_meal_types TO dali_runtime');
  await client.query('GRANT SELECT, INSERT, UPDATE (current_revision, approved_revision, updated_at, updated_by) ON TABLE meal_plans TO dali_runtime');
  await client.query('GRANT SELECT, INSERT ON TABLE meal_plan_revisions, meal_plan_approvals, meal_plan_comments TO dali_runtime');
  await client.query('GRANT SELECT, INSERT, UPDATE (revision, source_plan_revision, nodes, edges, actor_id, updated_at) ON TABLE preparation_graphs TO dali_runtime');
  await client.query('GRANT SELECT, INSERT, UPDATE (revision, source_plan_revision, items, flexible_usage, warnings, actor_id, updated_at) ON TABLE shopping_lists TO dali_runtime');
  await client.query('GRANT SELECT, INSERT ON TABLE shopping_purchase_events TO dali_runtime');
  await client.query('GRANT SELECT, INSERT, UPDATE (status, revision, actor_id, updated_at, metadata) ON TABLE stock_check_responses TO dali_runtime');
  await client.query('GRANT SELECT, INSERT ON TABLE preparation_reservation_bindings, preparation_node_executions, preparation_batch_reservations, preparation_batch_reservation_releases, recipe_executions, recipe_execution_corrections TO dali_runtime');
  await client.query('GRANT SELECT, INSERT ON TABLE auth_sessions TO dali_runtime');
  await client.query('GRANT UPDATE (consumed_at, revoked_at) ON TABLE auth_sessions TO dali_runtime');
  await client.query('GRANT INSERT ON TABLE audit_events TO dali_runtime');
  await client.query('GRANT SELECT, INSERT, UPDATE ON TABLE privacy_consents, integration_credentials TO dali_runtime');
  await client.query('COMMIT');
} catch (error) {
  await client.query('ROLLBACK');
  throw error;
} finally {
  await client.end();
}
