import { Body, Controller, Get, Param, Post, Put, Req } from '@nestjs/common';
import { ApiBody, ApiCookieAuth, ApiHeader, ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import type { Request } from '../auth.js';
import { householdUser } from '../household/service.js';
import { addReheating, pending, readFeedback, saveFeedback } from './service.js';
const rating={type:'integer' as const,minimum:1,maximum:5,nullable:true};
const id={type:'string' as const,format:'uuid'};
const observation={type:'object' as const,additionalProperties:false,required:['memberId','state'],properties:{memberId:id,state:{type:'string' as const,enum:['observed','not_applicable','unanswered']},acceptance:{type:'string' as const,enum:['accepted','partial','rejected'],nullable:true},amount:{type:'string' as const,pattern:'^(?:0|[1-9]\\d{0,13})(?:\\.\\d{1,6})?$',nullable:true}}};
const details={type:'object' as const,additionalProperties:false,properties:{taste:rating,cleanup:rating,ease:rating,fun:rating,occasion:{type:'string' as const,enum:['weekday','weekend'],nullable:true},fridge:rating,freezer:rating,reheat:rating,actualMinutes:{type:'integer' as const,minimum:0,maximum:10080,nullable:true},modifications:{type:'string' as const,maxLength:4000},comments:{type:'string' as const,maxLength:4000},memberObservations:{type:'array' as const,items:observation}}};
const quick={type:'object' as const,additionalProperties:false,required:['enjoyment','cookAgain'],properties:{enjoyment:{type:'integer' as const,minimum:1,maximum:5},cookAgain:{type:'string' as const,enum:['yes','modified','no']}}};
const mutation=()=>ApiHeader({name:'X-CSRF-Token',required:true});
@ApiTags('feedback') @ApiCookieAuth() @Controller('feedback')
export class FeedbackController {
 @Get('pending') @ApiOperation({summary:'List executions with feedback pending for the household or current adult'}) @ApiOkResponse({schema:{type:'array',items:{type:'object',properties:{executionId:id,recipeId:id,recipeVersion:{type:'integer'},occurredAt:{type:'string',format:'date-time'},householdPending:{type:'boolean'},myPending:{type:'boolean'}}}}}) async pending(@Req() req:Request){const user=await householdUser(req,'manage');return pending(user.id);}
 @Get('executions/:id') async get(@Req() req:Request,@Param('id') id:string){await householdUser(req,'manage');return readFeedback(id);}
 @Put('executions/:id') @mutation() @ApiOperation({summary:'Save the current adult’s independent quick and detailed feedback'}) @ApiBody({schema:{type:'object',additionalProperties:false,required:['revision','quick'],properties:{revision:{type:'integer',minimum:0},quick,details}}}) save(@Req() req:Request,@Param('id') id:string,@Body() input:unknown){return saveFeedback(req,id,input);}
 @Post('executions/:id/reheating') @mutation() @ApiOperation({summary:'Record later storage or reheating feedback linked to the execution'}) @ApiBody({schema:{type:'object',additionalProperties:false,required:['storageMethod','observedAt'],properties:{storageMethod:{type:'string',enum:['fridge','freezer','other']},quality:rating,comments:{type:'string',maxLength:4000},observedAt:{type:'string',format:'date-time'}}}}) reheating(@Req() req:Request,@Param('id') id:string,@Body() input:unknown){return addReheating(req,id,input);}
}
