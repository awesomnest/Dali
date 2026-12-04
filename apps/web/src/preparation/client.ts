import { authenticatedRead, authenticatedWrite } from '../auth';

export type PrepStatus = 'planned'|'completed'|'cancelled';
export interface PrepNode {id:string;mealId?:string|null;recipeId:string|null;recipeVersion:number|null;targetPortions:string;actualPortions:string|null;plannedAt:string;status:PrepStatus;storage:{method:'fridge'|'freezer'|'other';storedAt:string}|null;defrostAt:string|null;reservationIds:string[]}
export interface PrepEdge {id:string;sourceId:string;targetId:string;quantity:string;replacesIngredientIds?:string[]}
export interface PrepConflict {code:string;nodeId:string;targetId?:string;shortage?:string}
export interface BatchReservation {id:string;graphId:string;nodeId:string;edgeId:string;batchId:string;location:string;quantity:string;status?:string}
export interface PrepGraph {id:string;revision:number;sourcePlanId:string|null;sourcePlanRevision:number|null;nodes:PrepNode[];edges:PrepEdge[];conflicts:PrepConflict[];batchReservations?:BatchReservation[];needsRevalidation?:boolean}
export type GraphInput=Pick<PrepGraph,'sourcePlanId'|'sourcePlanRevision'|'nodes'|'edges'>;
export interface Execution {id:string;recipeId:string;recipeVersion:number;occurredAt:string;corrected:boolean;data:{localDate?:string;utcOffsetMinutes?:number;referencePortions:string;plannedPortions:string;actualPortions:string;storedPortions:string;servedMemberIds:string[];eligibleMemberIds:string[];graphId?:string|null;nodeId?:string|null;planRevision?:number|null;leftoverBatchId?:string|null}}
export interface ExecutionInput {idempotencyKey:string;recipeId:string;recipeVersion:number;referencePortions:string;plannedPortions:string;actualPortions:string;storedPortions:string;eligibleMemberIds:string[];servedMemberIds:string[];occurredAt:string;ingredients:{ingredientId:string;variantId:string|null;location:string;unit:string;quantity:string;recipeIngredientId:string|null;substitutionReason:string|null}[];components:{batchId:string;location:string;quantity:string;reservationId?:string}[];leftovers:null|{name:string;location:string;storageMethod:string;consumeBy:string|null};planId:string|null;mealId:string|null;reservationIds:string[];graphId?:string;graphRevision?:number;nodeId?:string;participation:{memberId:string;status:'served'|'absent'|'eating_out'|'unconfirmed'}[]}
export const preparation={
 list:()=>authenticatedRead<PrepGraph[]>('preparations'),
 get:(id:string)=>authenticatedRead<PrepGraph>(`preparations/${id}`),
 create:(body:GraphInput)=>authenticatedWrite<PrepGraph>('preparations','POST',body),
 save:(id:string,revision:number,body:GraphInput)=>authenticatedWrite<PrepGraph>(`preparations/${id}`,'PUT',{...body,revision}),
 reserveBatch:(id:string,body:{idempotencyKey:string;revision:number;edgeId:string;batchId:string;location:string;quantity:string})=>authenticatedWrite<PrepGraph>(`preparations/${id}/batch-reservations`,'POST',body),
 releaseBatch:(id:string,reservationId:string,idempotencyKey:string)=>authenticatedWrite<unknown>(`preparations/${id}/batch-reservations/${reservationId}/release`,'POST',{idempotencyKey}),
 cancel:(id:string,revision:number,idempotencyKey:string)=>authenticatedWrite<PrepGraph>(`preparations/${id}/cancel`,'POST',{revision,idempotencyKey}),
 executions:()=>authenticatedRead<Execution[]>('executions'),
 execute:(body:ExecutionInput)=>authenticatedWrite<Execution>('executions','POST',body),
 correct:(id:string,reason:string,idempotencyKey:string)=>authenticatedWrite<unknown>(`executions/${id}/corrections`,'POST',{reason,idempotencyKey}),
};
