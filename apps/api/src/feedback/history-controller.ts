import { Controller, Get, Query, Req } from '@nestjs/common';
import { ApiCookieAuth, ApiOkResponse, ApiOperation, ApiQuery, ApiTags } from '@nestjs/swagger';
import type { Request } from '../auth.js';
import { householdUser } from '../household/service.js';
import { history } from './history.js';

@ApiTags('feedback') @ApiCookieAuth() @Controller('feedback')
export class FeedbackHistoryController {
  @Get('history') @ApiQuery({name:'recipeId',required:false,format:'uuid'}) @ApiQuery({name:'from',required:false,format:'date'}) @ApiQuery({name:'to',required:false,format:'date'})
  @ApiOperation({summary:'Confirmed cooking history and separate taste and cleanup scoring data'}) @ApiOkResponse({schema:{type:'object',required:['items','recipes'],properties:{items:{type:'array',items:{type:'object'}},recipes:{type:'array',items:{type:'object'}}}}})
  async history(@Req() req:Request,@Query() query:Record<string,unknown>) { await householdUser(req,'manage'); return history(query); }
}
