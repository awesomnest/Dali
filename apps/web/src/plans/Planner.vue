<script setup lang="ts">
import { computed, nextTick, ref } from 'vue';
import { RequestError } from '../auth';
import { catalogue, type Product } from '../catalogue/client';
import type { Member } from '../household';
import type { Locale } from '../i18n';
import { recipes, type Recipe } from '../recipes/client';
import { newId, plans, type Comment, type Conflict, type Meal, type MealType, type Mode, type Plan, type PlanData, type Recurrence } from './client';
import { planMessages } from './messages';

const props=defineProps<{locale:Locale;members:Member[]}>();
const t=computed(()=>planMessages[props.locale]);
const products=ref<Product[]>([]);
const entries=ref<Plan[]>([]), selected=ref<Plan>(), comments=ref<Comment[]>([]), conflicts=ref<Conflict[]>([]), recipeList=ref<Recipe[]>([]);
const mealTypes=ref<{revision:number;types:MealType[]}>({revision:0,types:[]});
const draft=ref<PlanData>(), editing=ref(false), busy=ref(false), feedback=ref<'saved'|'approval'|'conflict'|'error'>();
const useHouseholdShopping=ref(true);
const initialDraft=ref('');
const hasDraftChanges=computed(()=>!!draft.value && JSON.stringify(draft.value)!==initialDraft.value);
function canReplaceDraft(){return !hasDraftChanges.value || window.confirm(t.value.discardChanges);}
const comment=ref(''), dateInput=ref<HTMLInputElement>();
const modes:Mode[]=['scheduled','flexible','staples','disabled'];
const days=[{value:1,key:'monday'},{value:2,key:'tuesday'},{value:3,key:'wednesday'},{value:4,key:'thursday'},{value:5,key:'friday'},{value:6,key:'saturday'},{value:0,key:'sunday'}] as const;
const shoppingDays=days.map(day=>({...day,value:day.value||7}));
const clone=<T,>(v:T):T=>JSON.parse(JSON.stringify(v)) as T;
const dirty=computed(()=>!!selected.value && !!draft.value && JSON.stringify({...selected.value.data,recurrences:selected.value.data.recurrences??[],weeklyShoppingOverrides:selected.value.data.weeklyShoppingOverrides??[]})!==JSON.stringify(draft.value));
function localDate(date:Date) { return `${date.getFullYear()}-${String(date.getMonth()+1).padStart(2,'0')}-${String(date.getDate()).padStart(2,'0')}`; }
const today=localDate(new Date());
function period(item:Plan) { return item.data.endDate<today?t.value.prior:item.data.startDate>today?t.value.next:t.value.current; }
async function run(action:()=>Promise<void>) {busy.value=true;feedback.value=undefined;try {await action();}catch(e){feedback.value=e instanceof RequestError&&e.status===409?'conflict':'error';}finally{busy.value=false;}}
async function refreshList(){entries.value=await plans.list();}
async function load(){await run(async()=>{const [p,m,r,pr]=await Promise.all([plans.list(),plans.mealTypes(),recipes.list(),catalogue.products()]);entries.value=p;mealTypes.value=m;recipeList.value=r;products.value=pr;});}
async function select(item:Plan){if(!canReplaceDraft())return;await run(async()=>{const [p,c,k]=await Promise.all([plans.get(item.id),plans.comments(item.id),plans.conflicts(item.id)]);selected.value=p;draft.value=clone(p.data);draft.value.recurrences??=[];draft.value.weeklyShoppingOverrides??=[];initialDraft.value=JSON.stringify(draft.value);comments.value=c;conflicts.value=k.conflicts;editing.value=true;});}
async function create(){if(!canReplaceDraft())return;useHouseholdShopping.value=true;selected.value=undefined;comments.value=[];conflicts.value=[];const date=new Date();const end=new Date(date);end.setDate(end.getDate()+6);draft.value={startDate:localDate(date),endDate:localDate(end),mode:'scheduled',shoppingDays:[],weeklyShoppingOverrides:[],meals:[],recurrences:[]};initialDraft.value=JSON.stringify(draft.value);editing.value=true;await nextTick();dateInput.value?.focus();}
const activeMealTypes=computed(()=>mealTypes.value.types.filter(type=>type.mode==='scheduled'||type.mode==='flexible'));
function addMeal(){const type=activeMealTypes.value[0];if(!draft.value||!type)return;const flexible=draft.value.mode==='flexible'||type.mode==='flexible';draft.value.meals.push({id:newId(),mealTypeId:type.id,kind:flexible?'flexible':'scheduled',date:flexible?null:draft.value.startDate,recipeId:null,recipeVersion:null,portions:'1',note:''});}
function mealTypeChanged(meal:Meal){const type=mealTypes.value.types.find(item=>item.id===meal.mealTypeId);if(type?.mode==='flexible'){meal.kind='flexible';kindChanged(meal);}}
function mealTypeInactive(meal:Meal){const type=mealTypes.value.types.find(item=>item.id===meal.mealTypeId);return type?.mode==='disabled'||type?.mode==='staples';}
function moveMeal(index:number,delta:number){if(!draft.value)return;const next=index+delta;if(next<0||next>=draft.value.meals.length)return;const [item]=draft.value.meals.splice(index,1);draft.value.meals.splice(next,0,item);}
function recipeChanged(meal:Meal){const recipe=recipeList.value.find(r=>r.id===meal.recipeId);meal.recipeId=recipe?.id??null;meal.recipeVersion=recipe?.version??null;}
function kindChanged(meal:Meal){meal.date=meal.kind==='flexible'?null:draft.value?.startDate??today;meal.used=false;}
function usedChanged(meal:Meal){meal.date=meal.used?(draft.value?.startDate??today):null;}
function addRule(){if(!draft.value)return;draft.value.recurrences??=[];draft.value.recurrences.push({id:newId(),kind:draft.value.mode==='staples'?'purchase':'dish',targetId:'',mealTypeId:draft.value.mode==='staples'?null:(mealTypes.value.types.find(type=>type.mode!=='disabled')?.id??null),anchorDate:draft.value.startDate,intervalWeeks:1,weekdays:[],months:[],defaultPortions:'1',priority:'preferred',exceptions:[]});}
function changeRuleKind(rule:Recurrence){rule.targetId='';rule.mealTypeId=rule.kind==='purchase'?null:(mealTypes.value.types.find(type=>type.mode!=='disabled')?.id??null);if(rule.kind==='purchase')rule.confirmation='required';else delete rule.confirmation;}
function setMonths(rule:Recurrence,value:string){rule.months=value.split(',').map(s=>s.trim()).filter(Boolean).map(Number);}
function ensureAttendance(meal:Meal){meal.attendance??={memberIds:[],guests:[],eatingOut:false};}
function memberStatus(meal:Meal,id:string){return meal.attendance?.memberStatuses?.find(s=>s.memberId===id)?.status??'present';}
function setMemberStatus(meal:Meal,id:string,status:string){ensureAttendance(meal);const attendance=meal.attendance!;attendance.memberStatuses=(attendance.memberStatuses??[]).filter(s=>s.memberId!==id);if(status==='absent'||status==='eating_out')attendance.memberStatuses.push({memberId:id,status});}
function toggleMember(meal:Meal,id:string,checked:boolean){ensureAttendance(meal);const attendance=meal.attendance!;attendance.memberIds=attendance.memberIds.filter(memberId=>memberId!==id);attendance.memberStatuses=(attendance.memberStatuses??[]).filter(s=>s.memberId!==id);if(checked)attendance.memberIds.push(id);}
function attendanceTotal(meal:Meal){const a=meal.attendance;if(!a||a.eatingOut)return {people:0,portions:'0.00'};const selected=props.members.filter(m=>a.memberIds.includes(m.id)&&memberStatus(meal,m.id)==='present');const amounts=[...selected.map(m=>m.portionEquivalent),...a.guests.map(g=>g.portionEquivalent)];if(amounts.some(x=>!/^\d{1,4}([.,]\d{1,2})?$/.test(x)))return null;const cents=amounts.reduce((sum,x)=>{const [whole,fraction='']=x.replace(',','.').split('.');return sum+Number(whole)*100+Number(fraction.padEnd(2,'0'));},0);return {people:selected.length+a.guests.length,portions:`${Math.floor(cents/100)}.${String(cents%100).padStart(2,'0')}`};}
function addGuest(meal:Meal){ensureAttendance(meal);meal.attendance!.guests.push({name:'',portionEquivalent:'1'});}
async function save(){if(!draft.value)return;await run(async()=>{const data=clone(draft.value!);if(!selected.value && useHouseholdShopping.value)delete (data as Partial<PlanData>).shoppingDays;for(const meal of data.meals){meal.portions=meal.portions.replace(',','.');meal.attendance?.guests.forEach(g=>{g.portionEquivalent=g.portionEquivalent.replace(',','.');});}for(const rule of data.recurrences??[]){rule.defaultPortions=rule.defaultPortions.replace(',','.');for(const ex of rule.exceptions){if(!ex.portions)delete ex.portions;else ex.portions=ex.portions.replace(',','.');}}selected.value=selected.value?await plans.save(selected.value.id,selected.value.revision,data):await plans.create(data);draft.value=clone(selected.value.data);draft.value.recurrences??=[];draft.value.weeklyShoppingOverrides??=[];initialDraft.value=JSON.stringify(draft.value);await refreshList();conflicts.value=(await plans.conflicts(selected.value.id)).conflicts;feedback.value='saved';});}
async function approve(){if(!selected.value)return;await run(async()=>{selected.value=await plans.approve(selected.value!.id,selected.value!.revision);await refreshList();conflicts.value=(await plans.conflicts(selected.value.id)).conflicts;feedback.value='approval';});}
async function postComment(){if(!selected.value||!comment.value.trim())return;await run(async()=>{await plans.comment(selected.value!.id,comment.value.trim());comment.value='';comments.value=await plans.comments(selected.value!.id);});}
async function saveTypes(){await run(async()=>{mealTypes.value=await plans.saveMealTypes(mealTypes.value.revision,clone(mealTypes.value.types));feedback.value='saved';});}
void load();
</script>

