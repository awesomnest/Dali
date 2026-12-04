/** Read-only MONET food v1 price and offer adapter. Values remain decimal strings. */
export type FoodRequest = (feed:'prices'|'offers', cursor:string|null, productId?:string) => Promise<unknown>;
type Row = Record<string, unknown>;
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const decimal = /^(?:0|[1-9]\d{0,14})(?:\.\d{1,6})?$/;
function obj(v:unknown):Row { if (!v || typeof v !== 'object' || Array.isArray(v)) throw new RangeError('Invalid MONET response'); return v as Row; }
function keys(v:Row, names:string[]) { if (Object.keys(v).length !== names.length || names.some(name => !(name in v))) throw new RangeError('MONET schema changed'); }
function str(v:unknown,max=512):string { if(typeof v !== 'string'||v.length<1||v.length>max||/[\u0000-\u001f]/.test(v)) throw new RangeError('Invalid MONET field'); return v; }
function id(v:unknown):string { const s=str(v,36); if(!uuid.test(s)) throw new RangeError('Invalid MONET identifier'); return s; }
function text(v:unknown,max=512):string|null { return v===null?null:str(v,max); }
function amount(v:unknown):string { const s=str(v,32); if(!decimal.test(s)) throw new RangeError('Invalid MONET decimal'); return s; }
function date(v:unknown):string { const s=str(v,10), d=new Date(`${s}T00:00:00Z`); if(!/^\d{4}-\d{2}-\d{2}$/.test(s)||Number.isNaN(d.valueOf())||d.toISOString().slice(0,10)!==s) throw new RangeError('Invalid MONET date'); return s; }
function unit(v:unknown):string|null { if(v===null) return null; const s=str(v,8); if(!['KG','L','PIECE'].includes(s)) throw new RangeError('Invalid MONET unit'); return s; }
function priceRow(v:unknown,productId:string) {
 const r=obj(v); keys(r,['productId','comparableUnitPrice','currency','unit','packageSize','purchaseDate','coverageCount','coverageFrom','coverageTo','comparability']);
 if(id(r.productId)!==productId||!['comparable','unknown','incomparable'].includes(String(r.comparability))||!Number.isSafeInteger(r.coverageCount)||(r.coverageCount as number)<1) throw new RangeError('Invalid MONET coverage');
 const currency=str(r.currency,3),from=date(r.coverageFrom),to=date(r.coverageTo); if(!/^[A-Z]{3}$/.test(currency)||from>to) throw new RangeError('Invalid MONET coverage');
 return {productId,comparableUnitPrice:r.comparableUnitPrice===null?null:amount(r.comparableUnitPrice),currency,unit:unit(r.unit),packageSize:r.packageSize===null?null:amount(r.packageSize),purchaseDate:date(r.purchaseDate),coverageCount:r.coverageCount as number,coverageFrom:from,coverageTo:to,comparability:r.comparability as string};
}
function offerRow(v:unknown) {
 const r=obj(v), identity=['offerId','updatedAt','deleted'];
 if(r.deleted===true) { keys(r,identity); return {offerId:id(r.offerId),updatedAt:str(r.updatedAt,40),deleted:true as const}; }
 keys(r,[...identity,'productId','variantId','merchantId','merchantLabel','currency','unit','packageSize','packageUnit','promotionPrice','validFrom','validTo','loyaltyTerms']);
 if(r.deleted!==false||r.currency!=='EUR') throw new RangeError('Invalid MONET offer'); const from=date(r.validFrom),to=date(r.validTo); if(from>to) throw new RangeError('Invalid MONET offer dates');
 return {offerId:id(r.offerId),updatedAt:str(r.updatedAt,40),deleted:false as const,productId:id(r.productId),variantId:r.variantId===null?null:id(r.variantId),merchantId:id(r.merchantId),merchantLabel:text(r.merchantLabel,200),currency:'EUR' as const,unit:unit(r.unit),packageSize:r.packageSize===null?null:amount(r.packageSize),packageUnit:unit(r.packageUnit),promotionPrice:amount(r.promotionPrice),validFrom:from,validTo:to,loyaltyTerms:text(r.loyaltyTerms,500)};
}
function page(v:unknown,prices:boolean) { const r=obj(v); keys(r,prices?['items','snapshotWatermark','nextCursor']:['items','snapshotWatermark','nextCursor','hasMore']); if(!Array.isArray(r.items)||r.items.length>100) throw new RangeError('Invalid MONET page'); const watermark=str(r.snapshotWatermark),next=r.nextCursor===null&&prices?null:str(r.nextCursor); if(!prices&&typeof r.hasMore!=='boolean') throw new RangeError('Invalid MONET page'); return {items:r.items,watermark,next,more:prices?next!==null:r.hasMore as boolean}; }

/** A 409 discards every incomplete page and retries once from the beginning. */
export async function readPrices(request:FoodRequest,productId:string) {
 id(productId);
 for(let attempt=0;attempt<2;attempt++) {
  const items:ReturnType<typeof priceRow>[]=[]; let next:string|null=null, watermark:string|null=null; const seen=new Set<string>(); let restart=false;
  for(let n=0;n<100;n++) {
   let raw:unknown; try {raw=await request('prices',next,productId);} catch(e) {if(e instanceof Error && e.message==='MONET price snapshot changed') {restart=true; break;} throw e;}
   const p=page(raw,true); if(watermark!==null&&watermark!==p.watermark) throw new RangeError('MONET price snapshot changed'); watermark=p.watermark;
   items.push(...p.items.map(row=>priceRow(row,productId)));
   if(items.length && items.some(i=>i.coverageCount!==items[0].coverageCount||i.coverageFrom!==items[0].coverageFrom||i.coverageTo!==items[0].coverageTo)) throw new RangeError('Inconsistent MONET coverage');
   if(!p.more) return {status:items.length&&items.every(i=>i.comparability==='comparable'&&i.comparableUnitPrice!==null&&i.unit!==null)?'observed' as const:'unknown' as const,items,coverage:items.length?{count:items[0].coverageCount,from:items[0].coverageFrom,to:items[0].coverageTo}:null};
   if(!p.next||seen.has(p.next)) throw new RangeError('Invalid MONET price cursor'); seen.add(p.next); next=p.next;
  }
  if(!restart) throw new RangeError('MONET price page limit exceeded');
 }
 throw new Error('MONET price snapshot changed repeatedly');
}

/** Pull bounded offers on demand and retain no data. */
export async function readOffers(request:FoodRequest) {
 const items=new Map<string,ReturnType<typeof offerRow>>(); let next:string|null=null,watermark:string|null=null; const seen=new Set<string>();
 for(let n=0;n<100;n++) { const p=page(await request('offers',next),false); if(watermark!==null&&watermark!==p.watermark) throw new RangeError('MONET offers snapshot changed'); watermark=p.watermark;
  for(const raw of p.items) {const row=offerRow(raw); if(row.deleted) items.delete(row.offerId); else items.set(row.offerId,row);}
  if(!p.more) return [...items.values()]; if(!p.next||seen.has(p.next)) throw new RangeError('Invalid MONET offers cursor'); seen.add(p.next); next=p.next;
 }
 throw new RangeError('MONET offers page limit exceeded');
}
