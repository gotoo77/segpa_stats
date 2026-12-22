const { test, expect } = require('@playwright/test');
const { readFile } = require('node:fs/promises');
const { resolve } = require('node:path');
const { pathToFileURL } = require('node:url');

for (const [label, url] of [
  ['React compilé','http://127.0.0.1:4173'],
  ['HTML portable','http://127.0.0.1:4174'],
]) {
  test(label + ' : déclaration autonome, validation, correction, aucun double compte', async ({ browser, page }) => {
    const errors = [];
    page.on('pageerror', e => errors.push(e.message));
    await page.goto(url);
    await expect(page.getByRole('heading',{name:'StatSEGPA',exact:true})).toBeVisible();
    await page.waitForFunction(()=>localStorage.getItem('statsegpa_sessions_v1')!==null);
    const exams = await page.evaluate(() => localStorage.getItem('statsegpa_sessions_v1'));
    await page.getByRole('button',{name:'Stat Cohortes',exact:true}).click();
    await expect(page.getByRole('heading',{name:'Stat Cohortes',exact:true})).toBeVisible();
    await page.getByLabel('Année de cohorte').fill('2020');
    await page.getByLabel("Date d'observation").fill('2020-07-01');
    await page.getByLabel(/Collèges attendus/).fill('COL-A;Collège fictif A\nCOL-B;Collège fictif B');
    await page.getByRole('button',{name:'Créer la campagne'}).click();
    await expect(page.locator('#coverage')).toContainText('0 / 2');
    await expect(page.locator('#cohort-kpis')).toContainText('N.R.');
    const configDownload = page.waitForEvent('download');
    await page.getByRole('row',{name:/Collège fictif A/}).getByRole('button').click();
    const config = await readFile(await (await configDownload).path());
    expect(config.toString()).not.toContain('Collège fictif B');
    const ctx = await browser.newContext({acceptDownloads:true});
    try {
      const colleague = await ctx.newPage();
      colleague.on('pageerror',e=>errors.push(e.message));
      const network = [];
      colleague.on('request',req=>{if(/^https?:/.test(req.url()))network.push(req.url());});
      await colleague.goto(pathToFileURL(resolve('StatSEGPA_Declaration.html')).href);
      await colleague.getByLabel('Configuration de votre collège (JSON)').setInputFiles({name:'configuration.json',mimeType:'application/json',buffer:config});
      await expect(colleague.getByLabel('Garçons')).toBeEnabled();
      await expect(colleague.getByRole('button',{name:'Exporter la déclaration (JSON)'})).toBeDisabled();
      await colleague.getByLabel('Garçons').fill('8');
      await colleague.getByLabel('Filles').fill('7');
      await colleague.getByLabel('Total confirmé').fill('12');
      await expect(colleague.getByRole('button',{name:'Exporter la déclaration (JSON)'})).toBeDisabled();
      await colleague.getByLabel('Total confirmé').fill('15');
      const declarationDownload=colleague.waitForEvent('download');
      await colleague.getByRole('button',{name:'Exporter la déclaration (JSON)'}).click();
      const contribution=await readFile(await (await declarationDownload).path());
      expect(JSON.parse(contribution.toString()).counts.total).toBe(15);
      const load=buffer=>page.getByLabel('Fichier de contribution (JSON)').setInputFiles({name:'contribution.json',mimeType:'application/json',buffer});
      await load(contribution);
      await expect(page.getByRole('button',{name:'Valider et intégrer'})).toBeVisible();
      await expect(page.locator('#coverage')).toContainText('0 / 2');
      await page.getByRole('button',{name:'Valider et intégrer'}).click();
      await expect(page.locator('#coverage')).toContainText('1 / 2');
      await expect(page.getByRole('row',{name:/Collège fictif A/})).toContainText('15');
      await load(contribution);
      await expect(page.locator('#cohort-message')).toContainText('Révision');
      await expect(page.getByRole('button',{name:'Valider et intégrer'})).toHaveCount(0);
      await page.reload();
      await page.getByRole('button',{name:'Stat Cohortes',exact:true}).click();
      await expect(page.locator('#coverage')).toContainText('1 / 2');
      const correctionDownload=page.waitForEvent('download');
      await page.getByRole('row',{name:/Collège fictif A/}).getByRole('button').click();
      const correctionConfig=await readFile(await (await correctionDownload).path());
      await colleague.getByLabel('Configuration de votre collège (JSON)').setInputFiles({name:'correction.json',mimeType:'application/json',buffer:correctionConfig});
      await expect(colleague.getByLabel('Garçons')).toBeEnabled();
      for(const field of ['Garçons','Filles','Total confirmé'])await colleague.getByLabel(field).fill('0');
      const revisedDownload=colleague.waitForEvent('download');
      await colleague.getByRole('button',{name:'Exporter la déclaration (JSON)'}).click();
      const revision=await readFile(await (await revisedDownload).path());
      const corrupt=JSON.parse(revision.toString());corrupt.counts.total=10;
      await load(Buffer.from(JSON.stringify(corrupt)));
      await expect(page.locator('#cohort-message')).toContainText('Garçons + filles');
      await expect(page.getByRole('row',{name:/Collège fictif A/})).toContainText('15');
      await load(revision);
      await page.getByRole('button',{name:'Valider et intégrer'}).click();
      await expect(page.getByRole('row',{name:/Collège fictif A/})).toContainText('r2');
      await expect(page.locator('#coverage')).toContainText('1 / 2');
      await expect(page.locator('#cohort-kpis').getByText('0',{exact:true})).toHaveCount(3);
      expect(network).toEqual([]);
      expect(await page.evaluate(()=>localStorage.getItem('statsegpa_sessions_v1'))).toBe(exams);
      await page.getByRole('button',{name:'Stat Examen',exact:true}).click();
      await expect(page.getByRole('heading',{name:'StatSEGPA',exact:true})).toBeVisible();
      expect(errors).toEqual([]);
    } finally { await ctx.close(); }
  });
}