<template>
  <section id="planner-panel" class="household-panel" :aria-label="t.title">
    <header class="feature-heading"><h2>{{ t.title }}</h2><button class="household-primary" type="button" :disabled="busy" @click="create">{{ t.newPlan }}</button></header>
    <p v-if="feedback" :role="feedback==='error'||feedback==='conflict'?'alert':'status'">{{ t[feedback] }}</p>
    <div v-if="feedback==='conflict' && selected"><button type="button" @click="select(selected)">{{ t.reload }}</button></div>
    <details class="feature-section"><summary>{{ t.types }}</summary>
      <div v-for="(type,i) in mealTypes.types" :key="type.id">
        <label>{{ t.typeName }} <input v-model.trim="type.name" :aria-label="`${t.typeName} ${i+1}`" maxlength="100"></label>
        <label>{{ t.mode }} <select v-model="type.mode" :aria-label="`${t.mode} ${i+1}`"><option v-for="mode in modes" :key="mode" :value="mode">{{ t[mode] }}</option></select></label>
        <button type="button" :aria-label="`${t.remove} ${type.name}`" @click="mealTypes.types.splice(i,1)">{{ t.remove }}</button>
      </div>
      <button type="button" @click="mealTypes.types.push({id:newId(),name:'',mode:'scheduled'})">{{ t.addType }}</button>
      <button type="button" :disabled="busy" @click="saveTypes">{{ t.saveTypes }}</button>
    </details>
    <section class="feature-section" :aria-label="t.title"><h3>{{ t.title }}</h3><p v-if="!entries.length">{{ t.noPlans }}</p>
      <ul class="feature-list"><li v-for="item in entries" :key="item.id"><div><strong>{{ item.data.startDate }} – {{ item.data.endDate }}</strong><p>{{ period(item) }} · {{ item.revision === item.approvedRevision ? t.approved : t.draft }} {{ item.revision }}</p></div><button type="button" :aria-pressed="selected?.id===item.id" :aria-label="`${t.select}: ${item.data.startDate} – ${item.data.endDate}`" @click="select(item)">{{ t.select }}</button></li></ul>
    </section>
    <form v-if="editing && draft" class="household-form feature-section" @submit.prevent="save"><header class="feature-heading"><h3>{{ selected ? `${selected.data.startDate} – ${selected.data.endDate}` : t.newPlan }}</h3><span v-if="selected">{{ selected.revision === selected.approvedRevision ? t.approved : t.draft }} {{ selected.revision }}</span></header><p v-if="hasDraftChanges" role="status">{{ t.unsaved }}</p>
      <label>{{ t.start }} <input ref="dateInput" v-model="draft.startDate" type="date" required></label>
      <label>{{ t.end }} <input v-model="draft.endDate" type="date" :min="draft.startDate" required></label>
      <label>{{ t.mode }} <select v-model="draft.mode"><option v-for="mode in modes" :key="mode" :value="mode">{{ t[mode] }}</option></select></label>
      <label v-if="!selected"><input v-model="useHouseholdShopping" type="checkbox">{{ t.useHouseholdShopping }}</label><fieldset v-if="selected || !useHouseholdShopping"><legend>{{ t.shopping }}</legend><label v-for="day in shoppingDays" :key="day.value"><input v-model="draft.shoppingDays" type="checkbox" :value="day.value">{{ t[day.key] }}</label></fieldset>
      <fieldset><legend>{{ t.weeklyShopping }}</legend><p>{{ t.shoppingOverrideHint }}</p><fieldset v-for="(override,i) in draft.weeklyShoppingOverrides" :key="i"><legend>{{ t.weeklyShopping }} {{ i+1 }}</legend><label>{{ t.weekStart }} <input v-model="override.weekStart" type="date" required></label><label v-for="day in shoppingDays" :key="day.value"><input v-model="override.shoppingDays" type="checkbox" :value="day.value">{{ t[day.key] }}</label><button type="button" @click="draft.weeklyShoppingOverrides?.splice(i,1)">{{ t.remove }}</button></fieldset><button type="button" @click="draft.weeklyShoppingOverrides?.push({weekStart:'',shoppingDays:[]})">{{ t.addShoppingOverride }}</button></fieldset>
      <p v-if="draft.mode==='disabled'">{{ t.disabledHint }}</p><p v-else-if="draft.mode==='staples'">{{ t.staplesHint }}</p><p v-else-if="draft.mode==='flexible'">{{ t.flexibleHint }}</p><p v-else>{{ t.scheduledHint }}</p><fieldset v-if="draft.mode!=='disabled' && draft.mode!=='staples'"><legend>{{ t.meals }}</legend><p>{{ t.notUsed }}</p>
        <div v-for="(meal,i) in draft.meals" :key="meal.id" class="household-card feature-card"><h4>{{ meal.date || t.flexible }} · {{ mealTypes.types.find(type=>type.id===meal.mealTypeId)?.name || t.mealType }}</h4>
          <label>{{ t.mealType }} <select v-model="meal.mealTypeId" :aria-label="`${t.mealType} ${i+1}`" required @change="mealTypeChanged(meal)"><option v-for="type in mealTypes.types" :key="type.id" :value="type.id" :disabled="type.mode==='disabled' || type.mode==='staples'">{{ type.name }} ({{ t[type.mode] }})</option></select></label><p v-if="mealTypeInactive(meal)">{{ t.inactiveType }}</p>
          <label>{{ t.kind }} <select v-model="meal.kind" :aria-label="`${t.kind} ${i+1}`" @change="kindChanged(meal)"><option value="scheduled">{{ t.scheduled }}</option><option value="flexible">{{ t.flexible }}</option></select></label>
          <label v-if="meal.kind==='flexible'"><input v-model="meal.used" type="checkbox" @change="usedChanged(meal)">{{ t.markUsed }}</label><label v-if="meal.kind==='scheduled' || meal.used">{{ t.date }} <input v-model="meal.date" type="date" :min="draft.startDate" :max="draft.endDate" required></label>
          <label>{{ t.recipe }} <select v-model="meal.recipeId" :aria-label="`${t.recipe} ${i+1}`" @change="recipeChanged(meal)"><option :value="null">{{ t.noRecipe }}</option><option v-for="recipe in recipeList" :key="recipe.id" :value="recipe.id">{{ recipe.data.translations?.[locale]?.title ?? recipe.data.title }}</option></select></label>
          <p v-if="meal.recipeVersion">{{ t.version }}: {{ meal.recipeVersion }}</p>
          <label>{{ t.portions }} <input v-model="meal.portions" inputmode="decimal" pattern="[0-9]+([.,][0-9]{1,6})?" required></label>
          <label>{{ t.note }} <input v-model="meal.note" maxlength="1000"></label>
          <button type="button" :disabled="i===0" :aria-label="`${t.up} ${i+1}`" @click="moveMeal(i,-1)">{{ t.up }}</button><button type="button" :disabled="i===draft.meals.length-1" :aria-label="`${t.down} ${i+1}`" @click="moveMeal(i,1)">{{ t.down }}</button><button type="button" :aria-label="`${t.remove} ${i+1}`" @click="draft.meals.splice(i,1)">{{ t.remove }}</button>
          <details @toggle="ensureAttendance(meal)"><summary>{{ t.attendance }}</summary><template v-if="meal.attendance"><label><input v-model="meal.attendance.eatingOut" type="checkbox">{{ t.eatingOut }}</label><fieldset><legend>{{ t.members }}</legend><div v-for="member in members" :key="member.id"><label><input type="checkbox" :checked="meal.attendance.memberIds.includes(member.id)" @change="toggleMember(meal,member.id,($event.target as HTMLInputElement).checked)">{{ member.name }}</label><label v-if="meal.attendance.memberIds.includes(member.id)">{{ member.name }}<select :value="memberStatus(meal,member.id)" @change="setMemberStatus(meal,member.id,($event.target as HTMLSelectElement).value)"><option value="present">{{ t.present }}</option><option value="absent">{{ t.absent }}</option><option value="eating_out">{{ t.memberEatingOut }}</option></select></label></div></fieldset><fieldset><legend>{{ t.guests }}</legend><div v-for="(guest,j) in meal.attendance.guests" :key="j"><label>{{ t.guestName }} <input v-model.trim="guest.name" required></label><label>{{ t.guestPortion }} <input v-model="guest.portionEquivalent" inputmode="decimal" required></label><button type="button" @click="meal.attendance.guests.splice(j,1)">{{ t.remove }}</button></div><button type="button" @click="addGuest(meal)">{{ t.addGuest }}</button></fieldset><p v-if="attendanceTotal(meal)">{{ t.attendanceTotal }}: {{ attendanceTotal(meal)?.people }} · {{ attendanceTotal(meal)?.portions }} {{ t.portions }}</p></template></details>
        </div><button type="button" :disabled="!activeMealTypes.length" @click="addMeal">{{ t.addMeal }}</button>
      </fieldset>
      <fieldset v-if="draft.mode!=='disabled'"><legend>{{ t.recurrences }}</legend><template v-for="(rule,i) in draft.recurrences" :key="rule.id"><div v-if="draft.mode!=='staples' || rule.kind==='purchase'" class="household-card">
        <label>{{ t.ruleKind }} <select v-model="rule.kind" :disabled="draft.mode==='staples'" @change="changeRuleKind(rule)"><option value="dish">{{ t.dish }}</option><option value="purchase">{{ t.purchase }}</option></select></label>
        <label>{{ t.target }} <select v-if="rule.kind==='dish'" v-model="rule.targetId" required><option value="">—</option><option v-for="recipe in recipeList" :key="recipe.id" :value="recipe.id">{{ recipe.data.translations?.[locale]?.title ?? recipe.data.title }}</option></select><select v-else v-model="rule.targetId" required><option value="">—</option><option v-for="product in products" :key="product.id" :value="product.id">{{ product.name }} · {{ product.brand }}</option></select></label>
        <label v-if="rule.kind==='dish'">{{ t.mealType }} <select v-model="rule.mealTypeId"><option :value="null">—</option><option v-for="type in mealTypes.types" :key="type.id" :value="type.id" :disabled="type.mode==='disabled'">{{ type.name }} ({{ t[type.mode] }})</option></select></label>
        <label>{{ t.anchor }} <input v-model="rule.anchorDate" type="date" required></label><label>{{ t.interval }} <input v-model.number="rule.intervalWeeks" type="number" min="1" max="52" required></label>
        <fieldset><legend>{{ t.weekdays }}</legend><label v-for="day in days" :key="day.value"><input v-model="rule.weekdays" type="checkbox" :value="day.value">{{ t[day.key] }}</label></fieldset>
        <label>{{ t.months }} <input :value="rule.months.join(', ')" @change="setMonths(rule,($event.target as HTMLInputElement).value)"></label><label>{{ t.portions }} <input v-model="rule.defaultPortions" inputmode="decimal" required></label>
        <label>{{ t.priority }} <select v-model="rule.priority"><option value="required">{{ t.required }}</option><option value="preferred">{{ t.preferred }}</option></select></label><label v-if="rule.kind==='purchase'">{{ t.purchaseConfirmation }} <select v-model="rule.confirmation"><option :value="undefined">{{ t.confirmRequired }}</option><option value="required">{{ t.confirmRequired }}</option><option value="optional">{{ t.confirmOptional }}</option></select></label><p v-if="rule.kind==='purchase'">{{ t.confirmHelp }}</p>
        <fieldset><legend>{{ t.exceptions }}</legend><div v-for="(exception,j) in rule.exceptions" :key="j"><label>{{ t.date }} <input v-model="exception.date" type="date" required></label><label><input v-model="exception.skip" type="checkbox">{{ t.skip }}</label><label v-if="!exception.skip">{{ t.override }} <input v-model="exception.portions" inputmode="decimal"></label><button type="button" @click="rule.exceptions.splice(j,1)">{{ t.remove }}</button></div><button type="button" @click="rule.exceptions.push({date:rule.anchorDate,skip:true})">{{ t.addException }}</button></fieldset>
        <button type="button" @click="draft.recurrences?.splice(i,1)">{{ t.remove }}</button>
      </div></template><button type="button" @click="addRule">{{ t.addRule }}</button></fieldset>
      <button class="household-primary" type="submit" :disabled="busy">{{ selected ? t.save : t.create }}</button>
    </form>
    <template v-if="selected">
      <section :aria-label="t.conflicts"><h3>{{ t.conflicts }}</h3><p v-if="!conflicts.length">{{ t.noConflicts }}</p><ul><li v-for="(item,i) in conflicts" :key="i">{{ item.severity }}: {{ item.message }}</li></ul></section>
      <p v-if="selected.needsRevalidation">{{ t.revalidation }}</p><p v-if="dirty" role="status">{{ t.unsaved }}</p>
      <button type="button" :disabled="busy || dirty" @click="approve">{{ t.approve }}</button>
      <section :aria-label="t.comments"><h3>{{ t.comments }}</h3><ul><li v-for="entry in comments" :key="entry.id">{{ entry.createdAt }} · {{ entry.actorId }}: {{ entry.text }}</li></ul><form @submit.prevent="postComment"><label>{{ t.comment }} <textarea v-model="comment" maxlength="2000" required /></label><button type="submit" :disabled="busy">{{ t.send }}</button></form></section>
      <section :aria-label="t.history"><h3>{{ t.history }}</h3><ul><li v-for="item in selected.history ?? []" :key="item.revision">{{ item.revision }} · {{ item.createdAt }} · {{ item.actorId }}</li></ul></section>
    </template>
  </section>
</template>

<style scoped>
.feature-heading { display:flex; flex-wrap:wrap; align-items:center; justify-content:space-between; gap:.75rem; }
.feature-section { border-top:1px solid var(--divider); padding-top:1rem; margin-top:1rem; }
.feature-section > summary { cursor:pointer; font-weight:600; padding:.5rem 0; }
.feature-list { list-style:none; padding:0; margin:.75rem 0; }
.feature-list li { display:flex; flex-wrap:wrap; gap:.75rem; justify-content:space-between; align-items:center; border-bottom:1px solid var(--divider); padding:.75rem 0; }
.feature-list p { margin:.25rem 0 0; }
.feature-card { border:1px solid var(--divider); border-radius:.5rem; padding:1rem; margin:.75rem 0; display:grid; gap:.75rem; }
.feature-card h4 { margin:0; }
</style>
