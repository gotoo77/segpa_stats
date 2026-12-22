const {test,expect}=require('@playwright/test');
const {readFile}=require('node:fs/promises');
const {resolve}=require('node:path');
const {pathToFileURL}=require('node:url');
for(const [label,url] of [['React','http://127.0.0.1:4173'],['Portable','http://127.0.0.1:4174']]){
 test(label+' : P02-P04, même formulaire autonome et bilan longitudinal',async({browser,page})=>{
  test.setTimeout(120000);
  const errors=[];page.on('pageerror',e=>errors.push(e.message));
  await page.goto(url);await page.getByRole('button',{name:'Stat Cohortes',exact:true}).click();
  await page.getByLabel('Année de cohorte').fill('2020');await page.getByLabel("Date d'observation").fill('2020-06-30');
  await page.getByLabel(/Collèges attendus/).fill('A;Collège fictif A\nB;Collège fictif B');
  await page.getByRole('button',{name:'Créer la campagne'}).click();
  const ctx=await browser.newContext({acceptDownloads:true});
  try{
   const colleague=await ctx.newPage();colleague.on('pageerror',e=>errors.push(e.message));
   const network=[];colleague.on('request',req=>{if(/^https?:/.test(req.url()))network.push(req.url());});
   await colleague.goto(pathToFileURL(resolve('StatSEGPA_Declaration.html')).href);
   const area=page.locator('#study-creation');
   const newCampaign=async(kind,date,setup)=>{
    await area.locator('summary').click();await area.getByLabel('Famille de déclaration').selectOption(kind);
    if(date)await area.getByLabel('Date du jalon').fill(date);
    if(setup)await setup(area);
    await area.getByRole('button',{name:'Créer le jalon de suivi'}).click();
    await expect(page.locator('#coverage')).toContainText('0 / 2');
   };
   const value=(path,n)=>colleague.locator("input[data-path='"+JSON.stringify(path)+"']").fill(String(n));
   const exchange=async(kind,fill)=>{
    const event=page.waitForEvent('download');await page.locator('#cohort-rows tr').first().getByRole('button').click();
    const config=await readFile(await (await event).path());const parsed=JSON.parse(config.toString());expect(parsed.kind).toBe(kind);
    expect(config.toString()).not.toContain('Collège fictif B');
    await colleague.getByLabel('Configuration de votre collège (JSON)').setInputFiles({name:'config.json',mimeType:'application/json',buffer:config});
    await expect(colleague.locator('#identity')).toContainText('Collège fictif A');
    await expect(colleague.getByRole('button',{name:'Exporter la déclaration (JSON)'})).toBeDisabled();
    for(const input of await colleague.locator('input[data-path]').all())await input.fill('0');
    await fill();
    const exportButton=colleague.getByRole('button',{name:'Exporter la déclaration (JSON)'});
    await expect(exportButton).toBeEnabled();
    const dl=colleague.waitForEvent('download');await exportButton.click();
    const buffer=await readFile(await (await dl).path());
    const incoming=page.getByLabel('Fichier de contribution (JSON)');
    await incoming.setInputFiles({name:'incoming.json',mimeType:'application/json',buffer});
    await expect(page.getByRole('button',{name:'Valider et intégrer'})).toBeVisible();
    await page.getByRole('button',{name:'Valider et intégrer'}).click();
    await expect(page.locator('#coverage')).toContainText('1 / 2');
    return JSON.parse(buffer.toString());
   };
   await newCampaign('affectation','2020-07-01',async area=>{
    await area.getByLabel(/Catégories \(id/).fill('lp;LP synthétique;LP;CAP;formation;LP-X;CAP-X');
   });
   await exchange('affectation',async()=>{
    await value(['total','garcons'],4);await value(['total','total'],4);
    await expect(colleague.getByRole('button',{name:'Exporter la déclaration (JSON)'})).toBeDisabled();
    await value(['rows','lp','garcons'],4);await value(['rows','lp','total'],4);
   });
   await expect(page.locator('#study-report')).toContainText('LP synthétique');
   await newCampaign('situation','2020-11-30',async area=>{
    await area.getByLabel(/Catégories \(id/).fill('lp;LP synthétique;LP;CAP;formation;LP-X;CAP-X');
   });
   await exchange('situation',async()=>{
    await value(['total','garcons'],4);await value(['total','total'],4);await value(['rows','lp','garcons'],4);await value(['rows','lp','total'],4);
   });
   await newCampaign('decouverte','2020-06-30',async area=>{
    await area.getByLabel('Champ local 1').nth(0).fill('HAS');await area.getByLabel('Champ local 2').nth(0).fill('ERE');
    await area.getByLabel('Champ local 1').nth(1).fill('VDL');await area.getByLabel('Champ local 2').nth(1).fill('Habitat');
    await area.getByLabel(/Partenaires/).nth(0).fill('B;VDL,Habitat');
    await area.getByLabel(/Domaines \(id/).fill('hair;Coiffure;');
   });
   const discovery=await exchange('decouverte',async()=>{
    await value(['population'],8);
    await value(['measures','networkOffer','numerator'],2);await value(['measures','networkOffer','denominator'],8);
    await value(['measures','networkPractice','numerator'],2);await value(['measures','networkPractice','denominator'],8);
    await value(['measures','practiceMatch','numerator'],2);await value(['measures','practiceMatch','denominator'],8);
    await value(['measures','networkSpecific','numerator'],2);await value(['measures','networkSpecific','denominator'],8);
   });
   expect(discovery.counts.measures.networkSpecific.numerator).toBe(2);
   await expect(page.locator('#study-report').getByRole('row',{name:/Apport spécifique du réseau/})).toContainText('25 %');
   await newCampaign('diplomes','2022-06-30',async area=>{
    await area.getByLabel(/Catégories \(id/).fill('lp;LP synthétique;LP;CAP;formation;LP-X;CAP-X');
   });
   await exchange('diplomes',async()=>{
    await value(['rows','lp','present','garcons'],5);await value(['rows','lp','present','total'],5);
    await value(['rows','lp','admitted','garcons'],4);await value(['rows','lp','admitted','total'],4);
   });
   await expect(page.locator('#study-report')).toContainText('80 %');
   await expect(page.locator('#study-report')).toContainText('100 %');
   await newCampaign('parcours','2023-06-30');
   await exchange('parcours',async()=>{
    await value(['population'],8);await value(['measures','capUnique'],4);await value(['measures','capAwards'],5);await value(['measures','secondCap'],1);
   });
   await expect(page.locator('#study-report').getByRole('row',{name:/Nombre de CAP obtenus/})).toContainText('5');
   await page.reload();await page.getByRole('button',{name:'Stat Cohortes',exact:true}).click();
   await expect(page.locator('#choose-campaign')).toHaveValue('parcours-2020-2023-06-30');
   await expect(page.locator('#coverage')).toContainText('1 / 2');
   expect(network).toEqual([]);expect(errors).toEqual([]);
  }finally{await ctx.close();}
 });
}
