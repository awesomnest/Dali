import { Body, Controller, ForbiddenException, Get, Post, Put, Req, Query, HttpException } from '@nestjs/common';
import { ApiBody, ApiCookieAuth, ApiHeader, ApiOkResponse, ApiOperation, ApiQuery, ApiTags } from '@nestjs/swagger';
import { session, csrf, object, type Request } from './auth.js';

import { PINNED_MONET_REVISION, monetOrigin } from './monet-policy.js';
import { householdWrite } from './household/service.js';
import { restartFeeds } from './monet/recovery.js';
import { getMonetConnection, saveMonetConnection, monetRequest, getFoodPage } from './monet-client.js';
import { unavailablePriceAssessment } from './monet-price.js';
import { readOffers, readPrices } from './monet/live-prices.js';

const status = {
  state: 'unsupported',
  pinnedRevision: PINNED_MONET_REVISION,
  reason: 'Feed processing is available only after compatibility and import verification',
  capabilities: { catalogue: false, purchases: false, prices: false, offers: false, coverage: false },
} as const;

@ApiTags('monet') @ApiCookieAuth() @Controller('monet')
export class MonetController {
  @Post('rebootstrap') @ApiHeader({name:'X-CSRF-Token',required:true})
  @ApiOperation({summary:'Restart MONET feeds while preserving inventory and flagging old records'})
  @ApiBody({schema:{type:'object',additionalProperties:false,required:['confirmed'],properties:{confirmed:{type:'boolean',enum:[true]}}}})
  async rebootstrap(@Req() req:Request,@Body() input:unknown) {
    csrf(req);const user=await session(req);if(user.role!=='ADMIN')throw new ForbiddenException();
    const body=object(input,['confirmed']);if(body.confirmed!==true)throw new HttpException('Confirmation required',400);
    return householdWrite(req,'manage','monet.rebootstrap',db=>restartFeeds(db));
  }

  @Put('connection') @ApiHeader({name:'X-CSRF-Token',required:true}) @ApiBody({schema:{type:'object',required:['origin','secret','approveLocal'],properties:{origin:{type:'string',format:'uri'},secret:{type:'string',format:'password',writeOnly:true},approveLocal:{type:'boolean'}}}})
  async connect(@Req() req:Request,@Body() input:unknown) {
    csrf(req);const user=await session(req);if(user.role!=='ADMIN')throw new ForbiddenException();const body=object(input,['origin','secret','approveLocal']);
    if(typeof body.origin!=='string' || typeof body.secret!=='string' || !/^[\x21-\x7e]{16,2048}$/.test(body.secret) || typeof body.approveLocal!=='boolean')throw new HttpException('Invalid connection',400);
    let origin:string;try{origin=monetOrigin(body.origin,body.approveLocal);}catch{throw new HttpException('Invalid MONET origin',400);}
    try{await saveMonetConnection({origin,secret:body.secret,approveLocal:body.approveLocal},user.id);}catch(error){if(error instanceof Error && (error.message==='MONET source origin cannot be changed' || error.message==='MONET source identity unknown'))throw new HttpException(error.message,409);throw error;}return {ok:true};
  }
  @Post('disconnect') @ApiHeader({name:'X-CSRF-Token',required:true})
  async disconnect(@Req() req:Request) {csrf(req);const user=await session(req);if(user.role!=='ADMIN')throw new ForbiddenException();await saveMonetConnection(null,user.id);return {ok:true};}
  @Post('test') @ApiHeader({name:'X-CSRF-Token',required:true})
  async test(@Req() req:Request) {
    csrf(req);const user=await session(req);if(user.role!=='ADMIN')throw new ForbiddenException();const connection=await getMonetConnection();if(!connection)return {state:'disconnected'};
    try{const response=await monetRequest(connection,'/api/v1/service/food/capabilities') as {contractVersion?:unknown;enabledCapabilities?:unknown;pageLimits?:unknown};
      if(response.contractVersion!==1 || !Array.isArray(response.enabledCapabilities) || !response.enabledCapabilities.every(x=>typeof x==='string'))return {state:'unsupported'};
      return {state:'connected',capabilities:response.enabledCapabilities};
    }catch(error){return {state:error instanceof Error && error.message==='MONET access revoked' ? 'revoked' : 'unavailable'};}
  }
  @Get('price-assessment')
  @ApiOperation({summary:'Read MONET food prices and offers on demand'})
  @ApiQuery({name:'productId',required:false,format:'uuid'})
  @ApiOkResponse({schema:{type:'object',properties:{status:{type:'string',enum:['unknown','observed']},reason:{type:'string'},history:{type:'array',nullable:true,items:{type:'object'}},offers:{type:'array',items:{type:'object'}},coverage:{type:'object',nullable:true}}}})
  async priceAssessment(@Req() req: Request, @Query('productId') productId?:string) {
    const user = await session(req);
    if (user.role !== 'ADMIN') throw new ForbiddenException();
    if (!productId || !(await getMonetConnection())) return {...unavailablePriceAssessment,reason:'MONET is disconnected or no product was selected'};
    if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(productId)) throw new HttpException('Invalid product ID',400);
    try {
      const normalizedId=productId.toLowerCase();
      const [prices, offers] = await Promise.all([readPrices(getFoodPage,normalizedId),readOffers(getFoodPage)]);
      return {status:prices.status,history:prices.items,coverage:prices.coverage,offers:offers.filter(offer=>!offer.deleted && offer.productId===normalizedId)};
    } catch {throw new HttpException('MONET price assessment unavailable',503);}
  }

  @Get('status')
  @ApiOperation({summary:'Report pinned MONET compatibility and disabled capabilities'})
  @ApiOkResponse({schema:{type:'object',properties:{state:{type:'string',enum:['disconnected','connected','unsupported','revoked','unavailable']},pinnedRevision:{type:'string'},reason:{type:'string'},capabilities:{type:'object',properties:Object.fromEntries(Object.keys(status.capabilities).map(k=>[k,{type:'boolean'}]))}}}})
  async getStatus(@Req() req: Request) {
    const user = await session(req);
    if (user.role !== 'ADMIN') throw new ForbiddenException();
    const connection=await getMonetConnection();
    if (!connection) return {...status,state:'disconnected',connected:false};
    try {
      const response=await monetRequest(connection,'/api/v1/service/food/capabilities') as {contractVersion?:unknown;enabledCapabilities?:unknown};
      if (response.contractVersion!==1 || !Array.isArray(response.enabledCapabilities) || !response.enabledCapabilities.every(value=>typeof value==='string')) return {...status,state:'unsupported',connected:false,origin:connection.origin};
      const offered=new Set(response.enabledCapabilities as string[]);
      return {...status,state:'connected',connected:true,origin:connection.origin,reason:'',capabilities:{catalogue:offered.has('catalogue'),purchases:offered.has('purchases'),prices:offered.has('prices'),offers:offered.has('offers'),coverage:offered.has('prices')}};
    } catch (error) { return {...status,state:error instanceof Error && error.message==='MONET access revoked'?'revoked':'unavailable',connected:false,origin:connection.origin}; }
  }
}
