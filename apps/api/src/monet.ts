import { Controller, ForbiddenException, Get, Req } from '@nestjs/common';
import { ApiCookieAuth, ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import { session, type Request } from './auth.js';

import { PINNED_MONET_REVISION } from './monet-policy.js';

const status = {
  state: 'unsupported',
  pinnedRevision: PINNED_MONET_REVISION,
  reason: 'MONET has no dedicated scoped read-only service credential at this revision',
  capabilities: { catalogue: false, purchases: false, prices: false, offers: false, coverage: false },
} as const;

@ApiTags('monet') @ApiCookieAuth() @Controller('monet')
export class MonetController {
  @Get('status')
  @ApiOperation({summary:'Report pinned MONET compatibility and disabled capabilities'})
  @ApiOkResponse({schema:{type:'object',properties:{state:{type:'string',enum:['unsupported']},pinnedRevision:{type:'string'},reason:{type:'string'},capabilities:{type:'object',properties:Object.fromEntries(Object.keys(status.capabilities).map(k=>[k,{type:'boolean'}]))}}}})
  async getStatus(@Req() req: Request) {
    const user = await session(req);
    if (user.role !== 'ADMIN') throw new ForbiddenException();
    return status;
  }
}
