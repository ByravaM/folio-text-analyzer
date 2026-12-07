import { test, expect } from '@playwright/test';

const sizes = [[320,568],[360,800],[390,844],[540,720],[568,320],[760,1024],
  [761,580],[768,1024],[820,1180],[1024,768],[1280,720],[1440,900],[1920,1080]];

async function checkLayout(page, groups) {
  const issues = await page.evaluate(groups => {
    const issues = [];
    if (document.documentElement.scrollWidth > document.documentElement.clientWidth + 1) issues.push('Page overflows horizontally');
    for (const group of groups) {
      const rects = Array.from(document.querySelectorAll(group), el => el.getBoundingClientRect()).filter(r => r.width && r.height);
      for (const [i, a] of rects.entries()) {
        if (a.left < -1 || a.right > innerWidth + 1) issues.push(group + ' crosses viewport edge');
        for (const b of rects.slice(i+1)) {
          if (Math.min(a.right,b.right)-Math.max(a.left,b.left)>1 && Math.min(a.bottom,b.bottom)-Math.max(a.top,b.top)>1)
            issues.push(group + ' overlaps');
        }
      }
    }
    return issues;
  },groups);
  expect(issues, JSON.stringify(page.viewportSize())).toEqual([]);
}

test('workspace, sign-in, registration and history fit the viewport', async ({ page }) => {
  await page.goto('/');
  await expect(page.locator('.sources textarea')).toHaveCount(10);
  await page.evaluate(() => document.fonts.ready);
  for (const [width,height] of sizes) {
    await page.setViewportSize({width,height});
    await checkLayout(page, ['.brand,.bar nav,.account', '.account > *', '.bar nav button', '.hero > *', '.desk > *', '.entry-head > *', '.section-title > *']);
    await page.getByRole('button',{name:'Sign in',exact:true}).click();
    const dialog = page.getByRole('dialog');
    await expect(dialog).toBeVisible();
    await dialog.getByRole('button',{name:/Create an account/}).click();
    await expect(dialog.getByRole('heading',{name:'Create an account'})).toBeVisible();
    await checkLayout(page,['.dialog-head > *','dialog input,dialog .primary']);
    await dialog.getByRole('button',{name:/Already registered/}).click();
    await dialog.getByRole('button',{name:'Close'}).click();
    await page.getByRole('button',{name:'History',exact:true}).click();
    await expect(page.getByRole('heading',{name:'Saved analyses'})).toBeVisible();
    await checkLayout(page,['.hero > *','.bar nav button']);
    await page.getByRole('button',{name:'Workspace',exact:true}).click();
  }
});

test('interactive API documentation opens on narrow screens', async ({page})=>{
  await page.setViewportSize({width:320,height:568});
  await page.goto('/docs');
  await expect(page.locator('#swagger .opblock').first()).toBeVisible();
  await page.locator('#swagger .opblock-summary-control').first().click();
  await expect(page.locator('#swagger .opblock-body').first()).toBeVisible();
  await checkLayout(page,[]);
});

const samplePassages = ['gardening','painting','poetry','music','writing','dance','cooking','reading','repair','photography']
  .map(topic => ('The library held a workshop about ' + topic + '. Neighbors shared tools and encouraged learners to keep practicing at home. ').repeat(9).trim());

test('a fresh browser can analyze once and then requires sign-in', async ({ page }, info) => {
  test.skip(info.project.name !== 'chromium' || process.env.FOLIO_TEST_GUEST !== '1',
    'Runs once against the configured guest trial and analysis provider.');
  await page.setViewportSize({width:390,height:844});
  await page.goto('/');
  await page.locator('.analysis').getByRole('button',{name:'Run free analysis'}).click();
  await expect(page.locator('#passage-0')).toBeFocused();
  for (const [i, passage] of samplePassages.entries()) await page.locator('#passage-' + i).fill(passage);
  await page.locator('.end-action').click();
  const analysis = page.locator('.result p').first();
  await expect(analysis).toHaveText(/\S/,{timeout:60000});
  expect((await analysis.innerText()).trim().split(/\s+/).length).toBeLessThanOrEqual(100);
  await checkLayout(page,['.desk > *','.analysis > .result,.analysis > .primary']);

  const retry = await page.request.post('/api/submissions', { data: { passages: samplePassages } });
  expect(retry.status()).toBe(401);
  expect((await retry.json()).code).toBe('trial_used');
  expect((await page.request.get('/api/submissions')).status()).toBe(401);
  await page.reload();
  await expect(page.locator('#passage-0')).toBeDisabled();
  await page.getByRole('button',{name:'Sign in to analyze'}).click();
  await expect(page.getByRole('dialog')).toBeVisible();
});

test('sign in, submit ten passages, retrieve the analysis and sign out', async ({page}, info) => {
  test.skip(info.project.name !== 'chromium' || !process.env.FOLIO_TEST_EMAIL || !process.env.FOLIO_TEST_PASSWORD,
    'Runs once with a dedicated test account and the real analysis provider.');
  await page.setViewportSize({width:390,height:844});
  await page.goto('/');
  await page.getByRole('button',{name:'Sign in',exact:true}).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByLabel('Email').fill(process.env.FOLIO_TEST_EMAIL);
  await dialog.getByLabel('Password').fill(process.env.FOLIO_TEST_PASSWORD);
  await dialog.getByRole('button',{name:'Sign in',exact:true}).click();
  await expect(dialog).toBeHidden();
  await page.locator('.analysis .primary').click();
  await expect(page.locator('#passage-0')).toBeFocused();
  const passages = samplePassages;
  for (const [i, passage] of passages.entries()) await page.locator('#passage-' + i).fill(passage);
  await expect(page.locator('.progress-label')).toContainText('10 / 10');
  await page.locator('.end-action').click();
  const result = page.locator('.result p');
  await expect(result).toBeVisible({timeout:60000});
  const analysis = await result.innerText();
  expect(analysis.trim().split(/\s+/).length).toBeLessThanOrEqual(100);
  for (const [width,height] of sizes) {
    await page.setViewportSize({width,height});
    await checkLayout(page,['.desk > *','.bar nav button','.analysis > .primary,.analysis .result,.analysis .jump']);
  }
  await page.reload();
  await page.getByRole('button',{name:'History',exact:true}).click();
  const latest = page.locator('.history article').first();
  await expect(latest.locator(':scope > p')).toHaveText(analysis);
  await latest.locator('summary').click();
  await expect(latest.locator('details section p')).toHaveText(passages);
  for (const [width,height] of sizes) {
    await page.setViewportSize({width,height});
    await checkLayout(page,['.bar nav button','.history article details section']);
  }
  await page.getByRole('button',{name:'Sign out'}).click();
  await expect(page.locator('.history .empty')).toContainText('Sign in');
});
