import { applyDecorators, Body, Controller, Get, Param, Patch, Post, Put, Query, Req } from '@nestjs/common';
import {
  ApiBadRequestResponse, ApiBody, ApiConflictResponse, ApiCookieAuth, ApiCreatedResponse, ApiForbiddenResponse,
  ApiHeader, ApiNotFoundResponse, ApiOkResponse, ApiOperation, ApiParam, ApiQuery, ApiTags, ApiUnauthorizedResponse,
} from '@nestjs/swagger';
import { object, type Request } from '../auth.js';
import { accountFields, attendanceFields, attendanceSlot, datePattern, locales, mealPattern, memberFields, portionPattern, roles, text, uuid } from './input.js';
import {
  attendance, createAccount, createMember, householdName, householdUser, householdWrite, listAccounts, listMembers,
  renameHousehold, replaceAttendance, updateAccount, updateMember,
} from './service.js';

type SchemaObject = Extract<NonNullable<Parameters<typeof ApiOkResponse>[0]>, { schema: unknown }>['schema'];

const identifier = { type: 'string', format: 'uuid' };
const name = { type: 'string', minLength: 1, maxLength: 120 };
const portion = { type: 'string', pattern: portionPattern, example: '0.67' };
const portionResponse = { ...portion, pattern: '^[0-9]{1,4}\\.[0-9]{2}$' };
const meal = { type: 'string', pattern: mealPattern, example: 'dinner' };
const date = { type: 'string', format: 'date', pattern: datePattern };
const dietary = { type: 'array', maxItems: 32, items: { type: 'string', minLength: 1, maxLength: 200 } };
const accountProperties = {
  email: { type: 'string', format: 'email', maxLength: 254 },
  role: { type: 'string', enum: [...roles] },
  locale: { type: 'string', enum: [...locales] },
};
const accountInput = {
  ...accountProperties,
  password: { type: 'string', format: 'password', minLength: 12, maxLength: 1024, writeOnly: true },
};
const memberInput = {
  name,
  ageGroup: { type: 'string', minLength: 1, maxLength: 64 },
  portionEquivalent: portion,
  mealParticipation: { type: 'array', maxItems: 32, uniqueItems: true, items: meal },
  dietaryConstraints: dietary,
  dietaryPreferences: dietary,
  accountId: { ...identifier, nullable: true, description: 'ADMIN only. ADULT receives null and may omit the field or send null without changing the link.' },
};

function record(properties: Record<string, SchemaObject>, required = Object.keys(properties)): SchemaObject {
  return { type: 'object', additionalProperties: false, properties, ...(required.length ? { required } : {}) };
}

const household = record({ name });
const member = record({ id: identifier, ...memberInput, portionEquivalent: portionResponse });
const account = record({ id: identifier, ...accountProperties });
const attendanceInput = {
  memberIds: { type: 'array', items: identifier, uniqueItems: true, maxItems: 1000 },
  guests: { type: 'array', items: record({ name, portionEquivalent: portion }), maxItems: 100 },
};
const attendanceResponse = record({
  date, meal,
  memberIds: { type: 'array', items: identifier, uniqueItems: true },
  guests: { ...attendanceInput.guests, items: record({ name, portionEquivalent: portionResponse }) },
  peopleServed: { type: 'integer', minimum: 0 },
  portionEquivalent: { type: 'string', pattern: '^[0-9]+\\.[0-9]{2}$', example: '4.00' },
});

function mutation(schema: SchemaObject): MethodDecorator {
  return applyDecorators(
    ApiHeader({ name: 'X-CSRF-Token', required: true }),
    ApiBody({ schema }),
    ApiBadRequestResponse({ description: 'Invalid input or unknown referenced identity' }),
  );
}

function slotQuery(): MethodDecorator {
  return applyDecorators(ApiQuery({ name: 'date', schema: date }), ApiQuery({ name: 'meal', schema: meal }));
}

@ApiTags('household')
@ApiCookieAuth()
@ApiUnauthorizedResponse({ description: 'Authentication required' })
@ApiForbiddenResponse({ description: 'Insufficient role or invalid CSRF token' })
@Controller('household')
export class HouseholdController {
  @Get()
  @ApiOperation({ summary: 'Read household settings (ADMIN or ADULT)' })
  @ApiOkResponse({ schema: household })
  async getHousehold(@Req() req: Request) {
    await householdUser(req, 'manage');
    return householdName();
  }

