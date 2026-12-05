import { test, expect } from '@playwright/test';

async function mock(page, role='ADULT') {
 await page.route('**/api/**', async route => {
  const path=new URL(route.request().url()).pathname;
  if(path==='/api/auth/me')return route.fulfill({json:{id:'adult',email:'synthetic@example.invalid',role,locale:'en'}});
  if(path==='/api/auth/csrf')return route.fulfill({json:{csrfToken:'test-token'}});
  if(path==='/api/household')return route.fulfill({json:{name:'Synthetic household'}});
  if(['/api/household/members','/api/household/accounts','/api/recipes','/api/recipes/imports','/api/catalogue/ingredients','/api/catalogue/products','/api/catalogue/variants','/api/plans','/api/shopping/lists'].includes(path))return route.fulfill({json:[]});
  if(path==='/api/plans/meal-types')return route.fulfill({json:{revision:1,types:[]}});
  if(path==='/api/recipes/view-preference')return route.fulfill({json:{view:'detailed'}});
  if(path==='/api/household/onboarding')return route.fulfill({json:{quick:{revision:1,steps:{},complete:false},comprehensive:{revision:1,steps:{},complete:false}}});
  if(path==='/api/household/settings')return route.fulfill({json:{household:{kitchen:{storage:[]}}}});
  if(path==='/api/shopping/exceptions')return route.fulfill({json:{items:[]}});
  throw new Error(`Unexpected request ${path}`);
 });
}
const base=process.env.E2E_BASE_URL ?? 'http://127.0.0.1:8080/';

test('deep links reload and browser history keep the selected workspace',async({page})=>{
 await mock(page); await page.goto(new URL('/shopping',base).toString());
 await expect(page.getByRole('region',{name:'Shopping and discovery'})).toBeVisible();
 await page.reload();await expect(page.getByRole('region',{name:'Shopping and discovery'})).toBeVisible();
 await page.getByRole('navigation',{name:'Primary navigation'}).getByRole('link',{name:'Recipes',exact:true}).click();
 await expect(page).toHaveURL(/\/recipes$/);await expect(page.getByRole('region',{name:'Recipes'})).toBeVisible();
 await page.goBack();await expect(page).toHaveURL(/\/shopping$/);await expect(page.getByRole('region',{name:'Shopping and discovery'})).toBeVisible();
 await page.goForward();await expect(page).toHaveURL(/\/recipes$/);
});

test('theme selection persists and system follows live OS changes',async({page})=>{
 await page.emulateMedia({colorScheme:'light'});await mock(page);await page.goto(new URL('/shopping',base).toString());
 await page.locator('header summary').click();const theme=page.locator('header').getByLabel('Theme');
 await theme.selectOption('dark');await expect(page.locator('html')).toHaveAttribute('data-theme','dark');
 await page.reload();await expect(page.locator('html')).toHaveAttribute('data-theme','dark');
 await page.locator('header summary').click();await theme.selectOption('system');await expect(page.locator('html')).toHaveAttribute('data-theme','light');
 await page.emulateMedia({colorScheme:'dark'});await expect(page.locator('html')).toHaveAttribute('data-theme','dark');
});

test('mobile More dialog confines focus and returns it on escape',async({page})=>{
 await page.setViewportSize({width:375,height:812});await mock(page);await page.goto(new URL('/shopping',base).toString());
 const more=page.getByRole('button',{name:'More',exact:true});await more.focus();await more.press('Enter');
 const dialog=page.getByRole('dialog',{name:'More pages'});await expect(dialog).toBeVisible();
 await expect.poll(()=>page.evaluate(()=>document.activeElement?.closest('dialog')!==null)).toBe(true);
 await page.keyboard.press('Escape');await expect(dialog).not.toBeVisible();await expect(more).toBeFocused();
});

test('direct admin connection route is not available to adults or children',async({page})=>{
 const paths=[];page.on('request',req=>paths.push(new URL(req.url()).pathname));await mock(page,'CHILD');
 await page.goto(new URL('/monet',base).toString());await expect(page.getByRole('navigation',{name:'Primary navigation'})).toHaveCount(0);
 expect(paths.some(path=>path.startsWith('/api/monet'))).toBe(false);
});

test('adult deep-link to MONET redirects without requesting admin APIs',async({page})=>{
 const paths=[];page.on('request',req=>paths.push(new URL(req.url()).pathname));await mock(page,'ADULT');
 await page.goto(new URL('/monet',base).toString());await expect(page).toHaveURL(/\/settings$/);
 expect(paths.some(path=>path.startsWith('/api/monet'))).toBe(false);
});
