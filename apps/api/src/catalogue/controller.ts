import { BadRequestException, Body, Controller, Get, NotFoundException, Param, Patch, Post, Query, Req } from '@nestjs/common';
import { ApiBody, ApiCookieAuth, ApiCreatedResponse, ApiHeader, ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import { randomUUID } from 'node:crypto';
import type pg from 'pg';
import { object, pool, type Request } from '../auth.js';
import { uuid } from '../household/input.js';
import { householdUser, householdWrite } from '../household/service.js';

type Kind = 'ingredients' | 'products' | 'variants' | 'candidates';
type Data = Record<string, unknown>;
const tables: Record<Kind, string> = { ingredients:'catalogue_ingredients', products:'catalogue_products', variants:'catalogue_variants', candidates:'catalogue_candidates' };
const fields: Record<Kind, string[]> = {
  ingredients:['nameEn','nameSk','aliasesEn','aliasesSk','category','canonicalUnit','shelfLife','seasonality','storage','substitutions','conversions'],
  products:['name','brand','quality','retailerAliases'],
  variants:['productId','packageQuantity','packageUnit','ingredientId','mappingStatus'],
  candidates:['description','source','ingredientId','status'],
};
const defaults: Record<Kind, Data> = {
  ingredients:{aliasesEn:[],aliasesSk:[],shelfLife:'',seasonality:'',storage:'',substitutions:[],conversions:{}},
  products:{brand:'',quality:'',retailerAliases:[]},
  variants:{ingredientId:null,mappingStatus:'unmapped'},
  candidates:{ingredientId:null,status:'unmatched'},
};
const required: Record<Kind, string[]> = {
  ingredients:['nameEn','nameSk','category','canonicalUnit'], products:['name'],
  variants:['productId','packageQuantity','packageUnit'], candidates:['description','source'],
};
const arrays = new Set(['aliasesEn','aliasesSk','substitutions','retailerAliases']);
const units = ['g','kg','ml','l','piece'];
function validate(kind: Kind, input: unknown, create: boolean): { data: Data; confirmed: boolean } {
  const body = object(input, [...fields[kind], 'confirmed']);
  if (!Object.keys(body).some(key => key !== 'confirmed')) throw new BadRequestException('No changes supplied');
  if (body.confirmed !== undefined && typeof body.confirmed !== 'boolean') throw new BadRequestException('Invalid confirmation');
  const data = create ? { ...defaults[kind], ...body } : { ...body };
  delete data.confirmed;
  if (create && required[kind].some(key => !(key in data))) throw new BadRequestException('Missing required field');
  for (const [key, value] of Object.entries(data)) {
    if (arrays.has(key)) {
      if (!Array.isArray(value) || value.length > 100 || value.some(x => typeof x !== 'string' || !x.trim() || x.length > 200)) throw new BadRequestException('Invalid list');
    } else if (key === 'conversions') {
      const estimates = object(value,['pieceWeightGrams','densityGramsPerMl','edibleYield','cookingYield']);
      for (const [kind, entry] of Object.entries(estimates)) {
        const estimate = object(entry,['value','uncertainty']);
        if (typeof estimate.value !== 'string' || !/^(?:0|[1-9]\d{0,14})(?:\.\d{1,6})?$/.test(estimate.value) || Number(estimate.value) <= 0 || (kind.endsWith('Yield') && Number(estimate.value) > 1) || typeof estimate.uncertainty !== 'string' || !estimate.uncertainty.trim() || estimate.uncertainty.length > 200) throw new BadRequestException('Invalid conversion estimate');
      }
    } else if (key === 'ingredientId') {
      if (value !== null) data[key] = uuid(value);
    } else if (key === 'productId') data[key] = uuid(value);
    else if (typeof value !== 'string' || value.length > 2000 || /[\u0000-\u001f]/u.test(value) || (required[kind].includes(key) && !value.trim())) throw new BadRequestException('Invalid field');
  }
  if (data.canonicalUnit !== undefined && !units.includes(String(data.canonicalUnit))) throw new BadRequestException('Invalid unit');
  if (data.packageUnit !== undefined && !units.includes(String(data.packageUnit))) throw new BadRequestException('Invalid unit');
  if (data.packageQuantity !== undefined && !/^(?:0|[1-9][0-9]{0,8})(?:\.[0-9]{1,3})?$/.test(String(data.packageQuantity))) throw new BadRequestException('Invalid quantity');
  if (data.packageQuantity !== undefined && Number(data.packageQuantity) <= 0) throw new BadRequestException('Invalid quantity');
  if (data.source !== undefined && !['purchase','import'].includes(String(data.source))) throw new BadRequestException('Invalid source');
  if (data.status !== undefined && !['unmatched','pending','confirmed'].includes(String(data.status))) throw new BadRequestException('Invalid status');
  if (data.mappingStatus !== undefined && !['unmapped','pending','confirmed'].includes(String(data.mappingStatus))) throw new BadRequestException('Invalid mapping status');
  return { data, confirmed: body.confirmed === true };
}
async function activeIngredient(db: pg.Pool | pg.PoolClient, id: string): Promise<string> {
  const found = await db.query<{id:string}>(`WITH RECURSIVE chain AS (SELECT id,merged_into FROM catalogue_ingredients WHERE id=$1 UNION ALL SELECT i.id,i.merged_into FROM catalogue_ingredients i JOIN chain c ON i.id=c.merged_into) SELECT id FROM chain WHERE merged_into IS NULL`, [id]);
  if (!found.rowCount) throw new BadRequestException('Unknown ingredient');
  return found.rows[0].id;
}
async function list(kind: Kind, search?: string) {
  const { rows } = await pool.query<{id:string;data:Data;product_id?:string;ingredient_id?:string}>(`SELECT * FROM ${tables[kind]} ${kind === 'ingredients' ? 'WHERE merged_into IS NULL' : ''} ORDER BY id`);
  return rows.map(row => ({ id:row.id, ...row.data, ...(kind === 'variants' ? { productId:row.product_id,ingredientId:row.ingredient_id } : kind === 'candidates' ? { ingredientId:row.ingredient_id } : {}) })).filter(row => !search || JSON.stringify(row).toLocaleLowerCase().includes(search.toLocaleLowerCase()));
}
async function save(db: pg.PoolClient, kind: Kind, id: string | null, input: unknown) {
  const parsed = validate(kind,input,!id);
  let previous: Data = {};
  if (id) {
    const result = await db.query<{data:Data;merged_into?:string}>(`SELECT * FROM ${tables[kind]} WHERE id=$1`,[id]);
    if (!result.rowCount) throw new NotFoundException();
    if (result.rows[0].merged_into) throw new BadRequestException('Ingredient has been merged');
    previous = result.rows[0].data;
  }
  const data = { ...previous, ...parsed.data };
  if ('ingredientId' in data && data.ingredientId) data.ingredientId = await activeIngredient(db,String(data.ingredientId));
  if (kind === 'ingredients' && Array.isArray(data.substitutions)) {
    const substitutions = await Promise.all(data.substitutions.map(value => activeIngredient(db,uuid(value))));
    data.substitutions = substitutions;
    if (id && substitutions.includes(id)) throw new BadRequestException('Ingredient cannot substitute itself');
  }
  if (kind === 'variants' || kind === 'candidates') {
    const statusKey = kind === 'variants' ? 'mappingStatus' : 'status';
    const status = data[statusKey];
    if (status === 'confirmed' && (parsed.data[statusKey] === 'confirmed' || parsed.data.ingredientId !== undefined) && !parsed.confirmed) throw new BadRequestException('Confirmation required');
    if ((status === 'confirmed' || status === 'pending') && !data.ingredientId) throw new BadRequestException('Ingredient required');
    if ((status === 'unmapped' || status === 'unmatched') && data.ingredientId) throw new BadRequestException('Choose pending or confirmed status');
  }
  const recordId = id ?? randomUUID();
  if (kind === 'variants') await db.query(`INSERT INTO catalogue_variants(id,data,product_id,ingredient_id) VALUES($1,$2,$3,$4) ON CONFLICT(id) DO UPDATE SET data=$2,product_id=$3,ingredient_id=$4`,[recordId,JSON.stringify(data),data.productId,data.ingredientId]);
  else if (kind === 'candidates') await db.query(`INSERT INTO catalogue_candidates(id,data,ingredient_id) VALUES($1,$2,$3) ON CONFLICT(id) DO UPDATE SET data=$2,ingredient_id=$3`,[recordId,JSON.stringify(data),data.ingredientId]);
  else await db.query(`INSERT INTO ${tables[kind]}(id,data) VALUES($1,$2) ON CONFLICT(id) DO UPDATE SET data=$2`,[recordId,JSON.stringify(data)]);
  return { id:recordId, ...data };
}
const stringSchema = {type:'string' as const, maxLength:2000};
const identifierSchema = {type:'string' as const,format:'uuid'};
const nullableIdentifier = {...identifierSchema,nullable:true};
const stringsSchema = {type:'array' as const,items:{type:'string' as const,maxLength:200},maxItems:100};
const estimateSchema = {type:'object' as const,required:['value','uncertainty'],additionalProperties:false,properties:{value:{type:'string' as const,pattern:'^(?:0|[1-9][0-9]{0,14})(?:\\.[0-9]{1,6})?$'},uncertainty:{type:'string' as const,minLength:1,maxLength:200}}};
const schemaProperties = {
 ingredients:{nameEn:stringSchema,nameSk:stringSchema,aliasesEn:stringsSchema,aliasesSk:stringsSchema,category:stringSchema,canonicalUnit:{type:'string' as const,enum:units},shelfLife:stringSchema,seasonality:stringSchema,storage:stringSchema,substitutions:{...stringsSchema,description:'Ingredient UUID references'},conversions:{type:'object' as const,additionalProperties:false,properties:{pieceWeightGrams:estimateSchema,densityGramsPerMl:estimateSchema,edibleYield:estimateSchema,cookingYield:estimateSchema}}},
 products:{name:stringSchema,brand:stringSchema,quality:stringSchema,retailerAliases:stringsSchema},
 variants:{productId:identifierSchema,packageQuantity:{type:'string' as const,pattern:'^(?:0|[1-9][0-9]{0,8})(?:\\.[0-9]{1,3})?$'},packageUnit:{type:'string' as const,enum:units},ingredientId:nullableIdentifier,mappingStatus:{type:'string' as const,enum:['unmapped','pending','confirmed']},confirmed:{type:'boolean' as const,description:'Explicitly confirm a proposed mapping'}},
 candidates:{description:stringSchema,source:{type:'string' as const,enum:['purchase','import']},ingredientId:nullableIdentifier,status:{type:'string' as const,enum:['unmatched','pending','confirmed']},confirmed:{type:'boolean' as const,description:'Explicitly confirm a proposed mapping'}},
};
function inputSchema(kind:Kind,create:boolean) { return {type:'object' as const,additionalProperties:false,properties:schemaProperties[kind],...(create ? {required:required[kind]} : {minProperties:1})}; }
function outputSchema(kind:Kind) { const props={...schemaProperties[kind]}; if ('confirmed' in props) delete (props as {confirmed?:unknown}).confirmed; return {type:'object' as const,properties:{id:identifierSchema,...props},required:['id',...fields[kind]]}; }

@ApiTags('catalogue') @ApiCookieAuth() @Controller('catalogue')
export class CatalogueController {
  @Get('ingredients') @ApiOperation({summary:'Search English and Slovak ingredients'}) @ApiOkResponse({schema:{type:'array',items:outputSchema('ingredients')}})
  async ingredients(@Req() req:Request,@Query('q') q?:string) { await householdUser(req,'manage'); if (q && (typeof q !== 'string' || q.length > 200)) throw new BadRequestException(); return list('ingredients',q); }
  @Get('ingredients/:id') @ApiOkResponse({schema:outputSchema('ingredients')}) async ingredient(@Req() req:Request,@Param('id') raw:string) { await householdUser(req,'manage'); const id = await activeIngredient(pool,uuid(raw)); const row = await pool.query<{data:Data}>('SELECT data FROM catalogue_ingredients WHERE id=$1',[id]); return {id,...row.rows[0].data}; }
  @Post('ingredients') @ApiHeader({name:'X-CSRF-Token',required:true}) @ApiBody({schema:inputSchema('ingredients',true)}) @ApiCreatedResponse({schema:outputSchema('ingredients')}) createIngredient(@Req() r:Request,@Body() b:unknown) { return householdWrite(r,'manage','catalogue.ingredient.create', db=>save(db,'ingredients',null,b)); }
  @Patch('ingredients/:id') @ApiHeader({name:'X-CSRF-Token',required:true}) @ApiBody({schema:inputSchema('ingredients',false)}) @ApiOkResponse({schema:outputSchema('ingredients')}) editIngredient(@Req() r:Request,@Param('id') id:string,@Body() b:unknown) { return householdWrite(r,'manage','catalogue.ingredient.update',db=>save(db,'ingredients',uuid(id),b)); }
  @Post('ingredients/:id/merge') @ApiHeader({name:'X-CSRF-Token',required:true}) @ApiBody({schema:{type:'object',required:['targetId'],properties:{targetId:{type:'string',format:'uuid'}}}})
  merge(@Req() r:Request,@Param('id') raw:string,@Body() input:unknown) { return householdWrite(r,'manage','catalogue.ingredient.merge',async db=>{
    const source=uuid(raw), target=await activeIngredient(db,uuid(object(input,['targetId']).targetId));
    if (source===target || await activeIngredient(db,source)!==source) throw new BadRequestException('Invalid merge');
    const recipeRefs = await db.query('SELECT 1 FROM recipe_version_ingredients WHERE ingredient_id=$1 LIMIT 1',[source]);
    if (recipeRefs.rowCount) throw new BadRequestException('Ingredient with recipe history cannot be merged');
    const referenced = await db.query('SELECT 1 FROM inventory_events WHERE ingredient_id=$1 LIMIT 1',[source]);
    if (referenced.rowCount) throw new BadRequestException('Ingredient with inventory history cannot be merged');
    const sourceRow=await db.query<{data:Data}>('SELECT data FROM catalogue_ingredients WHERE id=$1',[source]);
    const data=sourceRow.rows[0].data;
    await db.query(`UPDATE catalogue_ingredients SET data=jsonb_set(jsonb_set(data,'{aliasesEn}',COALESCE(data->'aliasesEn','[]') || $2::jsonb),'{aliasesSk}',COALESCE(data->'aliasesSk','[]') || $3::jsonb) WHERE id=$1`,[target,JSON.stringify([data.nameEn,...data.aliasesEn as string[]]),JSON.stringify([data.nameSk,...data.aliasesSk as string[]])]);
    await db.query('UPDATE catalogue_variants SET ingredient_id=$1,data=jsonb_set(data,\'{ingredientId}\',to_jsonb($1::uuid::text)) WHERE ingredient_id=$2',[target,source]);
    await db.query('UPDATE catalogue_candidates SET ingredient_id=$1,data=jsonb_set(data,\'{ingredientId}\',to_jsonb($1::uuid::text)) WHERE ingredient_id=$2',[target,source]);
    await db.query('UPDATE monet_catalogue_products SET ingredient_id=$1 WHERE ingredient_id=$2',[target,source]);
    await db.query(`UPDATE catalogue_ingredients SET data=jsonb_set(data,'{substitutions}',(SELECT COALESCE(jsonb_agg(CASE WHEN entry.value = $2::text THEN $1::text ELSE entry.value END ORDER BY entry.ordinality),'[]'::jsonb) FROM jsonb_array_elements_text(data->'substitutions') WITH ORDINALITY AS entry(value,ordinality))) WHERE id <> $2::uuid AND data->'substitutions' ? $2::text`, [target,source]);
    await db.query('UPDATE catalogue_ingredients SET merged_into=$1 WHERE id=$2',[target,source]);
    return {sourceId:source,targetId:target};
  }); }
  @Get('products') @ApiOkResponse({schema:{type:'array',items:outputSchema('products')}}) async products(@Req() r:Request) { await householdUser(r,'manage'); return list('products'); }
  @Post('products') @ApiHeader({name:'X-CSRF-Token',required:true}) @ApiBody({schema:inputSchema('products',true)}) @ApiCreatedResponse({schema:outputSchema('products')}) createProduct(@Req() r:Request,@Body() b:unknown) { return householdWrite(r,'manage','catalogue.product.create',db=>save(db,'products',null,b)); }
  @Patch('products/:id') @ApiHeader({name:'X-CSRF-Token',required:true}) @ApiBody({schema:inputSchema('products',false)}) @ApiOkResponse({schema:outputSchema('products')}) editProduct(@Req() r:Request,@Param('id') id:string,@Body() b:unknown) { return householdWrite(r,'manage','catalogue.product.update',db=>save(db,'products',uuid(id),b)); }
  @Get('variants') @ApiOkResponse({schema:{type:'array',items:outputSchema('variants')}}) async variants(@Req() r:Request) { await householdUser(r,'manage'); return list('variants'); }
  @Post('variants') @ApiHeader({name:'X-CSRF-Token',required:true}) @ApiBody({schema:inputSchema('variants',true)}) @ApiCreatedResponse({schema:outputSchema('variants')}) createVariant(@Req() r:Request,@Body() b:unknown) { return householdWrite(r,'manage','catalogue.variant.create',db=>save(db,'variants',null,b)); }
  @Patch('variants/:id') @ApiHeader({name:'X-CSRF-Token',required:true}) @ApiBody({schema:inputSchema('variants',false)}) @ApiOkResponse({schema:outputSchema('variants')}) editVariant(@Req() r:Request,@Param('id') id:string,@Body() b:unknown) { return householdWrite(r,'manage','catalogue.variant.update',db=>save(db,'variants',uuid(id),b)); }
  @Get('candidates') @ApiOkResponse({schema:{type:'array',items:outputSchema('candidates')}}) async candidates(@Req() r:Request) { await householdUser(r,'manage'); return list('candidates'); }
  @Post('candidates') @ApiHeader({name:'X-CSRF-Token',required:true}) @ApiBody({schema:inputSchema('candidates',true)}) @ApiCreatedResponse({schema:outputSchema('candidates')}) createCandidate(@Req() r:Request,@Body() b:unknown) { return householdWrite(r,'manage','catalogue.candidate.create',db=>save(db,'candidates',null,b)); }
  @Patch('candidates/:id') @ApiHeader({name:'X-CSRF-Token',required:true}) @ApiBody({schema:inputSchema('candidates',false)}) @ApiOkResponse({schema:outputSchema('candidates')}) editCandidate(@Req() r:Request,@Param('id') id:string,@Body() b:unknown) { return householdWrite(r,'manage','catalogue.candidate.update',db=>save(db,'candidates',uuid(id),b)); }
}
