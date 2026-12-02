import { Body, Controller, Get, Param, Post, Req } from '@nestjs/common';
import { ApiBody, ApiConflictResponse, ApiCookieAuth, ApiForbiddenResponse, ApiHeader, ApiOkResponse, ApiOperation, ApiTags, ApiUnauthorizedResponse } from '@nestjs/swagger';
import type { Request } from '../auth.js';
import { householdUser } from '../household/service.js';
import { addEvent, balanceOptions, balances, batchHistory, createBatch, events, listBatches, operateBatch, release, reservations, reserve, transfer } from './service.js';

const decimal={type:'string',pattern:'^-?(0|[1-9][0-9]{0,13})(\\.[0-9]{1,6})?$'};
const ident={type:'string',format:'uuid'};
const confidence={type:'string',enum:['exact','estimated','unknown']};
const unit={type:'string',enum:['g','kg','ml','l','piece']};
const text={type:'string'};
const key={idempotencyKey:text};
const item={ingredientId:ident,variantId:{...ident,nullable:true},location:text,unit,quantity:decimal};
const shape=(properties:Record<string,object>,required:string[]=Object.keys(properties))=>({type:'object' as const,properties,required,additionalProperties:false});
const balance = shape({ingredientId:ident,variantId:{...ident,nullable:true},location:text,unit,quantity:decimal,reserved:decimal,available:decimal,confidence,uncertainty:{type:'array',items:text}});
const batch = shape({id:ident,name:text,actualYield:decimal,unit,preparedAt:{type:'string',format:'date-time'},source:text,consumeBy:{type:'string',format:'date-time',nullable:true},confidence,uncertainty:text,recipeId:{...ident,nullable:true},recipeVersion:{type:'integer',minimum:1,nullable:true},locations:{type:'array',items:shape({location:text,storageMethod:text,quantity:decimal,reserved:decimal,available:decimal})},status:{type:'string',enum:['available','consumed','discarded']},safety:{type:'string',enum:['expired','unverifiable','within-window']}});
const event = shape({id:ident,commandKey:text,actorId:ident,kind:text,ingredientId:ident,variantId:{...ident,nullable:true},location:text,unit,quantity:decimal,reservedDelta:decimal,confidence,uncertainty:text,reason:text,source:text,compensatesId:{...ident,nullable:true},createdAt:{type:'string',format:'date-time'}});
const batchEvent = shape({id:ident,commandKey:text,batchId:ident,actorId:ident,kind:text,location:text,storageMethod:text,quantity:decimal,reservedDelta:decimal,reason:text,occurredAt:{type:'string',format:'date-time'},createdAt:{type:'string',format:'date-time'}});
const header=()=>ApiHeader({name:'X-CSRF-Token',required:true});
@ApiTags('inventory') @ApiCookieAuth() @ApiUnauthorizedResponse({description:'Authentication required'}) @ApiForbiddenResponse({description:'Requires ADMIN or ADULT and CSRF on writes'}) @ApiConflictResponse({description:'Insufficient available quantity or idempotency key already used with a different request'}) @Controller('inventory')
export class InventoryController {
 @Get('options') @ApiOperation({summary:'List configured household storage locations'}) async options(@Req() r:Request){await householdUser(r,'manage');return balanceOptions();}
 @Get('balances') @ApiOkResponse({schema:{type:'array',items:balance}}) async balances(@Req() r:Request){await householdUser(r,'manage');return balances();}
 @Get('events') @ApiOkResponse({schema:{type:'array',items:event}}) async events(@Req() r:Request){await householdUser(r,'manage');return events();}
 @Post('events') @header() @ApiBody({schema:shape({...key,kind:{type:'string',enum:['opening','purchase','harvest','gift','waste','correction','consumption','preservation']},...item,confidence,uncertainty:text,reason:text,source:text,compensatesId:{...ident,nullable:true}},['idempotencyKey','kind',...Object.keys(item),'confidence','reason','source'])}) add(@Req() r:Request,@Body() b:unknown){return addEvent(r,b);}
 @Post('transfers') @header() @ApiBody({schema:shape({...key,ingredientId:ident,variantId:{...ident,nullable:true},fromLocation:text,toLocation:text,unit,quantity:decimal,reason:text})}) transfer(@Req() r:Request,@Body() b:unknown){return transfer(r,b);}
 @Get('reservations') @ApiOkResponse({schema:{type:'array',items:shape({id:ident,ingredientId:ident,variantId:{...ident,nullable:true},location:text,unit,quantity:decimal,status:{type:'string',enum:['active']}})}}) async reservations(@Req() r:Request){await householdUser(r,'manage');return reservations();}
 @Post('reservations') @header() @ApiBody({schema:shape({...key,...item,reason:text})}) reserve(@Req() r:Request,@Body() b:unknown){return reserve(r,b);}
 @Post('reservations/:id/release') @header() @ApiBody({schema:shape({...key,reason:text})}) release(@Req() r:Request,@Param('id') id:string,@Body() b:unknown){return release(r,id,b);}
 @Get('batches') @ApiOkResponse({schema:{type:'array',items:batch}}) async batches(@Req() r:Request){await householdUser(r,'manage');return listBatches();}
 @Post('batches') @header() @ApiBody({schema:shape({...key,name:text,actualYield:decimal,unit,preparedAt:{type:'string',format:'date-time'},source:text,location:text,storageMethod:{type:'string',enum:['fridge','freezer','pantry','other']},consumeBy:{type:'string',format:'date-time',nullable:true},confidence,uncertainty:text,recipeId:{...ident,nullable:true},recipeVersion:{type:'integer',minimum:1,nullable:true}},['idempotencyKey','name','actualYield','unit','preparedAt','source','location','storageMethod','consumeBy','confidence','uncertainty'])}) createBatch(@Req() r:Request,@Body() b:unknown){return createBatch(r,b);}
 @Get('batches/:id/operations') @ApiOkResponse({schema:{type:'array',items:batchEvent}}) async batchHistory(@Req() r:Request,@Param('id') id:string){await householdUser(r,'manage');return batchHistory(id);}
 @Post('batches/:id/operations') @header() @ApiBody({schema:shape({...key,kind:{type:'string',enum:['transfer','consume','discard','reserve','release']},fromLocation:text,toLocation:{type:'string',nullable:true},quantity:decimal,reason:text,occurredAt:{type:'string',format:'date-time'}},['idempotencyKey','kind','fromLocation','quantity','reason'])}) operate(@Req() r:Request,@Param('id') id:string,@Body() b:unknown){return operateBatch(r,id,b);}
}
