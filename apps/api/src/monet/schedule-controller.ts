import { Body, Controller, ForbiddenException, Get, Put, Req } from '@nestjs/common';
import { ApiBody, ApiCookieAuth, ApiHeader, ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import { session, type Request } from '../auth.js';
import { householdWrite } from '../household/service.js';
import { readSchedule, writeSchedule } from './schedule.js';

@ApiTags('monet') @ApiCookieAuth() @Controller('monet/schedule')
export class MonetScheduleController {
  @Get() @ApiOperation({summary:'Read the optional MONET sync schedule'})
  @ApiOkResponse({schema:{type:'object',required:['enabled','intervalMinutes'],properties:{enabled:{type:'boolean'},intervalMinutes:{type:'integer',minimum:15,maximum:1440}}}})
  async read(@Req() req:Request) { const user=await session(req); if(user.role!=='ADMIN') throw new ForbiddenException(); return readSchedule(); }
  @Put() @ApiHeader({name:'X-CSRF-Token',required:true})
  @ApiBody({schema:{type:'object',additionalProperties:false,required:['enabled','intervalMinutes'],properties:{enabled:{type:'boolean'},intervalMinutes:{type:'integer',minimum:15,maximum:1440}}}})
  async write(@Req() req:Request,@Body() input:unknown) {const user=await session(req);if(user.role!=='ADMIN')throw new ForbiddenException();return householdWrite(req,'manage','monet.schedule.update',(db,actor)=>writeSchedule(db,actor.id,input));}
}
