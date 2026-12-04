import { authenticatedRead, authenticatedWrite } from '../auth';

export type CookAgain = 'yes'|'modified'|'no';
export type ObservationState = 'observed'|'not_applicable'|'unanswered';
export interface Observation {memberId:string;state:ObservationState;acceptance:'accepted'|'partial'|'rejected'|null;amount:string|null}
export interface Details {taste:number|null;cleanup:number|null;ease:number|null;fun:number|null;occasion:string|null;fridge:number|null;freezer:number|null;reheat:number|null;actualMinutes:number|null;modifications:string|null;comments:string|null;memberObservations:Observation[]}
export interface Pending {executionId:string;recipeId:string;recipeVersion:number;occurredAt:string;householdPending:boolean;myPending:boolean}
export interface Entry {actorId:string;revision:number;quick:{enjoyment:number;cookAgain:CookAgain};details:Details}
export interface Reheating {actorId:string;storageMethod:string;quality:number|null;comments:string;observedAt:string}
export interface FeedbackRecord {executionId:string;recipeId:string;recipeVersion:number;occurredAt:string;corrected:boolean;participation:{memberId:string;status:string}[];feedback:Entry[];reheatings:Reheating[]}
export interface HistoryItem {executionId:string;recipeId:string;recipeVersion:number;occurredAt:string;corrected:boolean;localDate:string|null;utcOffsetMinutes:number|null;mealTypeId:string|null;participation:{memberId:string;status:string}[];favourite:boolean;rejected:boolean;ratings:{actorId:string;enjoyment:number;cookAgain:CookAgain;details:Details}[]}
export interface History {items:HistoryItem[];recipes:{recipeId:string;executionCount:number;lastExecutedAt:string;enjoyment:{sum:number;count:number};taste:{sum:number;count:number};cleanup:{sum:number;count:number};negativeCount:number;favourite:boolean;rejected:boolean}[]}
export const feedbackApi={
 pending:()=>authenticatedRead<Pending[]>('feedback/pending'),
 get:(id:string)=>authenticatedRead<FeedbackRecord>(`feedback/executions/${id}`),
 save:(id:string,body:{revision:number;quick:{enjoyment:number;cookAgain:CookAgain};details:Details})=>authenticatedWrite<FeedbackRecord>(`feedback/executions/${id}`,'PUT',body),
 reheat:(id:string,body:{storageMethod:string;quality:number|null;comments:string;observedAt:string;idempotencyKey:string})=>authenticatedWrite<unknown>(`feedback/executions/${id}/reheating`,'POST',body),
 history:()=>authenticatedRead<History>('feedback/history'),
};
