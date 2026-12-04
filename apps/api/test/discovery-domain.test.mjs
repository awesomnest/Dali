import { test } from 'node:test';
import assert from 'node:assert/strict';
import { discoverRecipes } from '../dist/shopping/discovery-domain.js';
import { checkStorageRecommendation } from '../dist/settings/domain.js';
const id='11111111-1111-4111-8111-111111111111',ingredientId='22222222-2222-4222-8222-222222222222';
const recipe={id,version:1,favourite:false,data:{title:'Pasta',locale:'en',source:'',basePortions:'4',ingredients:[{ingredientId,quantity:'400',unit:'g',scaling:{mode:'linear'}}],instructions:{detailed:'Cook',concise:'Cook'},translations:{sk:{title:'Cestoviny',instructions:{detailed:'Variť',concise:'Variť'}}},timing:{total:30,active:5,rest:null,ferment:null,marinade:null,defrost:null},equipment:['pot'],yield:'',storage:'freezer'}};
test('discovery scales portions and explains exact missing quantity without assuming uncertain stock',()=>{
 const result=discoverRecipes([recipe],[{ingredientId,unit:'kg',quantity:'0.3',confidence:'exact'},{ingredientId,unit:'g',quantity:'100',confidence:'estimated'}],[],{locale:'sk',portions:'6'});
 assert.equal(result[0].title,'Cestoviny');assert.deepEqual(result[0].missing,[{ingredientId,quantity:'300',unit:'g'}]);assert.equal(result[0].rating,null);assert.equal(result[0].cuisine,null);
 assert.equal(discoverRecipes([recipe],[],[],{locale:'en',shoppingTolerance:0}).length,0);
});
test('discovery applies time, equipment and unknown metadata filters offline',()=>{
 assert.equal(discoverRecipes([recipe],[],[],{locale:'en',q:'past',maxMinutes:30,equipment:'pot'}).length,1);
 assert.equal(discoverRecipes([recipe],[],[],{locale:'en',maxMinutes:29}).length,0);
 assert.equal(discoverRecipes([recipe],[],[],{locale:'en',q:'cestoviny',ingredientMatches:[ingredientId]}).length,1);
 assert.equal(discoverRecipes([recipe],[],[],{locale:'en',cuisine:'Italian'}).length,0);
 assert.equal(discoverRecipes([recipe],[],[],{locale:'en',minRating:3}).length,0);
});
test('full freezer needs approval for freezing recommendation',()=>{
 const kitchen={equipment:[],skill:'',activeMinutes:null,totalMinutes:null,storage:[{name:'Main',type:'freezer',capacity:'',fullness:'full',temperature:'',seasonalNotes:'',limitations:'',preferredCategories:[]}]};
 assert.equal(checkStorageRecommendation(kitchen,{kind:'freezing',storageName:'Main'}),'approval-required');
});
