<script setup lang="ts">
import { computed, onMounted, ref } from 'vue';
import type { Locale } from '../i18n';
import type { Member } from '../household';
import { recipes, type Recipe } from '../recipes/client';
import { feedbackApi, type CookAgain, type Details, type FeedbackRecord, type History, type Observation, type Pending } from './client';
import { feedbackMessages } from './messages';
const props=defineProps<{locale:Locale;userId:string;members:Member[]}>();
const t=computed(()=>feedbackMessages[props.locale]);
const pending=ref<Pending[]>([]), history=ref<History>({items:[],recipes:[]}), recipeList=ref<Recipe[]>([]), selected=ref<FeedbackRecord>(), busy=ref(false), message=ref<'saved'|'failed'>();
const enjoyment=ref<number|null>(null), again=ref<CookAgain|null>(null), revision=ref(0);
const blank=():Details=>({taste:null,cleanup:null,ease:null,fun:null,occasion:null,fridge:null,freezer:null,reheat:null,actualMinutes:null,modifications:null,comments:null,memberObservations:[]});
const details=ref<Details>(blank());
const initialFeedback=ref('');
const feedbackDraft=()=>JSON.stringify({enjoyment:enjoyment.value,again:again.value,details:details.value,later:later.value});
const hasDraftChanges=computed(()=>!!selected.value && feedbackDraft()!==initialFeedback.value);
const later=ref({storageMethod:'fridge',quality:null as number|null,comments:'',observedAt:''});
const reheatingKey=ref<string>();
const dimensions=['taste','cleanup','ease','fun','fridge','freezer','reheat'] as const;
const dimLabel=(key:typeof dimensions[number])=>t.value[key];
const recipeTitle=(id:string)=>{const r=recipeList.value.find(x=>x.id===id);return r?.data.translations[props.locale]?.title||r?.data.title||id;};
const memberName=(id:string)=>props.members.find(m=>m.id===id)?.name??id;
const absent=(id:string)=>selected.value?.participation.some(p=>p.memberId===id&&(p.status==='absent'||p.status==='eating_out'))??false;
const recordDate=(value:string)=>new Date(value).toLocaleString(props.locale==='sk'?'sk-SK':'en-GB');
async function refresh(){const [p,h,r]=await Promise.all([feedbackApi.pending(),feedbackApi.history(),recipes.list()]);pending.value=p;history.value=h;recipeList.value=r;}
async function run(action:()=>Promise<void>){busy.value=true;message.value=undefined;try{await action();}catch{message.value='failed';}finally{busy.value=false;}}
onMounted(()=>run(refresh));
function initialize(record:FeedbackRecord){const mine=record.feedback.find(x=>x.actorId===props.userId);revision.value=mine?.revision??0;enjoyment.value=mine?.quick.enjoyment??null;again.value=mine?.quick.cookAgain??null;const data=mine?.details;details.value={...blank(),...data,memberObservations:props.members.map(member=>{const old=data?.memberObservations?.find(x=>x.memberId===member.id);return old?{...old}:{memberId:member.id,state:absent(member.id)?'not_applicable':'unanswered',acceptance:null,amount:null};})};initialFeedback.value=feedbackDraft();}
async function open(id:string){if(hasDraftChanges.value && !window.confirm(t.value.discardChanges))return;await run(async()=>{selected.value=await feedbackApi.get(id);initialize(selected.value);});}
function changeObservation(o:Observation){if(o.state!=='observed'){o.acceptance=null;o.amount=null;}}
async function save(){if(!selected.value||enjoyment.value===null||again.value===null)return;await run(async()=>{const id=selected.value!.executionId;await feedbackApi.save(id,{revision:revision.value,quick:{enjoyment:enjoyment.value!,cookAgain:again.value!},details:{...details.value,actualMinutes:typeof details.value.actualMinutes === 'number' ? details.value.actualMinutes : null}});selected.value=await feedbackApi.get(id);initialize(selected.value);await refresh();message.value='saved';});}
async function addReheat(){if(!selected.value||!later.value.observedAt)return;await run(async()=>{const id=selected.value!.executionId;reheatingKey.value ??= crypto.randomUUID();await feedbackApi.reheat(id,{...later.value,observedAt:new Date(later.value.observedAt).toISOString(),idempotencyKey:reheatingKey.value});reheatingKey.value=undefined;selected.value=await feedbackApi.get(id);later.value={storageMethod:'fridge',quality:null,comments:'',observedAt:''};initialFeedback.value=feedbackDraft();message.value='saved';});}
</script>
<template>
 <section id="feedback-panel" class="household-panel" aria-labelledby="feedback-title">
  <h2 id="feedback-title">{{ t.title }}</h2>
  <p v-if="message==='saved'" role="status">{{ t.saved }}</p><p v-else-if="message==='failed'" class="error" role="alert">{{ t.failed }}</p>
  <section class="feature-section"><h3>{{ t.pending }}</h3><p v-if="!pending.length">{{ t.none }}</p>
  <ul v-else class="feature-list"><li v-for="entry in pending" :key="entry.executionId">{{ recipeTitle(entry.recipeId) }} · {{ recordDate(entry.occurredAt) }} · {{ entry.householdPending?t.householdPending:t.done }}<span v-if="entry.myPending"> · {{ t.myPending }}</span> <button type="button" :disabled="busy" @click="open(entry.executionId)">{{ t.select }}</button></li></ul>
  </section><section class="feature-section"><h3>{{ t.history }}</h3><p v-if="!history.items.length">{{ t.historyEmpty }}</p>
  <ul v-else class="feature-list"><li v-for="entry in history.items" :key="entry.executionId">{{ recipeTitle(entry.recipeId) }} · {{ entry.localDate ? `${t.localDate}: ${entry.localDate}` : t.localDateUnknown }} · {{ recordDate(entry.occurredAt) }} · {{ t.version }} {{ entry.recipeVersion }} · {{ t.ratings }}: {{ entry.ratings.length }} <span v-if="entry.corrected"> · {{ t.corrected }}</span><span v-if="entry.favourite"> · {{ t.favourite }}</span><span v-if="entry.rejected"> · {{ t.rejected }}</span><ul><li v-for="rating in entry.ratings" :key="rating.actorId">{{ rating.enjoyment }}/5 · {{ t.taste }}: {{ rating.details.taste ?? t.unanswered }} · {{ t.cleanup }}: {{ rating.details.cleanup ?? t.unanswered }}</li></ul><span v-for="person in entry.participation" :key="person.memberId">{{ memberName(person.memberId) }}: {{ t.participation[person.status] ?? person.status }} · </span><button type="button" :disabled="busy" @click="open(entry.executionId)">{{ t.select }}</button></li></ul>
  </section><div v-if="selected" class="feature-section">
   <h3>{{ recipeTitle(selected.recipeId) }} · {{ t.version }} {{ selected.recipeVersion }}</h3><p>{{ recordDate(selected.occurredAt) }} <span v-if="selected.corrected">· {{ t.corrected }}</span></p>
   <p v-if="hasDraftChanges" role="status">{{ t.unsavedChanges }}</p><form v-if="!selected.corrected" class="household-form" @submit.prevent="save">
    <fieldset><legend>{{ t.quick }}</legend><label>{{ t.enjoyment }} <select v-model="enjoyment" required><option :value="null">{{ t.choose }}</option><option v-for="n in 5" :key="n" :value="n">{{ n }}</option></select></label>
    <label>{{ t.again }} <select v-model="again" required><option :value="null">{{ t.choose }}</option><option value="yes">{{ t.yes }}</option><option value="modified">{{ t.modified }}</option><option value="no">{{ t.no }}</option></select></label></fieldset>
    <details><summary>{{ t.details }}</summary><div v-for="key in dimensions" :key="key"><label>{{ dimLabel(key) }} <select v-model="details[key]"><option :value="null">{{ t.rating }}</option><option v-for="n in 5" :key="n" :value="n">{{ n }}</option></select></label></div>
     <label>{{ t.occasion }} <select v-model="details.occasion"><option :value="null">{{ t.unknown }}</option><option value="weekday">{{ t.weekday }}</option><option value="weekend">{{ t.weekend }}</option></select></label>
     <label>{{ t.minutes }} <input v-model.number="details.actualMinutes" type="number" min="0" max="10080"></label><label>{{ t.modifications }} <textarea v-model="details.modifications" maxlength="4000"></textarea></label><label>{{ t.comments }} <textarea v-model="details.comments" maxlength="4000"></textarea></label>
     <h4>{{ t.members }}</h4><p>{{ t.observeHelp }}</p><fieldset v-for="observation in details.memberObservations" :key="observation.memberId"><legend>{{ memberName(observation.memberId) }}</legend><label>{{ t.state }} <select v-model="observation.state" @change="changeObservation(observation)"><option value="unanswered">{{ t.unanswered }}</option><option value="not_applicable">{{ t.notApplicable }}</option><option v-if="!absent(observation.memberId)" value="observed">{{ t.observed }}</option></select></label><template v-if="observation.state==='observed'"><label>{{ t.acceptance }} <select v-model="observation.acceptance"><option :value="null">{{ t.unanswered }}</option><option value="accepted">{{ t.accepted }}</option><option value="partial">{{ t.partial }}</option><option value="rejected">{{ t.rejected }}</option></select></label><label>{{ t.amount }} <input v-model="observation.amount" inputmode="decimal" pattern="(?:0|[1-9][0-9]*)(?:\.[0-9]{1,6})?"></label></template></fieldset>
    </details><button class="household-primary" type="submit" :disabled="busy">{{ busy?t.saving:t.save }}</button>
   </form>
   <h4>{{ t.otherFeedback }}</h4><ul><li v-for="entry in selected.feedback" :key="entry.actorId">{{ entry.actorId }}: {{ entry.quick.enjoyment }}/5 · {{ t[entry.quick.cookAgain] }}</li></ul>
   <h4>{{ t.later }}</h4><ul><li v-for="(entry,index) in selected.reheatings" :key="index">{{ recordDate(entry.observedAt) }} · {{ entry.storageMethod }} · {{ entry.quality??t.noRating }} <span v-if="entry.comments">· {{ entry.comments }}</span></li></ul>
   <form v-if="!selected.corrected" class="household-form" @submit.prevent="addReheat"><label>{{ t.storage }} <select v-model="later.storageMethod"><option value="fridge">{{ t.fridge }}</option><option value="freezer">{{ t.freezer }}</option><option value="other">{{ t.other }}</option></select></label><label>{{ t.quality }} <select v-model="later.quality"><option :value="null">{{ t.unanswered }}</option><option v-for="n in 5" :key="n" :value="n">{{ n }}</option></select></label><label>{{ t.when }} <input v-model="later.observedAt" type="datetime-local" required></label><label>{{ t.comments }} <textarea v-model="later.comments" maxlength="4000"></textarea></label><button type="submit" :disabled="busy">{{ t.add }}</button></form>
  </div>
 </section>
</template>

<style scoped>
.feature-section { border-top:1px solid var(--divider); padding-top:1rem; margin-top:1rem; }
.feature-list { list-style:none; padding:0; margin:.75rem 0; }
.feature-list > li { border-bottom:1px solid var(--divider); padding:.75rem 0; line-height:1.6; }
.feature-list button { margin:.25rem; }
</style>
