import { Body, Controller, ForbiddenException, Get, Post, Put, Req, HttpException } from '@nestjs/common';
import { ApiBody, ApiCookieAuth, ApiHeader, ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import { session, csrf, object, type Request } from './auth.js';

import { PINNED_MONET_REVISION, monetOrigin } from './monet-policy.js';
import { getMonetConnection, saveMonetConnection, monetRequest } from './monet-client.js';
import { unavailablePriceAssessment } from './monet-price.js';

const status = {
  state: 'unsupported',
  pinnedRevision: PINNED_MONET_REVISION,
  reason: 'Feed processing is available only after compatibility and import verification',
  capabilities: { catalogue: false, purchases: false, prices: false, offers: false, coverage: false },
} as const;

@ApiTags('monet') @ApiCookieAuth() @Controller('monet')
export class MonetController {
  @Put('connection') @ApiHeader({name:'X-CSRF-Token',required:true}) @ApiBody({schema:{type:'object',required:['origin','secret','approveLocal'],properties:{origin:{type:'string',format:'uri'},secret:{type:'string',format:'password',writeOnly:true},approveLocal:{type:'boolean'}}}})
  async connect(@Req() req:Request,@Body() input:unknown) {
    csrf(req);const user=await session(req);if(user.role!=='ADMIN')throw new ForbiddenException();const body=object(input,['origin','secret','approveLocal']);
    if(typeof body.origin!=='string' || typeof body.secret!=='string' || !/^[\x21-\x7e]{16,2048}$/.test(body.secret) || typeof body.approveLocal!=='boolean')throw new HttpException('Invalid connection',400);
    let origin:string;try{origin=monetOrigin(body.origin,body.approveLocal);}catch{throw new HttpException('Invalid MONET origin',400);}
    await saveMonetConnection({origin,secret:body.secret,approveLocal:body.approveLocal},user.id);return {ok:true};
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
  @ApiOperation({summary:'Report unavailable MONET price assessment until scoped access exists'})
  @ApiOkResponse({schema:{type:'object',properties:{status:{type:'string',enum:['unknown']},reason:{type:'string'},history:{type:'object',nullable:true},offers:{type:'array',items:{type:'object'}},coverage:{type:'object',nullable:true}}}})
  async priceAssessment(@Req() req: Request) {
    const user = await session(req);
    if (user.role !== 'ADMIN') throw new ForbiddenException();
    return unavailablePriceAssessment;
  }

  @Get('status')
  @ApiOperation({summary:'Report pinned MONET compatibility and disabled capabilities'})
  @ApiOkResponse({schema:{type:'object',properties:{state:{type:'string',enum:['disconnected','configured']},pinnedRevision:{type:'string'},reason:{type:'string'},capabilities:{type:'object',properties:Object.fromEntries(Object.keys(status.capabilities).map(k=>[k,{type:'boolean'}]))}}}})
  async getStatus(@Req() req: Request) {
    const user = await session(req);
    if (user.role !== 'ADMIN') throw new ForbiddenException();
    const connection=await getMonetConnection();
    return {...status,state:connection ? 'configured' : 'disconnected',connected:!!connection,...(connection ? {origin:connection.origin} : {})};
  }
}
