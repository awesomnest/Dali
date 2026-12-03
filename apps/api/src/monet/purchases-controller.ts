import { Body, Controller, ForbiddenException, Get, HttpException, Param, Post, Req } from '@nestjs/common';
import { ApiBody, ApiCookieAuth, ApiHeader, ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import { csrf, pool, session, type Request } from '../auth.js';
import { getFoodPage } from '../monet-client.js';
import { householdWrite } from '../household/service.js';
import { captureFeedState, assertFeedGeneration } from './recovery.js';
import { confirmPurchase, processPurchasePage, purchaseReviews, localPurchaseCandidates, linkLocalPurchase } from './purchases.js';

@ApiTags('monet') @ApiCookieAuth() @Controller('monet')
export class MonetPurchasesController {
  @Post('sync') @ApiHeader({name:'X-CSRF-Token',required:true})
  @ApiOperation({summary:'Process one MONET purchase feed page into local review'})
  async sync(@Req() req:Request) {
    csrf(req); const user=await session(req); if(user.role!=='ADMIN') throw new ForbiddenException();
    const before=await pool.query<{ciphertext:string}>("SELECT ciphertext FROM integration_credentials WHERE provider='monet'");
    if (!before.rowCount) throw new HttpException('MONET disconnected',409);
    const {cursor,generation}=await captureFeedState('purchases'); let page:unknown;
    try { page=await getFoodPage('purchases',cursor); } catch { throw new HttpException('MONET purchase feed unavailable',503); }
    return householdWrite(req,'manage','monet.purchase.sync',async(db)=>{
      const credential=await db.query<{ciphertext:string}>("SELECT ciphertext FROM integration_credentials WHERE provider='monet' FOR SHARE");
      const consent=await db.query<{enabled:boolean}>("SELECT enabled FROM privacy_consents WHERE scope='monet' FOR SHARE");
      if (!credential.rowCount || credential.rows[0].ciphertext!==before.rows[0].ciphertext || !consent.rows[0]?.enabled) throw new HttpException('MONET connection changed',409);
      await assertFeedGeneration(db,generation);
      return processPurchasePage(db,page,cursor);
    });
  }
  @Get('review') @ApiOperation({summary:'Review MONET purchase lines requiring a mapping or correction'})
  @ApiOkResponse({schema:{type:'array',items:{type:'object',properties:{lineId:{type:'string',format:'uuid'},version:{type:'integer'},productId:{type:'string',nullable:true},variantId:{type:'string',nullable:true},quantity:{type:'string',nullable:true},unit:{type:'string',nullable:true},purchaseDate:{type:'string',nullable:true},merchantLabel:{type:'string',nullable:true},suggestedIngredientId:{type:'string',format:'uuid',nullable:true},recoveryPending:{type:'boolean',description:'Not seen in a post-recovery snapshot'},reason:{type:'string'}}}}})
  async review(@Req() req:Request) { const user=await session(req); if(user.role!=='ADMIN') throw new ForbiddenException(); return purchaseReviews(); }
  @Get('review/:lineId/candidates') @ApiOperation({summary:'List exact-quantity local purchase candidates; explicit review required'})
  @ApiOkResponse({schema:{type:'array',items:{type:'object',properties:{id:{type:'string',format:'uuid'},ingredientId:{type:'string',format:'uuid'},variantId:{type:'string',format:'uuid',nullable:true},location:{type:'string'},unit:{type:'string'},quantity:{type:'string'},reason:{type:'string'},createdAt:{type:'string',format:'date-time'}}}}})
  async candidates(@Req() req:Request,@Param('lineId') lineId:string) { const user=await session(req); if(user.role!=='ADMIN') throw new ForbiddenException(); return localPurchaseCandidates(lineId); }
  @Post('review/:lineId/link') @ApiHeader({name:'X-CSRF-Token',required:true})
  @ApiBody({schema:{type:'object',additionalProperties:false,required:['eventId','confirmed'],properties:{eventId:{type:'string',format:'uuid'},confirmed:{type:'boolean',enum:[true]}}}})
  async link(@Req() req:Request,@Param('lineId') lineId:string,@Body() input:unknown) { const user=await session(req); if(user.role!=='ADMIN') throw new ForbiddenException(); return householdWrite(req,'manage','monet.purchase.link',(db,actor)=>linkLocalPurchase(db,actor,lineId,input)); }
  @Post('review/:lineId/confirm') @ApiHeader({name:'X-CSRF-Token',required:true})
  @ApiBody({schema:{type:'object',additionalProperties:false,required:['ingredientId','variantId','location'],properties:{ingredientId:{type:'string',format:'uuid'},variantId:{type:'string',format:'uuid',nullable:true},location:{type:'string'}}}})
  async confirm(@Req() req:Request,@Param('lineId') lineId:string,@Body() input:unknown) { const user=await session(req); if(user.role!=='ADMIN') throw new ForbiddenException(); return householdWrite(req,'manage','monet.purchase.confirm',(db,actor)=>confirmPurchase(db,actor,lineId,input)); }
}
