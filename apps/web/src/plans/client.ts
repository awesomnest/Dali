import { authenticatedRead, authenticatedWrite } from '../auth';

export type Mode = 'scheduled' | 'flexible' | 'staples' | 'disabled';
export interface MealType {id:string;name:string;mode:Mode}
export interface Attendance {memberIds:string[];guests:{name:string;portionEquivalent:string}[];eatingOut:boolean;memberStatuses?:{memberId:string;status:'present'|'absent'|'eating_out'}[]}
export interface Meal {id:string;mealTypeId:string;kind:'scheduled'|'flexible';date:string|null;used?:boolean;recipeId:string|null;recipeVersion:number|null;portions:string;note:string;attendance?:Attendance}
export interface Recurrence {id:string;kind:'dish'|'purchase';targetId:string;mealTypeId:string|null;anchorDate:string;intervalWeeks:number;weekdays:number[];months:number[];defaultPortions:string;priority:'required'|'preferred';confirmation?:'required'|'optional';exceptions:{date:string;skip:boolean;portions?:string}[]}
export interface PlanData {startDate:string;endDate:string;mode:Mode;shoppingDays:number[];weeklyShoppingOverrides?:{weekStart:string;shoppingDays:number[]}[];meals:Meal[];recurrences?:Recurrence[]}
export interface Plan {id:string;revision:number;approvedRevision:number|null;needsRevalidation?:boolean;data:PlanData;updatedAt:string;updatedBy:string;history?:{revision:number;actorId:string;createdAt:string;data:PlanData}[]}
export interface Comment {id:string;actorId:string;text:string;createdAt:string}
export interface Conflict {severity:'hard'|'soft';code:string;message:string}
const read=<T>(path:string)=>authenticatedRead<T>(`plans${path}`);
const write=<T>(path:string,method:'POST'|'PUT',body:unknown)=>authenticatedWrite<T>(`plans${path}`,method,body);
export const plans={
 list:()=>read<Plan[]>(''), create:(data:PlanData)=>write<Plan>('', 'POST',{data}),
 get:(id:string)=>read<Plan>(`/${id}`), save:(id:string,revision:number,data:PlanData)=>write<Plan>(`/${id}`,'PUT',{revision,data}),
 approve:(id:string,revision:number)=>write<Plan>(`/${id}/approve`,'POST',{revision}),
 conflicts:(id:string)=>read<{conflicts:Conflict[]}>(`/${id}/conflicts`),
 comments:(id:string)=>read<Comment[]>(`/${id}/comments`), comment:(id:string,text:string)=>write<Comment>(`/${id}/comments`,'POST',{text}),
 mealTypes:()=>read<{revision:number;types:MealType[]}>('/meal-types'), saveMealTypes:(revision:number,types:MealType[])=>write<{revision:number;types:MealType[]}>('/meal-types','PUT',{revision,types}),
};
export function newId():string {const b=crypto.getRandomValues(new Uint8Array(16));b[6]=(b[6]&15)|64;b[8]=(b[8]&63)|128;const x=Array.from(b,v=>v.toString(16).padStart(2,'0')).join('');return `${x.slice(0,8)}-${x.slice(8,12)}-${x.slice(12,16)}-${x.slice(16,20)}-${x.slice(20)}`;}
