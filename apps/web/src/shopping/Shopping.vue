<script setup lang="ts">
import { computed, ref } from 'vue';
import { RequestError } from '../auth';
import { catalogue, type Ingredient, type Product, type Variant } from '../catalogue/client';
import type { Locale } from '../i18n';
import { plans, newId, type MealType, type Plan } from '../plans/client';
import { recipes, type Recipe } from '../recipes/client';
import { settingsApi, type Storage } from '../settings/client';
import { shopping, type ActualItem, type DiscoveryItem, type DiscoverQuery, type FlexibleUsage, type ShoppingItem, type ShoppingList, type StockException } from './client';
import { feedbackMessages } from '../feedback/messages';
import { shoppingMessages } from './messages';

const props=defineProps<{locale:Locale}>();
const t=computed(()=>shoppingMessages[props.locale]);
const lists=ref<ShoppingList[]>([]), planList=ref<Plan[]>([]), ingredients=ref<Ingredient[]>([]), products=ref<Product[]>([]), variants=ref<Variant[]>([]), locations=ref<Storage[]>([]), mealTypes=ref<MealType[]>([]), recipeList=ref<Recipe[]>([]), exceptions=ref<StockException[]>([]), results=ref<DiscoveryItem[]|null>(null), discoveryWarnings=ref<string[]>([]);
const selected=ref<ShoppingList>(), draft=ref<ShoppingItem[]>([]), sourcePlanId=ref<string|null>(null), usage=ref<Record<string,string>>({}), actual=ref<ActualItem[]>([]), pendingConfirm=ref<{id:string;body:{idempotencyKey:string;revision:number;items:ActualItem[]}}>();
const includeDeferred=ref(false);
const busy=ref(false), loading=ref(true), feedback=ref<'saved'|'confirmed'|'responseSaved'|'error'|'conflict'>(), exceptionStatus=ref<Record<string,string>>({}), exceptionQuantity=ref<Record<string,string>>({}), responseKeys=ref<Record<string,{key:string;payload:string}>>({});
const query=ref<DiscoverQuery>({q:'',portions:'',maxMinutes:'',equipment:'',shoppingTolerance:'',storage:'',cuisine:'',mealTypeId:'',minRating:'',locale:props.locale});
const clone=<T,>(v:T):T=>JSON.parse(JSON.stringify(v)) as T;
const dirty=computed(()=>!!selected.value && JSON.stringify(draft.value)!==JSON.stringify(selected.value.items));
const sourcePlan=computed(()=>planList.value.find(p=>p.id===(selected.value?.sourcePlanId??sourcePlanId.value)));
const flexibleMeals=computed(()=>sourcePlan.value?.data.meals.filter(m=>m.kind==='flexible')??[]);
const categoryName=(id:string)=>ingredients.value.find(i=>i.id===id)?.category ?? '';
const itemName=(id:string)=>{const item=ingredients.value.find(i=>i.id===id);return item?(props.locale==='sk'?item.nameSk:item.nameEn):id;};
const recipeName=(id:string|null)=>{const recipe=recipeList.value.find(r=>r.id===id);return recipe?(props.locale==='sk'?recipe.data.translations.sk?.title||recipe.data.title:recipe.data.translations.en?.title||recipe.data.title):t.value.unknown;};
const confidenceLabel=(value:string)=>value==='exact'?t.value.confidenceExact:value==='estimated'?t.value.confidenceEstimated:t.value.confidenceUnknown;
const responseLabel=(value:string)=>value==='sufficient'?t.value.sufficient:value==='low'?t.value.low:value==='empty'?t.value.emptyStatus:value==='exact'?t.value.exact:value==='skip'?t.value.skip:value==='postpone'?t.value.postpone:t.value.unknown;
const exceptionKey=(x:StockException)=>`${x.ingredientId}:${x.variantId??""}:${x.location}:${x.unit}`;
const warning=(key:string)=>{const names:Record<string,keyof typeof shoppingMessages.en>={partial_execution_review:'warningPartialExecution',execution_review:'warningExecution',stock_confidence_review:'warningStockConfidence',missing_recipe:'warningMissingRecipe',missing_quantity:'warningMissingQuantity',flexible_usage_required:'warningFlexible',flexible_usage_stale:'warningFlexibleStale',preparation_review:'warningPreparation',missing_storage:'warningStorage',unit_review:'warningUnit'};return t.value[names[key]??'warningGeneric'];};
const decimal=(s:string)=>s.trim().replace(',','.');
async function run(action:()=>Promise<void>){busy.value=true;feedback.value=undefined;try{await action();}catch(e){feedback.value=e instanceof RequestError&&e.status===409?'conflict':'error';}finally{busy.value=false;}}
async function load(){await run(async()=>{const [l,p,i,pr,v,s,r,e,types]=await Promise.all([shopping.lists(),plans.list(),catalogue.ingredients(),catalogue.products(),catalogue.variants(),settingsApi.read(),recipes.list(),shopping.exceptions(),plans.mealTypes()]);lists.value=l;planList.value=p;ingredients.value=i;products.value=pr;variants.value=v;locations.value=s.household.kitchen.storage;recipeList.value=r;exceptions.value=e.items;mealTypes.value=types.types;});loading.value=false;}
function usageValue():FlexibleUsage[]{return flexibleMeals.value.flatMap(m=>{const value=decimal(usage.value[m.id]??'');return value?[{mealId:m.id,portions:value}]:[];});}
function open(list:ShoppingList){selected.value=list;draft.value=clone(list.items);sourcePlanId.value=list.sourcePlanId;usage.value=Object.fromEntries((list.flexibleUsage??[]).map(u=>[u.mealId,u.portions]));actual.value=list.items.filter(i=>!(list.purchasedItemIds??[]).includes(i.id)).map(i=>({itemId:i.id,ingredientId:i.ingredientId,variantId:i.variantId,location:i.location,unit:i.unit,quantity:i.quantity,unavailable:i.unavailable??false}));pendingConfirm.value=undefined;}
async function refresh(){lists.value=await shopping.lists();}
async function create(){await run(async()=>{const list=await shopping.create({sourcePlanId:sourcePlanId.value,flexibleUsage:usageValue()});open(list);await refresh();feedback.value='saved';});}
async function save(){if(!selected.value)return;await run(async()=>{const items=clone(draft.value);for(const item of items)item.quantity=decimal(item.quantity);const list=await shopping.save(selected.value!.id,selected.value!.revision,items);open(list);await refresh();feedback.value='saved';});}
async function recalculate(){if(!selected.value||dirty.value)return;await run(async()=>{const list=await shopping.recalculate(selected.value!.id,selected.value!.revision,usageValue());open(list);await refresh();feedback.value='saved';});}
function addItem(){const ingredient=ingredients.value[0], location=locations.value[0];if(!ingredient||!location)return;draft.value.push({id:newId(),ingredientId:ingredient.id,variantId:null,location:location.name,unit:ingredient.canonicalUnit,quantity:'1',generatedQuantity:null,source:'manual',checked:false,unavailable:false,store:'',productId:null,overridden:true});}
function changeIngredient(item:ShoppingItem){item.unit=ingredients.value.find(i=>i.id===item.ingredientId)?.canonicalUnit??item.unit;item.variantId=null;item.productId=null;item.overridden=true;}
function changeProduct(item:ShoppingItem){item.variantId=null;item.overridden=true;}
function addUnexpected(){const ingredient=ingredients.value[0], location=locations.value[0];if(!ingredient||!location)return;actual.value.push({itemId:null,ingredientId:ingredient.id,variantId:null,location:location.name,unit:ingredient.canonicalUnit,quantity:'1',unavailable:false});}
function actualIngredient(item:ActualItem){item.unit=ingredients.value.find(i=>i.id===item.ingredientId)?.canonicalUnit??item.unit;item.variantId=null;}
async function sendConfirm(id:string,body:{idempotencyKey:string;revision:number;items:ActualItem[]}){pendingConfirm.value=clone({id,body});await shopping.confirm(id,body);const list=await shopping.get(id);pendingConfirm.value=undefined;open(list);await refresh();feedback.value='confirmed';}
async function confirm(){if(!selected.value||dirty.value)return;await run(async()=>{const items=clone(actual.value);for(const item of items)item.quantity=decimal(item.quantity);await sendConfirm(selected.value!.id,{idempotencyKey:newId(),revision:selected.value!.revision,items});});}
async function retry(){if(!pendingConfirm.value)return;await run(()=>sendConfirm(pendingConfirm.value!.id,pendingConfirm.value!.body));}
async function respond(x:StockException){const key=exceptionKey(x),status=exceptionStatus.value[key]??'sufficient';await run(async()=>{const payload={ingredientId:x.ingredientId,variantId:x.variantId,location:x.location,unit:x.unit,revision:x.revision,status,...(status==='exact'?{quantity:decimal(exceptionQuantity.value[key]??'')}: {})};const signature=JSON.stringify(payload);const prior=responseKeys.value[key];const idempotencyKey=prior?.payload===signature?prior.key:newId();responseKeys.value[key]={key:idempotencyKey,payload:signature};await shopping.respond({idempotencyKey,...payload});delete responseKeys.value[key];exceptions.value=(await shopping.exceptions(includeDeferred.value)).items;feedback.value='responseSaved';});}
async function loadExceptions(){await run(async()=>{exceptions.value=(await shopping.exceptions(includeDeferred.value)).items;});}
async function discover(){await run(async()=>{query.value.locale=props.locale;const response=await shopping.discover(query.value);results.value=response.items;discoveryWarnings.value=response.warnings??[];});}
function discoveryWarning(code:string){return code==='mandatory-rule-conflict'?t.value.ruleConflict:code==='mandatory-rule-unverified'?t.value.ruleUnverified:code==='freezer-approval-required'?t.value.freezerApproval:t.value.warningGeneric;}
void load();
</script>

