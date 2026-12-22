const test=require('node:test');
const assert=require('node:assert/strict');
const api=import('../src/cohorts/contract.mjs');
const asOf='2030-10-01';
const colleges=[{id:'A',label:'Collège synthétique A'},{id:'B',label:'Collège synthétique B'}];
const triple=(g,f)=>({garcons:g,filles:f,total:g+f});
const category=(id,label,structure,formation,situation='formation')=>({id,label,structure,formation,situation,establishment:'NON_PRECISE',specialty:'NON_PRECISEE'});
const categories=[category('lp1','Destination A','LP','CAP'),category('cfa','Destination B','CFA','CAP')];
async function setup(kind,date,scope){
 const c=await api,origin=c.makeCampaign(2023,'2023-06-30',colleges),campaign=c.makeStudyCampaign(origin,kind,date,scope);
 let store=c.addCampaign(c.emptyStore(),origin,asOf);
 store=c.addCampaign(store,campaign,asOf);
 return {c,origin,campaign,store};
}
function cfg(f,college='A'){return f.c.configFor(f.store,f.campaign.campaignId,college,asOf);}
function submit(f,counts,college='A'){return f.c.makeContribution(cfg(f,college),counts,asOf);}
test('P02 : affectations exclusives, contrôle G/F et total, révision et référentiel immuable',async()=>{
 const f=await setup('affectation','2023-07-01',{categories});
 const counts={total:triple(5,3),rows:{lp1:triple(4,2),cfa:triple(1,1)}};
 const d=submit(f,counts);f.store=f.c.acceptContribution(f.store,d,asOf);
 assert.equal(f.c.summarizeStudy(f.store,f.campaign.campaignId,asOf).missing,1);
 assert.throws(()=>submit(f,{...counts,total:triple(5,4)}),/Somme/);
 assert.throws(()=>submit(f,{...counts,rows:{lp1:triple(4,2)}}),/champs/);
 const snapshot=JSON.stringify(f.store);assert.throws(()=>f.c.acceptContribution(f.store,d,asOf),/Révision/);
 const wrong=submit(f,counts);wrong.scope.categories[0].label='Modifié';
 assert.throws(()=>f.c.acceptContribution(f.store,wrong,asOf),/Référentiel/);assert.equal(JSON.stringify(f.store),snapshot);
 const corrected=submit(f,{total:triple(0,0),rows:{lp1:triple(0,0),cfa:triple(0,0)}});
 f.store=f.c.acceptContribution(f.store,corrected,asOf);
 assert.equal(f.c.summarizeStudy(f.store,f.campaign.campaignId,asOf).rows[0].contribution.counts.total.total,0);
 assert.equal(f.store.accepted.length,2);
 const later=f.c.makeStudyCampaign(f.origin,'situation','2023-11-30',{categories:[category('lp1','Renommé','LP','CAP'),category('ml','Mission locale','AUCUNE','AUCUNE','ML')]});
 f.store=f.c.addCampaign(f.store,later,asOf);
 assert.equal(f.store.campaigns[1].scope.categories[0].label,'Destination A');
 assert.deepEqual(f.c.validateStore(JSON.parse(JSON.stringify(f.store)),asOf),f.store);
});
test('P02 : absence dès septembre distincte des affectations; population P01 indépendante',async()=>{
 const f=await setup('affectation','2023-07-01',{categories});
 assert.throws(()=>f.c.makeStudyCampaign(f.origin,'affectation','2023-07-01',{categories:[category('abs','Absent','AUCUNE','AUCUNE','ABANDON_ENTREE')]}),/septembre/);
 const base=f.c.makeContribution(f.c.configFor(f.store,f.origin.campaignId,'A',asOf),triple(6,5),asOf);f.store=f.c.acceptContribution(f.store,base,asOf);
 f.store=f.c.acceptContribution(f.store,submit(f,{total:triple(5,3),rows:{lp1:triple(4,2),cfa:triple(1,1)}}),asOf);
 assert.match(f.c.summarizeStudy(f.store,f.campaign.campaignId,asOf).warnings[0],/différente/);
 assert.equal(f.c.summarize(f.store,f.origin.campaignId,asOf).totals.total,11);
 assert.throws(()=>f.c.addCampaign(f.store,{...f.campaign,colleges:[colleges[0]],campaignId:f.campaign.campaignId},asOf));
});
const domains=[{id:'hair',label:'Coiffure',fields:[]},{id:'building',label:'Construction',fields:['Habitat']}];
const offers={byCollege:[{collegeId:'A',offer:{local:['HAS','ERE'],partners:[{collegeId:'B',fields:['VDL','Habitat']}],domains}},{collegeId:'B',offer:{local:['VDL','Habitat'],partners:[],domains}}]};
function discovery(c,partner=true){
 const measures=Object.fromEntries(c.DISCOVERY_MEASURES.map(([id])=>[id,{numerator:0,denominator:20}]));
 Object.assign(measures,{
  localOffer:{numerator:12,denominator:20},localPractice:{numerator:14,denominator:20},
  networkOffer:{numerator:5,denominator:20},networkPractice:{numerator:10,denominator:20},
  practiceMatch:{numerator:10,denominator:20},networkSpecific:{numerator:5,denominator:20},
  immersionPractice:{numerator:8,denominator:20},immersionOutside:{numerator:4,denominator:8},
  immersionMatch:{numerator:4,denominator:8},outsideMatch:{numerator:3,denominator:20},
  stagePractice:{numerator:9,denominator:20},stageMatch:{numerator:7,denominator:9},
  globalMatch:{numerator:15,denominator:20}
 });
 if(!partner)for(const id of ['networkOffer','networkPractice','networkSpecific'])measures[id]={status:'na'};
 return {population:20,measures,immersionDays:12,stageEvents:11,domains:{hair:{immersion:4,stage:6},building:{immersion:6,stage:4}}};
}
test('P03 : champs accessibles distincts, réseau directionnel, configuration locale, domaines hors offre',async()=>{
 const f=await setup('decouverte','2023-06-30',offers),a=cfg(f),b=cfg(f,'B');
 assert.deepEqual(f.c.accessibleFields(a.scope),['HAS','ERE','VDL','Habitat']);
 assert.equal(f.c.domainOutsideOffer(a.scope,'building'),false);assert.equal(f.c.domainOutsideOffer(a.scope,'hair'),true);
 assert.deepEqual(f.c.accessibleFields(b.scope),['VDL','Habitat']);
 assert.equal(JSON.stringify(a).includes(colleges[1].label),false);assert.equal(Object.hasOwn(a.scope,'byCollege'),false);
 const counts=discovery(f.c);const d=submit(f,counts);
 assert.equal(f.c.ratio(d.counts.measures.networkSpecific.numerator,d.counts.measures.networkSpecific.denominator),.25);
 assert.equal(d.counts.measures.globalMatch.numerator,15); // Direct union, not the sum of overlapping margins.
 f.store=f.c.acceptContribution(f.store,d,asOf);
 const dB=submit(f,discovery(f.c,false),'B');f.store=f.c.acceptContribution(f.store,dB,asOf);
 assert.deepEqual(dB.counts.measures.networkPractice,{status:'na'});
 assert.equal(f.c.summarizeStudy(f.store,f.campaign.campaignId,asOf).complete,true);
});
test('P03 : incohérences, périmètres et événements détectés',async()=>{
 const f=await setup('decouverte','2023-06-30',offers);
 for(const mutate of [
  x=>x.measures.globalMatch.numerator=21,x=>delete x.measures.globalMatch,
  x=>x.measures.networkSpecific.numerator=11,x=>x.immersionDays=1,x=>x.domains.hair.stage=19,
  x=>x.measures.immersionOutside.denominator=9
 ]){const x=discovery(f.c);mutate(x);assert.throws(()=>submit(f,x));}
 assert.throws(()=>submit(f,discovery(f.c),'B'),/champs/);
 const bad=structuredClone(offers);bad.byCollege[0].offer.partners[0].fields=['Inconnu'];
 assert.throws(()=>f.c.makeStudyCampaign(f.origin,'decouverte','2023-06-30',bad),/absent/);
 assert.equal(f.c.ratio(0,0),null);
});
test('P04 : échéances nominales, dates futures et manquants distincts',async()=>{
 const cap=category('cap','CAP','LP','CAP'),bac=category('bac','Bac','LP','BAC_PRO');
 const f=await setup('diplomes','2025-06-30',{categories:[cap]});
 assert.equal(f.c.nominalExamDate(2023,'CAP'),'2025-06-30');
 assert.equal(f.c.nominalExamDate(2023,'BAC_PRO'),'2026-06-30');
 assert.throws(()=>f.c.makeStudyCampaign(f.origin,'diplomes','2025-06-30',{categories:[bac]}),/future/);
 assert.equal(f.c.summarizeStudy(f.store,f.campaign.campaignId,'2025-06-29').future,2);
 assert.equal(f.c.summarizeStudy(f.store,f.campaign.campaignId,'2025-07-01').missing,2);
 assert.throws(()=>f.c.makeContribution(cfg(f),{rows:{cap:{present:triple(2,3),admitted:triple(2,2)}}},'2025-06-29'),/future/);
 const d=submit(f,{rows:{cap:{present:triple(2,3),admitted:triple(2,2)}}});
 f.store=f.c.acceptContribution(f.store,d,asOf);
 assert.throws(()=>submit(f,{rows:{cap:{present:triple(2,3),admitted:triple(3,2)}}}),/Admis/);
 const r=d.counts.rows.cap;assert.equal(f.c.ratio(r.admitted.total,r.present.total),.8);assert.equal(f.c.ratio(r.admitted.total,4),1);assert.equal(f.c.ratio(5,4),1.25);
});
test('P04 : second CAP, événements et personnes non confondus; transitions déclarées',async()=>{
 const f=await setup('parcours','2027-06-30',{});
 const measures={capUnique:10,capAwards:13,bacUnique:4,secondCap:3,repeatCap:2,bridge:2,reorientation:4};
 const d=submit(f,{population:20,measures});f.store=f.c.acceptContribution(f.store,d,asOf);
 assert.equal(f.c.summarizeStudy(f.store,f.campaign.campaignId,asOf).rows[0].contribution.counts.measures.capUnique,10);
 assert.throws(()=>submit(f,{population:20,measures:{...measures,capAwards:9}}),/Nombre de CAP/);
 assert.throws(()=>submit(f,{population:20,measures:{...measures,secondCap:11}}),/Second CAP/);
 assert.throws(()=>submit(f,{population:20,measures:{...measures,repeatCap:21}}),/population/);
 assert.throws(()=>submit(f,{population:20,measures:{...measures,bacUnique:null}}),/entier/);
});
test('P04 : rapports sur périmètre commun uniquement, stock supérieur à 100 % admis',async()=>{
 const cap=category('cap','CAP','LP','CAP');
 const f=await setup('situation','2023-11-30',{categories:[cap]});
 const baseline=submit(f,{total:triple(2,2),rows:{cap:triple(2,2)}});
 f.store=f.c.acceptContribution(f.store,baseline,asOf);
 const exam=f.c.makeStudyCampaign(f.origin,'diplomes','2025-06-30',{categories:[cap]});
 f.store=f.c.addCampaign(f.store,exam,asOf);f.campaign=exam;
 f.store=f.c.acceptContribution(f.store,submit(f,{rows:{cap:{present:triple(3,2),admitted:triple(2,2)}}}),asOf);
 f.store=f.c.acceptContribution(f.store,submit(f,{rows:{cap:{present:triple(5,5),admitted:triple(5,5)}}},'B'),asOf);
 const {compareStudyStocks}=await import('../src/cohorts/study-manager.mjs');
 const summary=f.c.summarizeStudy(f.store,exam.campaignId,asOf);
 const line=compareStudyStocks(f.store,summary,[cap],x=>x.formation==='CAP',x=>x.admitted,'CAP','situation',x=>x.observationDate.startsWith('2023-11'),asOf);
 assert.equal(line[1],4);assert.equal(line[2],4);assert.match(line[4],/1\/2 collèges communs/);
 const stock=compareStudyStocks(f.store,summary,[cap],x=>x.formation==='CAP',x=>x.present,'CAP','situation',()=>true,asOf);
 assert.equal(stock[1],5);assert.equal(stock[2],4);assert.match(stock[3],/125/);
});
test('P04 : les mesures de parcours à échéance future ne sont pas des zéros',async()=>{
 const f=await setup('parcours','2025-06-30',{});
 const measures={capUnique:10,capAwards:11,bacUnique:{status:'future'},secondCap:0,repeatCap:0,bridge:0,reorientation:2};
 const d=submit(f,{population:20,measures});assert.deepEqual(d.counts.measures.bacUnique,{status:'future'});
 assert.throws(()=>submit(f,{population:20,measures:{...measures,bacUnique:0}}));
 f.store=f.c.acceptContribution(f.store,d,asOf);
 assert.equal(f.c.summarizeStudy(f.store,f.campaign.campaignId,asOf).rows[0].contribution.counts.measures.capUnique,10);
});
