import { BadRequestException, Body, Controller, Get, Post, Query, Req } from '@nestjs/common';
import { ApiBody, ApiCookieAuth, ApiHeader, ApiOkResponse, ApiOperation, ApiQuery, ApiTags } from '@nestjs/swagger';
import type { Request } from '../auth.js';
import { householdUser } from '../household/service.js';
import { discover } from './discovery.js';
import { listExceptions, respond } from './exceptions.js';

@ApiTags('recipes') @ApiCookieAuth() @Controller('recipes')
export class DiscoveryController {
 @Get('discover') @ApiQuery({name:'minRating',required:false,type:Number,minimum:1,maximum:5,description:'Minimum mean enjoyment among explicit adult ratings; unknown ratings are excluded.'}) @ApiQuery({name:'cuisine',required:false,type:String,description:'Exact cuisine name; recipes with unknown cuisine do not match.'}) @ApiQuery({name:'mealTypeId',required:false,type:String,format:'uuid',description:'Household meal type; recipes without metadata do not match.'}) @ApiOperation({summary:'Discover local recipes and explain missing ingredients'}) @ApiOkResponse({schema:{type:'object',required:['items'],properties:{items:{type:'array',items:{type:'object'}}}}})
 async discover(@Req() req:Request,@Query() query:Record<string,unknown>){const actor=await householdUser(req,'manage');return discover(query,actor.id);}
}
@ApiTags('shopping') @ApiCookieAuth() @Controller('shopping/exceptions')
export class ExceptionsController {
 @Get() @ApiQuery({name:'includeDeferred',required:false,type:Boolean,description:'Include skipped and postponed checks.'}) @ApiOkResponse({schema:{type:'object',required:['items'],properties:{items:{type:'array',items:{type:'object'}}}}}) async list(@Req() req:Request,@Query('includeDeferred') deferred?:string){await householdUser(req,'manage');if(deferred!==undefined&&deferred!=='true'&&deferred!=='false')throw new BadRequestException('Invalid includeDeferred');return listExceptions(deferred==='true');}
 @Post('respond') @ApiHeader({name:'X-CSRF-Token',required:true}) @ApiBody({schema:{type:'object',additionalProperties:false,required:['idempotencyKey','ingredientId','location','unit','revision','status'],properties:{idempotencyKey:{type:'string'},ingredientId:{type:'string',format:'uuid'},variantId:{type:'string',format:'uuid',nullable:true},location:{type:'string'},unit:{type:'string',enum:['g','kg','ml','l','piece']},revision:{type:'integer',minimum:0},status:{type:'string',enum:['sufficient','low','empty','exact','skip','postpone']},quantity:{type:'string',pattern:'^(?:0|[1-9][0-9]{0,14})(?:\\.[0-9]{1,6})?$'}}}}) reply(@Req() req:Request,@Body() input:unknown){return respond(req,input);}
}
