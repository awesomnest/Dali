import { applyDecorators, Body, Controller, Get, Param, Patch, Put, Req } from '@nestjs/common';
import {
  ApiBadRequestResponse, ApiBody, ApiConflictResponse, ApiCookieAuth, ApiForbiddenResponse,
  ApiHeader, ApiOkResponse, ApiOperation, ApiParam, ApiTags, ApiUnauthorizedResponse,
} from '@nestjs/swagger';
import type { Request } from '../auth.js';
import { householdUser, householdWrite } from '../household/service.js';
import { kitchenSchema, purchasingSchema } from './domain.js';
import { effects, onboardingInput, onboardingPath, paths, priorities, scopes, settingScope, settingsInput, statuses, stepFields, stepsByPath } from './input.js';
import { editSettings, readOnboarding, readSettings, recordStep } from './service.js';

type Schema = Extract<NonNullable<Parameters<typeof ApiOkResponse>[0]>, { schema: unknown }>['schema'];
function record(properties: Record<string, Schema>, required = Object.keys(properties)): Schema {
  return { type: 'object', additionalProperties: false, properties, ...(required.length ? { required } : {}) };
}

const item = { type: 'string', minLength: 1, maxLength: 200 };
const notes = { type: 'string', maxLength: 4000 };
const strings = { type: 'array', maxItems: 100, items: item };
const revision = { type: 'integer', minimum: 0, maximum: 2147483647 };
const ruleProperties = {
  target: item,
  effect: { type: 'string', enum: [...effects] },
  priority: { type: 'string', enum: [...priorities] },
};
const personalProperties = {
  cuisines: strings, rules: { type: 'array', maxItems: 100, items: record(ruleProperties) }, objectives: strings,
};
const householdProperties = {
  ...personalProperties, routines: notes, recurringDishes: strings, recurringPurchases: strings, garden: notes,
  purchasing: purchasingSchema, kitchen: kitchenSchema,
};
const settings = record({
  household: record(householdProperties),
  personal: record(personalProperties),
  effective: record({
    cuisines: { type: 'array', maxItems: 200, items: item, description: 'Personal entries first, then household entries. Duplicate labels retain the first spelling.' },
    objectives: { type: 'array', maxItems: 200, items: item, description: 'Personal entries first, then household entries. Duplicate labels retain the first spelling.' },
    rules: { type: 'array', items: record({ ...ruleProperties, scope: { type: 'string', enum: [...scopes] } }) },
    conflicts: { type: 'array', items: { type: 'string' } },
  }),
  revisions: record({ household: revision, personal: revision }),
});
const statusSchema = { type: 'string', enum: [...statuses] };
function progress(path: typeof paths[number]) {
  const steps = Object.fromEntries(stepsByPath[path].map(step => [step, statusSchema]));
  return record({ revision, steps: record(steps, []), complete: { type: 'boolean' } });
}
const onboarding = record({ quick: progress('quick'), comprehensive: progress('comprehensive') });
const stepSchema = {
  oneOf: Object.entries(stepFields).flatMap(([step, fields]) => {
    const common = { step: { type: 'string', enum: [step] }, revision };
    const saved = { ...common, status: { type: 'string', enum: ['saved'] } };
    const values = Object.fromEntries(fields.map(field => [field, householdProperties[field]]));
    return [
      record({ ...common, status: { type: 'string', enum: ['skipped', 'saved'] } }),
      record({ ...saved, settingsRevision: revision, values: { ...record(values, []), minProperties: 1 } }),
    ];
  }),
};

function mutation(schema: Schema) {
  return applyDecorators(
    ApiHeader({ name: 'X-CSRF-Token', required: true }),
    ApiBody({ schema }),
    ApiBadRequestResponse({ description: 'Invalid input' }),
    ApiConflictResponse({ description: 'Stale revision. Reload settings or onboarding before retrying.' }),
  );
}

@ApiTags('settings')
@ApiCookieAuth()
@ApiUnauthorizedResponse({ description: 'Authentication required' })
@ApiForbiddenResponse({ description: 'Requires ADMIN or ADULT and a valid CSRF token for writes' })
@Controller('household')
export class SettingsController {
  @Get('settings')
  @ApiOperation({ summary: 'Read household and caller settings with effective dietary rules and mandatory conflicts' })
  @ApiOkResponse({ schema: settings })
  async getSettings(@Req() req: Request) {
    const actor = await householdUser(req, 'manage');
    return readSettings(actor.id);
  }

  @Patch('settings/:scope')
  @ApiOperation({ summary: 'Replace supplied household or personal fields using the current scope revision' })
  @ApiParam({ name: 'scope', enum: [...scopes], description: 'Personal scope accepts only cuisines, rules, and objectives for the caller.' })
  @mutation(record({ revision, values: { ...record(householdProperties, []), minProperties: 1 } }))
  @ApiOkResponse({ schema: settings })
  patchSettings(@Req() req: Request, @Param('scope') param: string, @Body() input: unknown) {
    return householdWrite(req, 'manage', 'household.settings.updated', async (db, actor) => {
      const scope = settingScope(param);
      const { revision, values } = settingsInput(input, scope);
      return editSettings(db, actor.id, scope, revision, values);
    });
  }

  @Get('onboarding')
  @ApiOperation({ summary: 'Read shared onboarding progress for quick and comprehensive setup' })
  @ApiOkResponse({ schema: onboarding })
  async getOnboarding(@Req() req: Request) {
    await householdUser(req, 'manage');
    return readOnboarding();
  }

  @Put('onboarding/:path')
  @ApiOperation({ summary: 'Save or skip a setup step. Quick setup accepts basics, purchasing and kitchen.' })
  @ApiParam({ name: 'path', enum: [...paths] })
  @mutation(stepSchema)
  @ApiOkResponse({ schema: onboarding })
  putOnboarding(@Req() req: Request, @Param('path') param: string, @Body() input: unknown) {
    return householdWrite(req, 'manage', 'household.onboarding.updated', db => {
      const path = onboardingPath(param);
      return recordStep(db, path, onboardingInput(input, path));
    });
  }
}
