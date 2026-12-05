import { Body, Controller, Get, Param, Patch, Post, Query, Req } from '@nestjs/common';
import { ApiBody, ApiCookieAuth, ApiHeader, ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import type { Request } from '../auth.js';
import { householdUser, householdWrite } from '../household/service.js';
import { uuid } from '../household/input.js';
import { acceptImport, createImport, createRecipe, editRecipe, exported, exportCollection, exportCatalogue, getRecipe, getView, imports, listRecipes, scaled, setState, setView, setFlags } from './service.js';

const string={type:'string' as const};
const decimal={type:'string' as const,pattern:'^(?:0|[1-9][0-9]{0,14})(?:\\.[0-9]{1,6})?$'};
const ident={type:'string' as const,format:'uuid'};
const instruction={type:'object' as const,required:['detailed'],additionalProperties:false,properties:{detailed:string,concise:string}};
const translation={type:'object' as const,required:['title','instructions'],additionalProperties:false,properties:{title:string,instructions:instruction}};
const recipe={type:'object' as const,additionalProperties:false,required:['title','locale','source','basePortions','ingredients','instructions','translations','timing','equipment','yield','storage'],properties:{
 cuisine:{type:'string' as const,maxLength:120},mealTypeIds:{type:'array' as const,maxItems:100,uniqueItems:true,items:ident},
 title:string,locale:{type:'string' as const,enum:['en','sk']},source:string,basePortions:decimal,
 ingredients:{type:'array' as const,maxItems:200,items:{type:'object' as const,additionalProperties:false,required:['ingredientId','quantity','unit','scaling'],properties:{ingredientId:ident,quantity:decimal,unit:{type:'string' as const,enum:['g','kg','ml','l','piece']},qualityHint:string,substitutions:{type:'array' as const,items:ident},scaling:{type:'object' as const,additionalProperties:false,required:['mode'],properties:{mode:{type:'string' as const,enum:['linear','nonlinear']},note:string,overrideQuantity:decimal}}}}},
 instructions:instruction,translations:{type:'object' as const,additionalProperties:false,properties:{en:translation,sk:translation}},
 timing:{type:'object' as const,additionalProperties:false,properties:Object.fromEntries(['active','total','rest','ferment','marinade','defrost'].map(k=>[k,{type:'integer' as const,nullable:true,minimum:0,maximum:525600}]))},
 equipment:{type:'array' as const,items:string},yield:string,storage:string,reheat:string}};
const record={type:'object' as const,required:['id','state','version','data'],properties:{id:ident,state:{type:'string' as const,enum:['draft','accepted','archived','rejected']},version:{type:'integer' as const,minimum:1},data:recipe,favourite:{type:'boolean' as const},needsImprovement:{type:'boolean' as const},tested:{type:'boolean' as const}}};
const mutation=()=>ApiHeader({name:'X-CSRF-Token',required:true});
@ApiTags('recipes') @ApiCookieAuth() @Controller('recipes')
export class RecipesController {
  @Get('export/ingredients') async exportIngredients(@Req() req:Request,@Query('format') format:string) { await householdUser(req,'manage'); return exportCatalogue(format); }
  @Get('export') async exportAll(@Req() req:Request,@Query('format') format:string) { await householdUser(req,'manage'); return exportCollection(format); }
  @Get('view-preference') @ApiOkResponse({schema:{type:'object',properties:{view:{type:'string',enum:['concise','detailed']}}}})
  async view(@Req() req:Request) { const user=await householdUser(req,'manage'); return getView(user.id); }
  @Patch('view-preference') @mutation() @ApiBody({schema:{type:'object',required:['view'],properties:{view:{type:'string',enum:['concise','detailed']}}}})
  setView(@Req() req:Request,@Body() input:unknown) { return householdWrite(req,'manage','recipe.view.update',(db,actor)=>setView(db,actor.id,input)); }
  @Get('imports') async imports(@Req() req:Request) { await householdUser(req,'manage'); return imports(); }
  @Post('imports') @mutation() @ApiBody({schema:{type:'object',required:['raw','source','provenance'],properties:{raw:{},source:{type:'string',enum:['url','photo','document']},provenance:{type:'string'}}}})
  import(@Req() req:Request,@Body() input:unknown) { return householdWrite(req,'manage','recipe.import.create',(db,actor)=>createImport(db,actor.id,input)); }
  @Post('imports/:id/accept') @mutation() @ApiBody({schema:{type:'object',required:['data'],properties:{data:recipe}}})
  acceptImport(@Req() req:Request,@Param('id') id:string,@Body() input:unknown) { return householdWrite(req,'manage','recipe.import.accept',(db,actor)=>acceptImport(db,actor.id,uuid(id),input)); }
  @Get() @ApiOperation({summary:'List recipes and their current immutable versions'}) @ApiOkResponse({schema:{type:'array',items:record}})
  async list(@Req() req:Request) { await householdUser(req,'manage'); return listRecipes(); }
  @Post() @mutation() @ApiBody({schema:recipe}) create(@Req() req:Request,@Body() input:unknown) { return householdWrite(req,'manage','recipe.create',(db,actor)=>createRecipe(db,actor.id,input)); }
  @Get(':id/versions/:version') async version(@Req() req:Request,@Param('id') id:string,@Param('version') raw:string) {
    await householdUser(req,'manage'); const version=Number(raw); if (!/^[1-9]\d{0,8}$/.test(raw)) return getRecipe(uuid(id),-1); return getRecipe(uuid(id),version);
  }
  @Get(':id/scale') async scale(@Req() req:Request,@Param('id') id:string,@Query('portions') portions:string) { await householdUser(req,'manage'); return scaled(uuid(id),portions); }
  @Get(':id/export') async export(@Req() req:Request,@Param('id') id:string,@Query('format') format:string) { await householdUser(req,'manage'); return exported(uuid(id),format); }
  @Get(':id') async get(@Req() req:Request,@Param('id') id:string) { await householdUser(req,'manage'); return getRecipe(uuid(id)); }
  @Patch(':id') @mutation() @ApiBody({schema:{type:'object',required:['version','data'],properties:{version:{type:'integer',minimum:1},data:recipe}}})
  edit(@Req() req:Request,@Param('id') id:string,@Body() input:unknown) { return householdWrite(req,'manage','recipe.update',(db,actor)=>editRecipe(db,actor.id,uuid(id),input)); }
  @Patch(':id/flags') @mutation() @ApiBody({schema:{type:'object',properties:{favourite:{type:'boolean'},needsImprovement:{type:'boolean'}},minProperties:1,additionalProperties:false}})
  flags(@Req() req:Request,@Param('id') id:string,@Body() input:unknown) { return householdWrite(req,'manage','recipe.flags.update',db=>setFlags(db,uuid(id),input)); }
  @Post(':id/state') @mutation() @ApiBody({schema:{type:'object',required:['state'],properties:{state:{type:'string',enum:['draft','accepted','archived','rejected']}}}})
  state(@Req() req:Request,@Param('id') id:string,@Body() input:unknown) { return householdWrite(req,'manage','recipe.state.update',db=>setState(db,uuid(id),input)); }
}
