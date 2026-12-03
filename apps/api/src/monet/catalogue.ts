import { BadRequestException, ConflictException, NotFoundException } from '@nestjs/common';
import type pg from 'pg';
import { object, pool } from '../auth.js';
import { uuid } from '../household/input.js';

type Db=pg.PoolClient;
type Variant={variantId:string;name:string;packageSize:string;packageUnit:string};
type Mapping={mappingId:string;variantId:string|null};
export type CatalogueItem={productId:string;updatedAt:string;deleted:boolean;name?:string;brand?:string|null;category?:{nameEn:string;nameSk:string};unit?:string|null;variants?:Variant[];mappings?:Mapping[]};
function text(value:unknown,required=false):string {
  if(typeof value!=='string' || value.length>2000 || /[\u0000-\u001f]/u.test(value) || (required&&!value.trim())) throw new BadRequestException('Invalid catalogue text');
  return value;
}
function unit(value:unknown,nullable=false):string|null {
  if(nullable && value===null) return null;
  if(typeof value!=='string' || !['KG','L','PIECE'].includes(value)) throw new BadRequestException('Invalid catalogue unit');
  return value;
}
function item(value:unknown):CatalogueItem {
  const row=object(value,['productId','updatedAt','deleted','name','brand','category','unit','variants','mappings']);
  const productId=uuid(row.productId);
  if(typeof row.updatedAt!=='string' || row.updatedAt.length>40 || !/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d{1,3})?(?:Z|[+-]\d\d:\d\d)$/.test(row.updatedAt) || !Number.isFinite(Date.parse(row.updatedAt)) || typeof row.deleted!=='boolean') throw new BadRequestException('Invalid catalogue version');
  const base={productId,updatedAt:row.updatedAt,deleted:row.deleted};
  if(row.deleted) {if(Object.keys(row).length!==3) throw new BadRequestException('Invalid catalogue tombstone');return base;}
  const category=object(row.category,['nameEn','nameSk']);
  if(!Array.isArray(row.variants) || row.variants.length>1000 || !Array.isArray(row.mappings) || row.mappings.length>1000) throw new BadRequestException('Invalid catalogue children');
  const variants=row.variants.map(raw=>{
    const v=object(raw,['variantId','name','packageSize','packageUnit']);
    if(typeof v.packageSize!=='string' || !/^(?:0|[1-9]\d{0,14})(?:\.\d{1,6})?$/.test(v.packageSize) || /^0(?:\.0+)?$/.test(v.packageSize)) throw new BadRequestException('Invalid package size');
    return {variantId:uuid(v.variantId),name:text(v.name,true),packageSize:v.packageSize,packageUnit:unit(v.packageUnit)!};
  });
  const mappings=row.mappings.map(raw=>{const m=object(raw,['mappingId','variantId']); return {mappingId:uuid(m.mappingId),variantId:m.variantId===null?null:uuid(m.variantId)};});
  if(new Set(variants.map(v=>v.variantId)).size!==variants.length || new Set(mappings.map(m=>m.mappingId)).size!==mappings.length || mappings.some(m=>m.variantId!==null&&!variants.some(v=>v.variantId===m.variantId))) throw new BadRequestException('Invalid catalogue references');
  return {...base,name:text(row.name,true),brand:row.brand===null?null:text(row.brand),category:{nameEn:text(category.nameEn,true),nameSk:text(category.nameSk,true)},unit:unit(row.unit,true),variants,mappings};
}
export function parseCataloguePage(input:unknown):{items:CatalogueItem[];nextCursor:string;hasMore:boolean} {
  const row=object(input,['items','snapshotWatermark','nextCursor','hasMore']);
  if(!Array.isArray(row.items) || row.items.length>100 || typeof row.snapshotWatermark!=='string' || !row.snapshotWatermark.length || row.snapshotWatermark.length>512 || typeof row.nextCursor!=='string' || !row.nextCursor.length || row.nextCursor.length>512 || typeof row.hasMore!=='boolean') throw new BadRequestException('Invalid catalogue page');
  const items=row.items.map(item); if(new Set(items.map(x=>x.productId)).size!==items.length) throw new BadRequestException('Repeated catalogue product in page');
  return {items,nextCursor:row.nextCursor,hasMore:row.hasMore};
}
export async function getCatalogueCursor():Promise<string|null> {return (await pool.query<{cursor:string}>("SELECT cursor FROM monet_sync_cursors WHERE feed='catalogue'")).rows[0]?.cursor ?? null;}
/** Caller must own the household advisory lock and transaction. */
export async function processCataloguePage(db:Db,input:unknown,expectedCursor:string|null):Promise<{count:number;hasMore:boolean}> {
  const page=parseCataloguePage(input);
  const current=(await db.query<{cursor:string}>("SELECT cursor FROM monet_sync_cursors WHERE feed='catalogue' FOR UPDATE")).rows[0]?.cursor ?? null;
  if(current!==expectedCursor) throw new ConflictException('Catalogue cursor changed');
  for(const product of page.items) {
    const prior=await db.query<{updated_at:Date;data:CatalogueItem}>('SELECT updated_at,data FROM monet_catalogue_products WHERE product_id=$1 FOR UPDATE',[product.productId]);
    if(prior.rowCount) {
      const existing=prior.rows[0],oldTime=existing.updated_at.getTime(),newTime=Date.parse(product.updatedAt);
      if(newTime<oldTime) continue;
      if(newTime===oldTime) {
        const same=await db.query<{same:boolean}>('SELECT $1::jsonb=$2::jsonb AS same',[JSON.stringify(existing.data),JSON.stringify(product)]);
        if(same.rows[0].same) {await db.query('UPDATE monet_catalogue_products SET recovery_pending=false WHERE product_id=$1',[product.productId]);continue;}
        // MONET may substitute the current tombstone into a replayed snapshot.
        if(!product.deleted || existing.data.deleted) throw new ConflictException('Catalogue timestamp reused with different content');
      }
    }
    await db.query(`INSERT INTO monet_catalogue_products(product_id,updated_at,data) VALUES($1,$2,$3) ON CONFLICT(product_id) DO UPDATE SET updated_at=EXCLUDED.updated_at,data=EXCLUDED.data,recovery_pending=false`,[product.productId,product.updatedAt,JSON.stringify(product)]);
  }
  await db.query("INSERT INTO monet_sync_cursors(feed,cursor) VALUES('catalogue',$1) ON CONFLICT(feed) DO UPDATE SET cursor=EXCLUDED.cursor,updated_at=now()",[page.nextCursor]);
  return {count:page.items.length,hasMore:page.hasMore};
}
export async function catalogueReview() {
  return (await pool.query(`SELECT product_id AS "productId",updated_at AS "updatedAt",data,ingredient_id AS "ingredientId",variant_id AS "variantId",recovery_pending AS "recoveryPending" FROM monet_catalogue_products WHERE data->>'deleted'='false' ORDER BY updated_at,product_id`)).rows;
}
export async function confirmCatalogue(db:Db,productIdValue:string,input:unknown) {
  const body=object(input,['ingredientId','variantId','confirmed']);
  if(body.confirmed!==true) throw new BadRequestException('Explicit confirmation required');
  const productId=uuid(productIdValue),ingredientId=uuid(body.ingredientId),variantId=body.variantId===null?null:uuid(body.variantId);
  const found=await db.query<{data:CatalogueItem;recovery_pending:boolean}>('SELECT data,recovery_pending FROM monet_catalogue_products WHERE product_id=$1 FOR UPDATE',[productId]);
  if(!found.rowCount || found.rows[0].data.deleted) throw new NotFoundException('Unknown or withdrawn product');
  if(found.rows[0].recovery_pending) throw new ConflictException('Product has not been revalidated after recovery');
  if(!(await db.query('SELECT 1 FROM catalogue_ingredients WHERE id=$1 AND merged_into IS NULL',[ingredientId])).rowCount) throw new BadRequestException('Unknown ingredient');
  if(variantId && !(await db.query("SELECT 1 FROM catalogue_variants WHERE id=$1 AND ingredient_id=$2 AND data->>'mappingStatus'='confirmed'",[variantId,ingredientId])).rowCount) throw new BadRequestException('Unconfirmed variant');
  await db.query('UPDATE monet_catalogue_products SET ingredient_id=$2,variant_id=$3 WHERE product_id=$1',[productId,ingredientId,variantId]);
  return {productId,ingredientId,variantId};
}