<template>
 <section id="shopping-panel" class="household-panel shopping-workspace" :aria-label="t.title">
  <h2>{{ t.title }}</h2><p v-if="loading" role="status">{{ t.loading }}</p><p v-if="feedback" :role="feedback==='error'||feedback==='conflict'?'alert':'status'">{{ t[feedback] }}</p>
  <template v-if="!loading">
   <section aria-labelledby="shopping-lists-title"><h3 id="shopping-lists-title">{{ t.lists }}</h3>
    <p v-if="!lists.length">{{ t.noLists }}</p><ul class="shopping-lists"><li v-for="list in lists" :key="list.id"><button type="button" @click="open(list)">{{ t.select }} {{ list.id.slice(0,8) }}</button> · {{ t.revision }} {{ list.revision }}</li></ul>
    <form class="household-form" @submit.prevent="create"><label>{{ t.plan }} <select v-model="sourcePlanId" :disabled="!!selected"><option :value="null">{{ t.standalone }}</option><option v-for="plan in planList.filter(p=>p.approvedRevision===p.revision)" :key="plan.id" :value="plan.id">{{ plan.data.startDate }} – {{ plan.data.endDate }}</option></select></label>
     <button v-if="selected" type="button" @click="selected=undefined;draft=[];sourcePlanId=null;usage={}">{{ t.newList }}</button>
     <fieldset v-if="!selected&&sourcePlanId"><legend>{{ t.flexible }}</legend><p>{{ t.usageHint }}</p><label v-for="meal in flexibleMeals" :key="meal.id">{{ recipeName(meal.recipeId) }} · {{ t.portions }} <input v-model="usage[meal.id]" inputmode="decimal" :placeholder="meal.portions"></label><p v-if="!flexibleMeals.length">{{ t.noFlexible }}</p></fieldset>
     <button v-if="!selected" type="submit" :disabled="busy">{{ t.newList }}</button>
    </form>
   </section>
   <template v-if="selected">
    <p>{{ t.revision }} {{ selected.revision }}</p><p v-if="selected.needsRevalidation" role="alert">{{ t.stale }}</p>
    <ul v-if="selected.warnings?.length"><li v-for="(w,i) in selected.warnings" :key="i">{{ warning(w) }}</li></ul>
    <fieldset v-if="selected.sourcePlanId"><legend>{{ t.flexible }}</legend><p>{{ t.usageHint }}</p><label v-for="meal in flexibleMeals" :key="meal.id">{{ recipeName(meal.recipeId) }} · {{ t.portions }} <input v-model="usage[meal.id]" inputmode="decimal" :placeholder="meal.portions"></label><p v-if="!flexibleMeals.length">{{ t.noFlexible }}</p></fieldset>
    <button type="button" :disabled="busy||dirty||!selected.sourcePlanId" @click="recalculate">{{ t.recalculate }}</button><p v-if="dirty" role="status">{{ t.dirty }}</p>
    <form class="household-form" @submit.prevent="save"><h3>{{ t.items }}</h3><p v-if="!draft.length">{{ t.empty }}</p>
     <fieldset v-for="(item,index) in draft" :key="item.id" class="shopping-item"><legend>{{ t.items }} {{ index+1 }}</legend>
      <p v-for="recurrence in item.recurrences??[]" :key="`${recurrence.ruleId}-${recurrence.date}`">{{ t.recurring }} · {{ recurrence.date }} · {{ recurrence.confirmation==='optional'?t.confirmationOptional:t.confirmationRequired }}</p>
      <p v-if="item.unavailable" role="status">{{ t.previouslyUnavailable }}</p>
      <p>{{ t.source }}: {{ item.source==='manual'?t.manual:t.generated }}<span v-if="item.generatedQuantity!==null"> · {{ t.generatedQuantity }}: {{ item.generatedQuantity }} {{ item.unit }}</span><span v-if="categoryName(item.ingredientId)"> · {{ t.category }}: {{ categoryName(item.ingredientId) }}</span></p>
      <label>{{ t.ingredient }} <select v-model="item.ingredientId" :disabled="item.source==='generated'" @change="changeIngredient(item)"><option v-for="ingredient in ingredients" :key="ingredient.id" :value="ingredient.id">{{ itemName(ingredient.id) }}</option></select></label>
      <label>{{ t.quantity }} <input v-model="item.quantity" inputmode="decimal" required @input="item.overridden=true"></label>
      <label>{{ t.unit }} <input v-model="item.unit" required :disabled="item.source==='generated'" @input="item.overridden=true"></label>
      <label>{{ t.location }} <select v-model="item.location" required @change="item.overridden=true"><option v-for="location in locations" :key="location.name" :value="location.name">{{ location.name }}</option></select></label>
      <label>{{ t.store }} <input v-model.trim="item.store" maxlength="120" @input="item.overridden=true"></label>
      <label>{{ t.product }} <select v-model="item.productId" @change="changeProduct(item)"><option :value="null">{{ t.noProduct }}</option><option v-for="product in products" :key="product.id" :value="product.id">{{ product.brand }} {{ product.name }}</option></select></label>
      <label>{{ t.variant }} <select v-model="item.variantId" @change="item.overridden=true"><option :value="null">{{ t.noVariant }}</option><option v-for="variant in variants.filter(v=>v.ingredientId===item.ingredientId && v.mappingStatus==='confirmed' && (!item.productId||v.productId===item.productId))" :key="variant.id" :value="variant.id">{{ variant.packageQuantity }} {{ variant.packageUnit }}</option></select></label>
      <label><input v-model="item.checked" type="checkbox"> {{ t.checked }}</label><label v-if="item.source==='generated'"><input v-model="item.overridden" type="checkbox"> {{ t.override }}</label>
      <button type="button" @click="draft.splice(index,1)">{{ t.remove }} {{ index+1 }}</button>
     </fieldset><p v-if="!ingredients.length||!locations.length">{{ t.addFirst }}</p><button type="button" :disabled="!ingredients.length||!locations.length" @click="addItem">{{ t.add }}</button><button class="household-primary" type="submit" :disabled="busy||!dirty">{{ t.save }}</button><button type="button" :disabled="!dirty" @click="open(selected)">{{ t.cancel }}</button>
    </form>
    <form class="household-form" @submit.prevent="confirm"><h3>{{ t.actual }}</h3><p>{{ t.actualHint }}</p>
     <fieldset v-for="(item,index) in actual" :key="`${item.itemId??'new'}-${index}`" class="shopping-item"><legend>{{ t.items }} {{ index+1 }}</legend>
      <label>{{ t.ingredient }} <select v-model="item.ingredientId" @change="actualIngredient(item)"><option v-for="ingredient in ingredients" :key="ingredient.id" :value="ingredient.id">{{ itemName(ingredient.id) }}</option></select></label>
      <label>{{ t.actualQuantity }} <input v-model="item.quantity" inputmode="decimal" required></label><label>{{ t.unit }} <input v-model="item.unit" required></label>
      <label>{{ t.location }} <select v-model="item.location" required><option v-for="location in locations" :key="location.name" :value="location.name">{{ location.name }}</option></select></label>
      <label>{{ t.variant }} <select v-model="item.variantId"><option :value="null">{{ t.noVariant }}</option><option v-for="variant in variants.filter(v=>v.ingredientId===item.ingredientId&&v.mappingStatus==='confirmed')" :key="variant.id" :value="variant.id">{{ variant.packageQuantity }} {{ variant.packageUnit }}</option></select></label>
      <label><input v-model="item.unavailable" type="checkbox"> {{ t.unavailable }}</label><button v-if="item.itemId===null" type="button" @click="actual.splice(index,1)">{{ t.remove }}</button>
     </fieldset><button type="button" :disabled="!ingredients.length||!locations.length" @click="addUnexpected">{{ t.unexpected }}</button><button class="household-primary" type="submit" :disabled="busy||dirty||!actual.length||!!pendingConfirm">{{ t.confirm }}</button><button v-if="pendingConfirm" type="button" :disabled="busy" @click="retry">{{ t.retry }}</button><button v-if="pendingConfirm" type="button" :disabled="busy" @click="pendingConfirm=undefined">{{ t.discardPending }}</button>
    </form>
   </template>
   <section aria-labelledby="stock-exceptions-title"><h3 id="stock-exceptions-title">{{ t.exceptions }}</h3><label><input v-model="includeDeferred" type="checkbox" @change="loadExceptions"> {{ t.showDeferred }}</label><p v-if="!exceptions.length">{{ t.noExceptions }}</p>
    <form v-for="item in exceptions" :key="exceptionKey(item)" class="household-form" @submit.prevent="respond(item)"><h4>{{ itemName(item.ingredientId) }} · {{ item.location }}</h4><p>{{ t.current }}: {{ item.quantity }} {{ item.unit }} · {{ t.confidence }}: {{ confidenceLabel(item.confidence) }}<span v-if="item.status"> · {{ responseLabel(item.status) }}</span></p>
     <label>{{ t.response }} <select v-model="exceptionStatus[exceptionKey(item)]"><option value="sufficient">{{ t.sufficient }}</option><option value="low">{{ t.low }}</option><option value="empty">{{ t.emptyStatus }}</option><option value="exact">{{ t.exact }}</option><option value="skip">{{ t.skip }}</option><option value="postpone">{{ t.postpone }}</option></select></label>
     <label v-if="exceptionStatus[exceptionKey(item)]==='exact'">{{ t.quantity }} <input v-model="exceptionQuantity[exceptionKey(item)]" inputmode="decimal" required></label><button type="submit" :disabled="busy">{{ t.submitResponse }}</button>
    </form>
   </section>
   <section aria-labelledby="discover-title"><h3 id="discover-title">{{ t.discover }}</h3><p>{{ t.searchHint }}</p><form class="household-form" @submit.prevent="discover">
    <label>{{ t.search }} <input v-model.trim="query.q"></label><label>{{ t.portions }} <input v-model="query.portions" inputmode="decimal"></label><label>{{ t.maxMinutes }} <input v-model="query.maxMinutes" inputmode="numeric"></label><label>{{ t.equipment }} <input v-model.trim="query.equipment"></label><label>{{ t.cuisine }} <input v-model.trim="query.cuisine"></label><label>{{ t.mealType }} <select v-model="query.mealTypeId"><option value="">{{ t.allMeals }}</option><option v-for="type in mealTypes" :key="type.id" :value="type.id">{{ type.name }}</option></select></label><label>{{ feedbackMessages[locale].minRating }} <select v-model="query.minRating"><option value="">{{ feedbackMessages[locale].anyRating }}</option><option v-for="n in 5" :key="n" :value="String(n)">{{ n }}</option></select></label><label>{{ t.tolerance }} <input v-model="query.shoppingTolerance" inputmode="numeric"></label><label>{{ t.storage }} <input v-model.trim="query.storage"></label><button type="submit" :disabled="busy">{{ t.find }}</button>
   </form><ul v-if="discoveryWarnings.length" role="alert"><li v-for="(message,i) in discoveryWarnings" :key="i">{{ discoveryWarning(message) }}</li></ul><p v-if="results&&!results.length&&!discoveryWarnings.length">{{ t.none }}</p><ul v-if="results"><li v-for="result in results" :key="`${result.recipeId}-${result.version}`"><strong>{{ result.title }}</strong> · {{ t.score }} {{ result.score }}
    <p>{{ t.missing }}:</p><ul><li v-for="(missing,i) in result.missing" :key="i">{{ itemName(missing.ingredientId) }}: {{ missing.quantity || t.quantityUnknown }} {{ missing.unit }}</li></ul>
    <p v-if="result.availablePreparations.length">{{ t.available }}:</p><ul><li v-for="batch in result.availablePreparations" :key="batch.id">{{ batch.name }}: {{ batch.available }} {{ batch.unit }}</li></ul>
   </li></ul></section>
  </template>
 </section>
</template>

<style scoped>
.shopping-workspace { display:grid; gap:1.25rem; }
.shopping-workspace > section { border-top:1px solid var(--divider); padding-top:1.25rem; }
.shopping-lists { list-style:none; padding:0; display:grid; gap:.4rem; }
.shopping-lists li { display:flex; gap:.75rem; align-items:center; padding:.45rem; border:1px solid var(--divider); border-radius:.5rem; }
.shopping-item { display:grid; grid-template-columns:repeat(auto-fit,minmax(min(100%, 13rem),1fr)); gap:.8rem; padding:1rem; background:var(--canvas); }
.shopping-item > p { grid-column:1 / -1; margin:0; }
.shopping-item > label { display:grid; gap:.25rem; align-content:start; }
.shopping-item > label:has(input[type=checkbox]) { display:flex; align-items:center; min-height:44px; }
.shopping-item > label input[type=checkbox] { width:1.15rem; height:1.15rem; accent-color:var(--accent); }
.shopping-item > button { justify-self:start; align-self:end; }
.shopping-workspace > h2 { margin:0; }
@media (max-width: 600px) { .shopping-item { grid-template-columns:1fr; } }
</style>