  @Patch()
  @ApiOperation({ summary: 'Rename household (ADMIN)' })
  @mutation(household)
  @ApiOkResponse({ schema: household })
  setHousehold(@Req() req: Request, @Body() input: unknown) {
    return householdWrite(req, 'admin', 'household.rename', db => renameHousehold(db, text(object(input, ['name']).name, 120)));
  }

  @Get('members')
  @ApiOperation({ summary: 'List member profiles (ADMIN or ADULT)' })
  @ApiOkResponse({ schema: { type: 'array', items: member } })
  async getMembers(@Req() req: Request) {
    return listMembers(await householdUser(req, 'manage'));
  }

  @Post('members')
  @ApiOperation({ summary: 'Create a member profile (ADMIN or ADULT)' })
  @mutation(record(memberInput, Object.keys(memberInput).filter(key => key !== 'accountId')))
  @ApiCreatedResponse({ schema: member })
  @ApiConflictResponse({ description: 'Account is already linked to another member' })
  addMember(@Req() req: Request, @Body() input: unknown) {
    return householdWrite(req, 'manage', 'household.member.create', (db, actor) => createMember(db, actor, memberFields(input, true)));
  }

  @Patch('members/:id')
  @ApiOperation({ summary: 'Edit a member profile (ADMIN or ADULT)' })
  @ApiParam({ name: 'id', schema: identifier })
  @mutation({ ...record(memberInput, []), minProperties: 1 })
  @ApiOkResponse({ schema: member })
  @ApiNotFoundResponse({ description: 'Member not found' })
  @ApiConflictResponse({ description: 'Account is already linked to another member' })
  editMember(@Req() req: Request, @Param('id') id: string, @Body() input: unknown) {
    return householdWrite(req, 'manage', 'household.member.update', (db, actor) => updateMember(db, actor, uuid(id), memberFields(input, false)));
  }

  @Get('accounts')
  @ApiOperation({ summary: 'List login accounts (ADMIN)' })
  @ApiOkResponse({ schema: { type: 'array', items: account } })
  async getAccounts(@Req() req: Request) {
    await householdUser(req, 'admin');
    return listAccounts();
  }

  @Post('accounts')
  @ApiOperation({ summary: 'Create an independent login account (ADMIN)' })
  @mutation(record(accountInput))
  @ApiCreatedResponse({ schema: account })
  @ApiConflictResponse({ description: 'Email is already in use' })
  addAccount(@Req() req: Request, @Body() input: unknown) {
    return householdWrite(req, 'admin', 'household.account.create', db => createAccount(db, accountFields(input, true)));
  }

  @Patch('accounts/:id')
  @ApiOperation({ summary: 'Edit an account or reset its password (ADMIN)' })
  @ApiParam({ name: 'id', schema: identifier })
  @mutation({ ...record(accountInput, []), minProperties: 1 })
  @ApiOkResponse({ schema: account })
  @ApiNotFoundResponse({ description: 'Account not found' })
  @ApiConflictResponse({ description: 'Email is in use or the change would remove the last administrator' })
  editAccount(@Req() req: Request, @Param('id') id: string, @Body() input: unknown) {
    return householdWrite(req, 'admin', 'household.account.update', db => updateAccount(db, uuid(id), accountFields(input, false)));
  }

  @Get('attendance')
  @ApiOperation({ summary: 'Read a meal attendance override or member defaults (ADMIN or ADULT)' })
  @slotQuery()
  @ApiOkResponse({ schema: attendanceResponse })
  @ApiBadRequestResponse({ description: 'Invalid date or meal key' })
  async getAttendance(@Req() req: Request, @Query('date') day: unknown, @Query('meal') key: unknown) {
    await householdUser(req, 'manage');
    return attendance(attendanceSlot(day, key));
  }

  @Put('attendance')
  @ApiOperation({ summary: 'Replace a meal attendance override and its guests (ADMIN or ADULT)' })
  @slotQuery()
  @mutation(record(attendanceInput))
  @ApiOkResponse({ schema: attendanceResponse })
  setAttendance(@Req() req: Request, @Query('date') day: unknown, @Query('meal') key: unknown, @Body() input: unknown) {
    return householdWrite(req, 'manage', 'household.attendance.replace', db => {
      const slot = attendanceSlot(day, key);
      const { memberIds, guests } = attendanceFields(input);
      return replaceAttendance(db, slot, memberIds, guests);
    });
  }
}
