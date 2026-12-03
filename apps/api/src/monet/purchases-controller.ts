import { Body, Controller, ForbiddenException, Get, Param, Post, Req } from '@nestjs/common';
import { ApiBody, ApiCookieAuth, ApiHeader, ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import { session, type Request } from '../auth.js';
import { householdWrite } from '../household/service.js';
import { confirmPurchase, purchaseReviews } from './purchases.js';

@ApiTags('monet') @ApiCookieAuth() @Controller('monet')
export class MonetPurchasesController {
  @Get('review') @ApiOperation({summary:'Review MONET purchase lines requiring a mapping or correction'})
  @ApiOkResponse({schema:{type:'array',items:{type:'object',properties:{lineId:{type:'string',format:'uuid'},version:{type:'integer'},productId:{type:'string',nullable:true},variantId:{type:'string',nullable:true},quantity:{type:'string',nullable:true},unit:{type:'string',nullable:true},purchaseDate:{type:'string',nullable:true},merchantLabel:{type:'string',nullable:true},reason:{type:'string'}}}}})
  async review(@Req() req:Request) { const user=await session(req); if(user.role!=='ADMIN') throw new ForbiddenException(); return purchaseReviews(); }
  @Post('review/:lineId/confirm') @ApiHeader({name:'X-CSRF-Token',required:true})
  @ApiBody({schema:{type:'object',additionalProperties:false,required:['ingredientId','variantId','location'],properties:{ingredientId:{type:'string',format:'uuid'},variantId:{type:'string',format:'uuid',nullable:true},location:{type:'string'}}}})
  async confirm(@Req() req:Request,@Param('lineId') lineId:string,@Body() input:unknown) { const user=await session(req); if(user.role!=='ADMIN') throw new ForbiddenException(); return householdWrite(req,'manage','monet.purchase.confirm',(db,actor)=>confirmPurchase(db,actor,lineId,input)); }
}
