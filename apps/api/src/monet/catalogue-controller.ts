import { Body, Controller, ForbiddenException, Get, HttpException, Param, Post, Req } from '@nestjs/common';
import { ApiBody, ApiCookieAuth, ApiHeader, ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import { csrf, pool, session, type Request } from '../auth.js';
import { getFoodPage } from '../monet-client.js';
import { householdWrite } from '../household/service.js';
import { captureFeedState, assertFeedGeneration } from './recovery.js';
import { catalogueReview, confirmCatalogue, processCataloguePage } from './catalogue.js';

@ApiTags('monet') @ApiCookieAuth() @Controller('monet/catalogue')
export class MonetCatalogueController {
  @Post('sync') @ApiHeader({name:'X-CSRF-Token',required:true})
  @ApiOperation({summary:'Process one MONET catalogue page into local review'})
  async sync(@Req() req:Request) {
    csrf(req); const user=await session(req); if(user.role!=='ADMIN') throw new ForbiddenException();
    const before=await pool.query<{ciphertext:string}>("SELECT ciphertext FROM integration_credentials WHERE provider='monet'");
    if(!before.rowCount) throw new HttpException('MONET disconnected',409);
    const {cursor,generation}=await captureFeedState('catalogue'); let page:unknown;
    try { page=await getFoodPage('catalogue',cursor); } catch { throw new HttpException('MONET catalogue feed unavailable',503); }
    return householdWrite(req,'manage','monet.catalogue.sync',async db=>{
      const credential=await db.query<{ciphertext:string}>("SELECT ciphertext FROM integration_credentials WHERE provider='monet' FOR SHARE");
      const consent=await db.query<{enabled:boolean}>("SELECT enabled FROM privacy_consents WHERE scope='monet' FOR SHARE");
      if(!credential.rowCount || credential.rows[0].ciphertext!==before.rows[0].ciphertext || !consent.rows[0]?.enabled) throw new HttpException('MONET connection changed',409);
      await assertFeedGeneration(db,generation);
      return processCataloguePage(db,page,cursor);
    });
  }
  @Get('review') @ApiOperation({summary:'List MONET catalogue products for local mapping'})
  @ApiOkResponse({schema:{type:'array',items:{type:'object',properties:{productId:{type:'string',format:'uuid'},updatedAt:{type:'string',format:'date-time'},data:{type:'object'},ingredientId:{type:'string',format:'uuid',nullable:true},variantId:{type:'string',format:'uuid',nullable:true},recoveryPending:{type:'boolean',description:'Not seen in a post-recovery snapshot'}}}}})
  async review(@Req() req:Request) {const user=await session(req);if(user.role!=='ADMIN') throw new ForbiddenException();return catalogueReview();}
  @Post(':productId/confirm') @ApiHeader({name:'X-CSRF-Token',required:true})
  @ApiBody({schema:{type:'object',additionalProperties:false,required:['ingredientId','variantId','confirmed'],properties:{ingredientId:{type:'string',format:'uuid'},variantId:{type:'string',format:'uuid',nullable:true},confirmed:{type:'boolean',enum:[true]}}}})
  async confirm(@Req() req:Request,@Param('productId') productId:string,@Body() input:unknown) {const user=await session(req);if(user.role!=='ADMIN')throw new ForbiddenException();return householdWrite(req,'manage','monet.catalogue.confirm',db=>confirmCatalogue(db,productId,input));}
}
