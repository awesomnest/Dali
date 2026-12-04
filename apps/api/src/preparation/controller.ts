import { Body, Controller, Get, Param, Post, Put, Req } from '@nestjs/common';
import { ApiBody, ApiCookieAuth, ApiHeader, ApiOperation, ApiTags } from '@nestjs/swagger';
import type { Request } from '../auth.js';
import { householdUser } from '../household/service.js';
import { createGraph, editGraph, cancelGraph, getGraph, listGraphs } from './graph.js';
import { execute, correct, listExecutions } from './execution.js';
const mutation=()=>ApiHeader({name:'X-CSRF-Token',required:true});
const id={type:'string' as const,format:'uuid'}, decimal={type:'string' as const,pattern:'^(?:0|[1-9]\\d{0,13})(?:\\.\\d{1,6})?$'};
const graph={type:'object' as const,required:['sourcePlanId','sourcePlanRevision','nodes','edges'],properties:{sourcePlanId:{...id,nullable:true},sourcePlanRevision:{type:'integer' as const,nullable:true},nodes:{type:'array' as const,items:{type:'object' as const,required:['id','recipeId','recipeVersion','targetPortions','actualPortions','plannedAt','status','storage','defrostAt','reservationIds'],properties:{id,recipeId:{...id,nullable:true},recipeVersion:{type:'integer' as const,nullable:true},targetPortions:decimal,actualPortions:{...decimal,nullable:true},plannedAt:{type:'string' as const,format:'date-time'},status:{type:'string' as const,enum:['planned','completed','cancelled']},storage:{type:'object' as const,nullable:true},defrostAt:{type:'string' as const,format:'date-time',nullable:true},reservationIds:{type:'array' as const,items:id}}}},edges:{type:'array' as const,items:{type:'object' as const,required:['id','sourceId','targetId','quantity'],properties:{id,sourceId:id,targetId:id,quantity:decimal}}}}};
@ApiTags('preparations') @ApiCookieAuth() @Controller('preparations')
export class PreparationController {
 @Get() async list(@Req() req:Request){await householdUser(req,'manage');return listGraphs();}
 @Get(':id') async get(@Req() req:Request,@Param('id') id:string){await householdUser(req,'manage');return getGraph(id);}
 @Post() @mutation() @ApiBody({schema:graph}) create(@Req() req:Request,@Body() input:unknown){return createGraph(req,input);}
 @Put(':id') @mutation() @ApiBody({schema:{...graph,required:['revision',...graph.required],properties:{...graph.properties,revision:{type:'integer',minimum:1}}}}) edit(@Req() req:Request,@Param('id') id:string,@Body() input:unknown){return editGraph(req,id,input);}
 @Post(':id/cancel') @mutation() @ApiBody({schema:{type:'object',required:['idempotencyKey','revision'],properties:{idempotencyKey:{type:'string'},revision:{type:'integer',minimum:1}}}}) cancel(@Req() req:Request,@Param('id') id:string,@Body() input:unknown){return cancelGraph(req,id,input);}
}
@ApiTags('executions') @ApiCookieAuth() @Controller('executions')
export class ExecutionController {
 @Get() async list(@Req() req:Request){await householdUser(req,'manage');return listExecutions();}
 @Post() @mutation() @ApiOperation({summary:'Atomically confirm actual recipe execution and inventory changes'}) @ApiBody({schema:{type:'object',required:['idempotencyKey','recipeId','recipeVersion','referencePortions','plannedPortions','actualPortions','storedPortions','eligibleMemberIds','servedMemberIds','occurredAt','ingredients','components'],properties:{idempotencyKey:{type:'string'},recipeId:id,recipeVersion:{type:'integer'},referencePortions:decimal,plannedPortions:decimal,actualPortions:decimal,storedPortions:decimal,eligibleMemberIds:{type:'array',items:id},servedMemberIds:{type:'array',items:id},participation:{type:'array',items:{type:'object'}},occurredAt:{type:'string',format:'date-time'},ingredients:{type:'array',items:{type:'object'}},components:{type:'array',items:{type:'object'}},leftovers:{type:'object',nullable:true},planId:{...id,nullable:true},mealId:{...id,nullable:true},graphId:{...id,nullable:true},graphRevision:{type:'integer',nullable:true},nodeId:{...id,nullable:true},reservationIds:{type:'array',items:id}}}}) create(@Req() req:Request,@Body() input:unknown){return execute(req,input);}
 @Post(':id/corrections') @mutation() @ApiBody({schema:{type:'object',required:['idempotencyKey','reason'],properties:{idempotencyKey:{type:'string'},reason:{type:'string'}}}}) correct(@Req() req:Request,@Param('id') id:string,@Body() input:unknown){return correct(req,id,input);}
}
