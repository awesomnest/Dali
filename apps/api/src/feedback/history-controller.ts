import { Controller, Get, Query, Req } from '@nestjs/common';
import { ApiCookieAuth, ApiOkResponse, ApiOperation, ApiQuery, ApiTags } from '@nestjs/swagger';
import type { Request } from '../auth.js';
import { householdUser } from '../household/service.js';
import { history } from './history.js';

const uuidField={type:'string' as const,format:'uuid'};
const score={type:'object' as const,required:['sum','count','average'],properties:{sum:{type:'integer' as const},count:{type:'integer' as const},average:{type:'number' as const,nullable:true}}};
const entry={type:'object' as const,required:['executionId','recipeId','recipeVersion','occurredAt','localDate','utcOffsetMinutes','mealTypeId','planId','mealId','participation','portions','favourite','rejected','corrected','ratings'],properties:{
 executionId:uuidField,recipeId:uuidField,recipeVersion:{type:'integer' as const},occurredAt:{type:'string' as const,format:'date-time'},localDate:{type:'string' as const,format:'date',nullable:true},utcOffsetMinutes:{type:'integer' as const,nullable:true},mealTypeId:{...uuidField,nullable:true},planId:{...uuidField,nullable:true},mealId:{...uuidField,nullable:true},participation:{type:'array' as const,items:{type:'object' as const}},portions:{type:'object' as const,required:['reference','planned','actual','stored'],properties:{reference:{type:'string' as const},planned:{type:'string' as const},actual:{type:'string' as const},stored:{type:'string' as const}}},favourite:{type:'boolean' as const},rejected:{type:'boolean' as const},corrected:{type:'boolean' as const},ratings:{type:'array' as const,items:{type:'object' as const,required:['actorId','enjoyment','cookAgain','details'],properties:{actorId:uuidField,enjoyment:{type:'integer' as const,minimum:1,maximum:5},cookAgain:{type:'string' as const,enum:['yes','modified','no']},details:{type:'object' as const}}}}
}};
const summary={type:'object' as const,required:['recipeId','executionCount','lastExecutedAt','enjoyment','taste','cleanup','negativeCount','favourite','rejected','unknownWeekCount','weeklyFrequency'],properties:{recipeId:uuidField,executionCount:{type:'integer' as const},lastExecutedAt:{type:'string' as const,format:'date-time',nullable:true},enjoyment:score,taste:score,cleanup:score,negativeCount:{type:'integer' as const},favourite:{type:'boolean' as const},rejected:{type:'boolean' as const},unknownWeekCount:{type:'integer' as const},weeklyFrequency:{type:'array' as const,items:{type:'object' as const,required:['weekStart','count'],properties:{weekStart:{type:'string' as const,format:'date'},count:{type:'integer' as const}}}}}};
@ApiTags('feedback') @ApiCookieAuth() @Controller('feedback')
export class FeedbackHistoryController {
  @Get('history') @ApiQuery({name:'recipeId',required:false,format:'uuid'}) @ApiQuery({name:'from',required:false,format:'date'}) @ApiQuery({name:'to',required:false,format:'date'})
  @ApiOperation({summary:'Cooking history and independent taste and cleanup scoring data',description:'Date filters use the recorded local date. Legacy executions without local date and offset are included only in unfiltered history.'}) @ApiOkResponse({schema:{type:'object',required:['items','recipes'],properties:{items:{type:'array',items:entry},recipes:{type:'array',items:summary}}}})
  async history(@Req() req:Request,@Query() query:Record<string,unknown>) { await householdUser(req,'manage'); return history(query); }
}
