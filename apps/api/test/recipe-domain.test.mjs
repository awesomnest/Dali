import { test } from 'node:test';
import assert from 'node:assert/strict';
import { exportRecipe, findDuplicates, scaleRecipe, validateConcise, validateImport } from '../dist/recipes/domain.js';

const recipe = () => ({ title: 'Synthetic pasta', locale: 'en', source: 'manual', basePortions: '4',
  ingredients: [{ ingredientId: '00000000-0000-4000-8000-000000000001', quantity: '200', unit: 'g', qualityHint: 'durum', substitutions: ['synthetic-substitute'], scaling: { mode: 'linear' } },
    { ingredientId: '00000000-0000-4000-8000-000000000002', quantity: '1', unit: 'piece', scaling: { mode: 'nonlinear', note: 'to taste', overrideQuantity: '2' } }],
  instructions: { detailed: 'Cook for 20 minutes at 180°C.', concise: 'Cook for 20 minutes at 180°C.' },
  translations: { sk: { title: 'Cestoviny', instructions: { detailed: 'Varte 20 minút.', concise: 'Varte 20 minút.' } } },
  timing: { active: 20, total: 40, rest: null, ferment: null, marinade: null, defrost: null },
  equipment: ['pot'], yield: '4 portions', storage: 'chill', reheat: 'heat thoroughly', ratings: [{ private: 'secret feedback' }], history: ['secret history'] });

test('scaling uses exact quantities and leaves authoritative recipe untouched', () => {
  const data = recipe(); const before = structuredClone(data);
  const result = scaleRecipe(data, '2.5');
  assert.equal(result.ingredients[0].quantity, '125.000');
  assert.equal(result.ingredients[1].quantity, '2.000');
  assert.equal(result.basePortions, '2.5');
  assert.deepEqual(data, before);
  assert.throws(() => scaleRecipe({ ...data, ingredients: [] }, 'invalid'));
  assert.throws(() => scaleRecipe({ ...data, basePortions: '0' }, '2'));
});

test('concise instructions preserve explicit times, temperatures, and overnight directions', () => {
  assert.doesNotThrow(() => validateConcise('Stir gently and cook at 180°C for 20 minutes.', 'Cook at 180°C for 20 minutes.'));
  assert.throws(() => validateConcise('Cook at 180°C for 20 minutes.', 'Cook until ready.'));
  assert.throws(() => validateConcise('Refrigerate overnight.', 'Refrigerate.'));
});

test('malformed, hostile, and opaque imports remain inert in review', () => {
  for (const [source, provenance, payload] of [
    ['url', 'https://example.invalid/recipe', '{bad json'],
    ['photo', 'synthetic image', '<script>throw new Error(1)</script>'],
    ['document', 'synthetic document', { title: 'Dinner', ingredients: [{ quantity: 'one cup' }] }],
  ]) {
    const review = validateImport(payload, source, provenance);
    assert.ok(review.errors.length > 0);
    assert.equal(review.source, source);
    assert.match(review.duplicateKey, /^[a-f0-9]{64}$/);
  }
  assert.throws(() => validateImport('x', 'url', 'file:///etc/passwd'));
  assert.throws(() => validateImport('x'.repeat(1024 * 1024 + 1), 'document', 'synthetic'));
  assert.deepEqual(findDuplicates('  PASTA   sauce ', [{ id: 'a', title: 'pasta sauce' }, { id: 'b', title: 'rice' }]), ['a']);
});

test('exports use nested allowlists and do not expose private feedback', () => {
  const data = recipe(); data.instructions.secret = 'nested secret';
  data.ingredients[0].privateNote = 'private ingredient'; data.translations.sk.privateNote = 'private translation';
  for (const format of ['json', 'markdown']) {
    const exported = exportRecipe(data, format);
    for (const secret of ['secret feedback', 'secret history', 'nested secret', 'private ingredient', 'private translation']) {
      assert.equal(exported.includes(secret), false);
    }
    assert.match(exported, /Synthetic pasta/);
    assert.match(exported, /180°C/);
    assert.match(exported, /durum/);
    assert.match(exported, /synthetic-substitute/);
    assert.match(exported, /heat thoroughly/);
  }
  assert.throws(() => exportRecipe(data, 'html'));
});

test('collection and ingredient exports exclude unrelated private data', async () => {
  const { exportRecipeCollection, exportIngredients } = await import('../dist/recipes/domain.js');
  const ingredient = { id: 'synthetic', nameEn: 'Pasta', nameSk: 'Cestoviny', aliasesEn: [], aliasesSk: [], category: 'grain', canonicalUnit: 'g', shelfLife: '', seasonality: '', storage: '', substitutions: [], conversions: { pieceWeightGrams: { value: '10', uncertainty: '± 2', secret: 'private nested' }, hostile: { value: 'private field', uncertainty: '' } }, ratings: ['private rating'] };
  for (const format of ['json', 'markdown']) {
    const recipes = exportRecipeCollection([recipe(), recipe()], format);
    assert.ok(!recipes.includes('secret feedback'));
    assert.ok(!recipes.includes('secret history'));
    const ingredients = exportIngredients([ingredient], format);
    assert.match(ingredients, /Pasta/);
    assert.match(ingredients, /± 2/);
    assert.ok(!ingredients.includes('private rating'));
    assert.ok(!ingredients.includes('private nested'));
    assert.ok(!ingredients.includes('private field'));
  }
  assert.throws(() => exportIngredients([ingredient], 'html'));
  assert.throws(() => exportRecipeCollection([], 'html'));
});

test('export preserves optional discovery metadata without inventing legacy values', () => {
  const data=recipe(), mealTypeId='00000000-0000-4000-8000-000000000003';
  assert.equal('cuisine' in JSON.parse(exportRecipe(data,'json')),false);
  data.cuisine='Slovak'; data.mealTypeIds=[mealTypeId];
  const exported=JSON.parse(exportRecipe(data,'json'));
  assert.equal(exported.cuisine,'Slovak'); assert.deepEqual(exported.mealTypeIds,[mealTypeId]);
  assert.match(exportRecipe(data,'markdown'),/Cuisine: Slovak/);
  assert.deepEqual(validateImport(JSON.stringify(exported),'document','synthetic').payload.mealTypeIds,[mealTypeId]);
});
