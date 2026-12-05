import { authenticatedRead, authenticatedWrite } from '../auth';

export interface ShoppingItem {id:string;ingredientId:string;variantId:string|null;location:string;unit:string;quantity:string;generatedQuantity:string|null;source:'generated'|'manual';checked:boolean;unavailable?:boolean;store:string;productId:string|null;overridden:boolean;recurrences?:{ruleId:string;date:string;confirmation:'required'|'optional'}[]}
export interface ShoppingList {id:string;revision:number;sourcePlanId:string|null;sourcePlanRevision:number|null;needsRevalidation:boolean;items:ShoppingItem[];warnings:string[];flexibleUsage:FlexibleUsage[];purchasedItemIds?:string[]}
export interface FlexibleUsage {mealId:string;portions:string}
export interface ActualItem {itemId:string|null;ingredientId:string;variantId:string|null;location:string;unit:string;quantity:string;unavailable:boolean}
export interface StockException {ingredientId:string;variantId:string|null;location:string;unit:string;quantity:string;confidence:string;revision:number;status:string|null}
export interface DiscoveryItem {recipeId:string;version:number;title:string;missing:{ingredientId:string;quantity:string;unit:string}[];availablePreparations:{id:string;name:string;available:string;unit:string}[];score:number;rating:number|null}
export interface DiscoverQuery {q:string;portions:string;maxMinutes:string;equipment:string;shoppingTolerance:string;storage:string;cuisine:string;mealTypeId:string;minRating:string;locale:string}
export const shopping={
 lists:()=>authenticatedRead<ShoppingList[]>('shopping/lists'),
 get:(id:string)=>authenticatedRead<ShoppingList>(`shopping/lists/${id}`),
 create:(body:{sourcePlanId:string|null;flexibleUsage:FlexibleUsage[]})=>authenticatedWrite<ShoppingList>('shopping/lists','POST',body),
 save:(id:string,revision:number,items:ShoppingItem[])=>authenticatedWrite<ShoppingList>(`shopping/lists/${id}`,'PUT',{revision,items}),
 recalculate:(id:string,revision:number,flexibleUsage:FlexibleUsage[])=>authenticatedWrite<ShoppingList>(`shopping/lists/${id}/recalculate`,'POST',{revision,flexibleUsage}),
 confirm:(id:string,body:{idempotencyKey:string;revision:number;items:ActualItem[]})=>authenticatedWrite<unknown>(`shopping/lists/${id}/confirm`,'POST',body),
 exceptions:(includeDeferred=false)=>authenticatedRead<{items:StockException[]}>(`shopping/exceptions${includeDeferred?'?includeDeferred=true':''}`),
 respond:(body:{idempotencyKey:string;ingredientId:string;variantId:string|null;location:string;unit:string;revision:number;status:string;quantity?:string})=>authenticatedWrite<unknown>('shopping/exceptions/respond','POST',body),
 discover:(filters:DiscoverQuery)=>{const query=new URLSearchParams(Object.entries(filters).filter(([,v])=>v!==''));return authenticatedRead<{items:DiscoveryItem[];warnings?:string[]}>(`recipes/discover?${query}`);},
};
