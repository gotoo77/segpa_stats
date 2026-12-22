// Contract P01: observed exit population by origin college, one campaign per cohort.
export const VERSION = 1;
export const KIND = 'sortie-segpa';
export const FILE_LIMIT = 64 * 1024;
export const BACKUP_LIMIT = 2 * 1024 * 1024;
const MAX_COUNT = 100000;
const MAX_COLLEGES = 500;
const MAX_CAMPAIGNS = 100;
const MAX_RECORDS = 10000;
function check(condition, message) { if (!condition) throw new Error(message); }
function object(v, fields, label) {
  check(v !== null && typeof v === 'object' && !Array.isArray(v), label + ' invalide.');
  check(Object.keys(v).length === fields.length && fields.every(k => Object.hasOwn(v, k)), label + ' : champs absents ou inconnus.');
}
function integer(v, min, max, label) {
  check(Number.isSafeInteger(v) && v >= min && v <= max, label + ' : entier entre ' + min + ' et ' + max + ' attendu.');
}
function string(v, pattern, label) { check(typeof v === 'string' && pattern.test(v), label + ' invalide.'); }
function date(v, label) {
  string(v, /^\d{4}-\d{2}-\d{2}$/, label);
  const t = new Date(v + 'T00:00:00.000Z');
  check(!Number.isNaN(t.getTime()) && t.toISOString().slice(0, 10) === v, label + ' invalide.');
}
export function localToday(now = new Date()) {
  return String(now.getFullYear()) + '-' + String(now.getMonth() + 1).padStart(2, '0') + '-' + String(now.getDate()).padStart(2, '0');
}
function college(c) {
  object(c, ['id', 'label'], 'Collège');
  string(c.id, /^[A-Za-z0-9][A-Za-z0-9_.-]{0,39}$/, 'Identifiant collège');
  check(typeof c.label === 'string' && c.label.trim() === c.label && c.label.length >= 1 && c.label.length <= 120 && !/[\x00-\x1f\x7f]/.test(c.label), 'Nom du collège invalide.');
}
function metadata(v) {
  check(v.version === VERSION && v.kind === KIND, 'Version ou type de déclaration incompatible.');
  integer(v.year, 2000, 2099, 'Année de cohorte');
  check(v.campaignId === KIND + '-' + v.year, 'Identifiant campagne incompatible.');
  date(v.observationDate, 'Date de sortie');
  check(v.observationDate.slice(0, 4) === String(v.year), 'Date de sortie hors année de cohorte.');
}
export function validateCampaign(c) {
  if(c && c.kind !== KIND) return validateStudyCampaign(c);
  object(c, ['version','kind','campaignId','year','observationDate','colleges'], 'Campagne');
  metadata(c);
  check(Array.isArray(c.colleges) && c.colleges.length > 0 && c.colleges.length <= MAX_COLLEGES, 'Liste des collèges attendus invalide.');
  const ids = new Set();
  for (const v of c.colleges) { college(v); check(!ids.has(v.id), 'Identifiant collège en double : ' + v.id); ids.add(v.id); }
  return c;
}
export function makeCampaign(year, observationDate, roster) {
  return validateCampaign({ version: VERSION, kind: KIND, campaignId: KIND + '-' + year, year, observationDate, colleges: roster });
}
export function validateConfig(v) {
  if(v && v.kind !== KIND) return validateStudyConfig(v);
  object(v, ['version','kind','campaignId','year','observationDate','college','revision'], 'Configuration');
  metadata(v); college(v.college); integer(v.revision,1,10000,'Révision');
  return v;
}
function validateCounts(v) {
  object(v, ['garcons','filles','total'], 'Effectifs');
  integer(v.garcons,0,MAX_COUNT,'Garçons');
  integer(v.filles,0,MAX_COUNT,'Filles');
  integer(v.total,0,MAX_COUNT,'Total');
  check(v.garcons + v.filles === v.total, 'Garçons + filles doit être égal au total.');
}
export function validateContribution(v, asOf = localToday()) {
  if(v && v.kind !== KIND) return validateStudyContribution(v,asOf);
  object(v, ['version','kind','campaignId','year','observationDate','college','revision','declaredOn','counts'], 'Contribution');
  const { declaredOn, counts, ...cfg } = v;
  validateConfig(cfg);
  date(asOf, 'Date de contrôle'); date(declaredOn, 'Date de déclaration');
  check(cfg.observationDate <= asOf, 'Échéance future : aucune observation réelle ne peut être déclarée.');
  check(declaredOn >= cfg.observationDate && declaredOn <= asOf, 'Date de déclaration incohérente.');
  validateCounts(counts);
  return v;
}
export function makeContribution(config, counts, asOf = localToday()) {
  validateConfig(config);
  return validateContribution({ ...config, declaredOn: asOf, counts }, asOf);
}
export function parseJson(text, limit = FILE_LIMIT) {
  check(typeof text === 'string' && new TextEncoder().encode(text).length <= limit, 'Fichier trop volumineux.');
  try { return JSON.parse(text); } catch { throw new Error('Fichier JSON illisible.'); }
}
export function emptyStore() { return { version:VERSION, campaigns:[], accepted:[] }; }
function latest(store, campaignId, collegeId) {
  return store.accepted.filter(x => x.campaignId === campaignId && x.college.id === collegeId).reduce((a,b) => !a || b.revision > a.revision ? b : a, null);
}
function match(store, v) {
  const c = store.campaigns.find(x => x.campaignId === v.campaignId);
  check(c && c.year === v.year && c.observationDate === v.observationDate, 'Campagne inconnue ou date différente.');
  const co = c.colleges.find(x => x.id === v.college.id);
  check(co && co.label === v.college.label, 'Collège non attendu ou libellé différent.');
  check(c.kind===v.kind && c.version===v.version,'Type de campagne incompatible.');
  if(c.kind !== KIND) check(sameData(v.scope,scopeFor(c,co.id)), 'Référentiel de campagne différent.');
  return c;
}
export function validateStore(store, asOf = localToday()) {
  object(store, ['version','campaigns','accepted'], 'Sauvegarde cohortes');
  check(store.version === VERSION, 'Version de sauvegarde incompatible.');
  check(Array.isArray(store.campaigns) && Array.isArray(store.accepted) && store.campaigns.length <= MAX_CAMPAIGNS && store.accepted.length <= MAX_RECORDS, 'Sauvegarde trop volumineuse ou mal formée.');
  const ids = new Set();
  for (const c of store.campaigns) { validateCampaign(c); check(!ids.has(c.campaignId), 'Campagne en double.'); ids.add(c.campaignId); }
  for(const c of store.campaigns.filter(x=>x.kind!==KIND)) {
    const origin=store.campaigns.find(x=>x.kind===KIND&&x.year===c.year);
    check(origin && sameData(origin.colleges,c.colleges), 'La liste des collèges doit correspondre à la cohorte d’origine.');
    check(c.observationDate>=origin.observationDate,'Jalon antérieur à la sortie de cohorte.');
  }
  const revisions = new Map();
  for (const v of store.accepted) {
    validateContribution(v,asOf); match(store,v);
    const key = v.campaignId + ':' + v.college.id;
    const prev = revisions.get(key) || 0;
    check(v.revision === prev+1, 'Historique des révisions incohérent.');
    revisions.set(key,v.revision);
  }
  return store;
}
export function addCampaign(store, c, asOf = localToday()) {
  validateStore(store,asOf); validateCampaign(c);
  check(!store.campaigns.some(x => x.campaignId === c.campaignId), 'Une campagne existe déjà pour cette cohorte et ce jalon.');
  return validateStore({...store,campaigns:[...store.campaigns,structuredClone(c)]},asOf);
}
export function configFor(store, campaignId, collegeId, asOf = localToday()) {
  validateStore(store,asOf);
  const c = store.campaigns.find(x=>x.campaignId===campaignId);
  check(c, 'Campagne inconnue.');
  const co = c.colleges.find(x=>x.id===collegeId);
  check(co, 'Collège non attendu.');
  const old = latest(store,campaignId,collegeId);
  if(c.kind !== KIND) return validateStudyConfig({version:c.version,kind:c.kind,campaignId:c.campaignId,year:c.year,observationDate:c.observationDate,college:{...co},revision:old ? old.revision+1 : 1,scope:scopeFor(c,co.id)});
  const { colleges, ...meta } = c;
  return validateConfig({...meta,college:{...co},revision:old ? old.revision+1 : 1});
}
export function previewContribution(store, v, asOf = localToday()) {
  validateStore(store,asOf);
  validateContribution(v,asOf); match(store,v);
  const old = latest(store,v.campaignId,v.college.id);
  check(v.revision === (old ? old.revision+1 : 1), 'Révision déjà intégrée ou inattendue. Demandez une nouvelle configuration.');
  return { previous:old, incoming:v };
}
export function acceptContribution(store, v, asOf = localToday()) {
  previewContribution(store,v,asOf);
  const next = {...store,accepted:[...store.accepted,structuredClone(v)]};
  return validateStore(next,asOf);
}
export function summarize(store,campaignId,asOf = localToday()) {
  validateStore(store,asOf);
  const c = store.campaigns.find(x=>x.campaignId===campaignId);
  check(c, 'Campagne inconnue.');
  const rows = c.colleges.map(college => {
    const v=latest(store,campaignId,college.id);
    return { college, status: v ? 'validated' : c.observationDate>asOf ? 'future' : 'missing', contribution:v };
  });
  const validated=rows.filter(x=>x.contribution);
  check(c.kind===KIND,'Utilisez le bilan de la famille de mesures.');
  const totals=validated.length ? validated.reduce((a,x)=>({garcons:a.garcons+x.contribution.counts.garcons,filles:a.filles+x.contribution.counts.filles,total:a.total+x.contribution.counts.total}),{garcons:0,filles:0,total:0}) : null;
  return {rows, expected:rows.length, received:validated.length, missing:rows.filter(x=>x.status==='missing').length, future:rows.filter(x=>x.status==='future').length, complete:validated.length===rows.length, totals};
}

// P02-P04: campaigns are immutable snapshots. No records identify individual pupils.
export const STUDY_VERSION=2;
export const STUDY_LABELS=Object.freeze({
  affectation:'Affectations prévues',decouverte:'Découverte professionnelle',
  situation:'Situation observée',diplomes:'Résultats aux examens',parcours:'Parcours et diplômes uniques'
});
export const DISCOVERY_MEASURES=Object.freeze([
  ['localOffer','Concordance offre locale','Orientations connues','Orientations vers au moins un champ local'],
  ['networkOffer','Concordance offre partenaire','Orientations connues éligibles au réseau','Orientations vers au moins un champ accessible chez un partenaire'],
  ['localPractice','Participation ateliers locaux','Participation connue','Élèves uniques ayant pratiqué un atelier local'],
  ['networkPractice','Participation réseau','Participation réseau connue (élèves éligibles)','Élèves uniques ayant pratiqué un atelier partenaire'],
  ['practiceMatch','Concordance pratique réelle','Pratique et orientation connues','Orientations concordantes avec au moins un atelier réellement pratiqué'],
  ['networkSpecific','Apport spécifique du réseau','Orientation et pratique suffisamment connues (élèves éligibles)','Orientations vers un champ pratiqué chez un partenaire et absent de l’offre locale'],
  ['immersionPractice','Participation immersions','Participation connue','Élèves uniques ayant réalisé au moins une immersion'],
  ['immersionOutside','Immersion hors offre locale + réseau','Participants dont domaine et offre sont connus','Participants ayant découvert un domaine hors offre accessible'],
  ['immersionMatch','Concordance immersion-orientation','Participants dont domaine et orientation sont connus','Orientations concordantes avec une immersion'],
  ['outsideMatch','Orientation vers une immersion hors offre','Orientation, immersion et offre suffisamment connues','Orientations vers une spécialité découverte en immersion hors offre accessible'],
  ['stagePractice','Participation stages','Participation connue','Élèves uniques ayant réalisé au moins un stage'],
  ['stageMatch','Concordance stage-orientation','Participants dont métier et orientation sont connus','Orientations concordantes avec un stage'],
  ['globalMatch','Concordance globale (union dédoublonnée)','Orientation et découverte suffisamment connues','Élèves uniques avec au moins une concordance parmi les quatre dispositifs']
]);
export const PATH_MEASURES=Object.freeze([
  ['capUnique','Élèves ayant obtenu au moins un CAP (cumul à date)'],
  ['capAwards','Nombre de CAP obtenus (cumul à date, diplômes et non élèves)'],
  ['bacUnique','Élèves ayant obtenu au moins un bac pro (cumul à date)'],
  ['secondCap','Élèves entrés en second CAP (cumul à date)'],
  ['repeatCap','Élèves ayant redoublé un CAP (cumul à date)'],
  ['bridge','Élèves ayant emprunté une passerelle CAP vers bac pro (cumul à date)'],
  ['reorientation','Élèves réorientés (cumul à date)']
]);
export function pathMeasureDue(id,year,observationDate){
  if(id==='reorientation')return true;
  return observationDate>=nominalExamDate(year,id==='bacUnique'?'BAC_PRO':'CAP');
}
export const DEFAULT_DESTINATIONS=[
  {id:'lp-cap',label:'LP (CAP)',structure:'LP',formation:'CAP',situation:'formation',establishment:'NON_PRECISE',specialty:'NON_PRECISEE'},
  {id:'lp-bac',label:'LP (bac pro)',structure:'LP',formation:'BAC_PRO',situation:'formation',establishment:'NON_PRECISE',specialty:'NON_PRECISEE'},
  {id:'cfa-cap',label:'CFA (CAP)',structure:'CFA',formation:'CAP',situation:'formation',establishment:'NON_PRECISE',specialty:'NON_PRECISEE'},
  {id:'erea',label:'EREA',structure:'EREA',formation:'AUTRE',situation:'formation',establishment:'NON_PRECISE',specialty:'NON_PRECISEE'},
  {id:'mfr',label:'MFR',structure:'MFR',formation:'AUTRE',situation:'formation',establishment:'NON_PRECISE',specialty:'NON_PRECISEE'},
  {id:'ml',label:'Mission locale',structure:'AUCUNE',formation:'AUCUNE',situation:'ML',establishment:'AUCUN',specialty:'AUCUNE'},
  {id:'absence',label:'Abandon à l’entrée (absence en septembre)',structure:'AUCUNE',formation:'AUCUNE',situation:'ABANDON_ENTREE',establishment:'AUCUN',specialty:'AUCUNE'},
  {id:'autre',label:'Autre situation',structure:'AUTRE',formation:'AUTRE',situation:'AUTRE',establishment:'NON_PRECISE',specialty:'NON_PRECISEE'}
];
export const DEFAULT_EXAMS=DEFAULT_DESTINATIONS.filter(x=>['CAP','BAC_PRO'].includes(x.formation));
function studyId(kind,year,observationDate){return kind+'-'+year+(['affectation','decouverte'].includes(kind)?'':'-'+observationDate);}
function code(v,label){string(v,/^[A-Za-z0-9][A-Za-z0-9_.-]{0,39}$/,label);}
function labelText(v,label){check(typeof v==='string'&&v.trim()===v&&v.length>=1&&v.length<=120&&!/[\x00-\x1f\x7f]/.test(v),label+' invalide.');}
function sameData(a,b){
  if(a===b)return true;
  if(!a||!b||typeof a!=='object'||typeof b!=='object'||Array.isArray(a)!==Array.isArray(b))return false;
  const keys=Object.keys(a);return keys.length===Object.keys(b).length&&keys.every(k=>Object.hasOwn(b,k)&&sameData(a[k],b[k]));
}
function uniqueList(values,validate,id,max,label,min=1){
  check(Array.isArray(values)&&values.length>=min&&values.length<=max,label+' invalide.');
  const seen=new Set();for(const v of values){validate(v);const k=id(v);check(!seen.has(k),label+' : doublon '+k);seen.add(k);}
}
function studyMeta(v){
  check(v.version===STUDY_VERSION&&Object.hasOwn(STUDY_LABELS,v.kind),'Version ou type de déclaration incompatible.');
  integer(v.year,2000,2099,'Année de cohorte');date(v.observationDate,'Date d’observation');
  check(Number(v.observationDate.slice(0,4))>=v.year,'Date antérieure à la cohorte.');
  check(v.campaignId===studyId(v.kind,v.year,v.observationDate),'Identifiant campagne incompatible.');
  if(['affectation','decouverte'].includes(v.kind))check(Number(v.observationDate.slice(0,4))===v.year,'Jalon hors année de sortie.');
}
function validateDestinations(rows,kind){
  uniqueList(rows,row=>{
    object(row,['id','label','structure','formation','situation','establishment','specialty'],'Catégorie');
    code(row.id,'Identifiant catégorie');labelText(row.label,'Libellé');for(const k of ['structure','formation','situation','establishment','specialty'])code(row[k],k);
    if(kind==='affectation')check(row.situation!=='ABANDON_ENTREE','L’absence en septembre relève d’une situation observée, pas de l’affectation.');
    if(kind==='diplomes')check(['CAP','BAC_PRO'].includes(row.formation)&&row.situation==='formation','Examens : CAP ou BAC_PRO en formation attendu.');
  },row=>row.id,100,'Catégories');
  const combinations=new Set();for(const r of rows){const key=JSON.stringify([r.structure,r.formation,r.situation,r.establishment,r.specialty]);check(!combinations.has(key),'Deux catégories décrivent la même destination, formation et situation.');combinations.add(key);}
}
function validateDiscoveryScope(scope){
  object(scope,['local','partners','domains'],'Offre de découverte');
  uniqueList(scope.local,x=>labelText(x,'Champ local'),x=>x,2,'Deux champs locaux',2);
  uniqueList(scope.partners,p=>{
    object(p,['collegeId','fields'],'Partenaire');code(p.collegeId,'Partenaire');
    uniqueList(p.fields,x=>labelText(x,'Champ partenaire'),x=>x,2,'Champs partenaires');
  },p=>p.collegeId,50,'Partenaires',0);
  uniqueList(scope.domains,d=>{
    object(d,['id','label','fields'],'Domaine');code(d.id,'Domaine');labelText(d.label,'Libellé domaine');
    uniqueList(d.fields,x=>labelText(x,'Champ correspondant'),x=>x,30,'Correspondances',0);
  },d=>d.id,100,'Domaines',0);
}
export function accessibleFields(scope){return [...new Set([...scope.local,...scope.partners.flatMap(p=>p.fields)])];}
export function domainOutsideOffer(scope,id){const d=scope.domains.find(x=>x.id===id);check(d,'Domaine inconnu.');return !d.fields.some(x=>accessibleFields(scope).includes(x));}
function validateStudyScope(scope,kind,collegeId){
  if(kind==='decouverte'){validateDiscoveryScope(scope);check(!scope.partners.some(p=>p.collegeId===collegeId),'Un collège ne peut être son propre partenaire.');}
  else if(kind==='parcours'){object(scope,[],'Périmètre parcours');}
  else{object(scope,['categories'],'Périmètre');validateDestinations(scope.categories,kind);}
}
function scopeFor(c,collegeId){
  return structuredClone(c.kind==='decouverte'?c.scope.byCollege.find(x=>x.collegeId===collegeId).offer:c.scope);
}
export function validateStudyCampaign(c){
  object(c,['version','kind','campaignId','year','observationDate','colleges','scope'],'Campagne');studyMeta(c);
  uniqueList(c.colleges,college,x=>x.id,MAX_COLLEGES,'Collèges');
  if(c.kind==='decouverte'){
    object(c.scope,['byCollege'],'Offre par collège');
    uniqueList(c.scope.byCollege,x=>{
      object(x,['collegeId','offer'],'Offre collège');check(c.colleges.some(co=>co.id===x.collegeId),'Collège inconnu.');validateStudyScope(x.offer,c.kind,x.collegeId);
    },x=>x.collegeId,MAX_COLLEGES,'Offres collège');
    check(c.scope.byCollege.length===c.colleges.length,'Une offre est requise par collège.');
    for(const x of c.scope.byCollege)for(const p of x.offer.partners){
      const other=c.scope.byCollege.find(y=>y.collegeId===p.collegeId);
      // A partner outside the cohort perimeter may be included explicitly.
      if(other)check(p.fields.every(f=>other.offer.local.includes(f)),'Champ partenaire absent de son offre locale.');
    }
  }else validateStudyScope(c.scope,c.kind);
  if(c.kind==='diplomes')check(c.scope.categories.every(x=>c.observationDate>=nominalExamDate(c.year,x.formation)), 'Diplôme à échéance future (CAP N+2, bac pro N+3).');
  return c;
}
export function makeStudyCampaign(origin,kind,observationDate,scope){
  validateCampaign(origin);check(origin.kind===KIND,'Cohorte source requise.');
  return validateStudyCampaign({version:STUDY_VERSION,kind,campaignId:studyId(kind,origin.year,observationDate),year:origin.year,observationDate,colleges:structuredClone(origin.colleges),scope:structuredClone(scope)});
}
export function validateStudyConfig(v){
  object(v,['version','kind','campaignId','year','observationDate','college','revision','scope'],'Configuration');studyMeta(v);college(v.college);integer(v.revision,1,10000,'Révision');validateStudyScope(v.scope,v.kind,v.college.id);if(v.kind==='diplomes')check(v.scope.categories.every(x=>v.observationDate>=nominalExamDate(v.year,x.formation)), 'Diplôme à échéance future.');return v;
}
function count(v,label){integer(v,0,MAX_COUNT,label);}
function ratioMeasure(v,label,limit,na=false){
  if(na){object(v,['status'],label);check(v.status==='na',label+' : non applicable (aucun partenaire).');return;}
  object(v,['numerator','denominator'],label);count(v.numerator,label);count(v.denominator,label);check(v.numerator<=v.denominator&&v.denominator<=limit,label+' : numérateur ≤ dénominateur ≤ population.');
}
function isNetworkMeasure(id){return ['networkOffer','networkPractice','networkSpecific'].includes(id);}
export function validateStudyContribution(v,asOf=localToday()){
  object(v,['version','kind','campaignId','year','observationDate','college','revision','scope','declaredOn','counts'],'Contribution');
  const {declaredOn,counts,...cfg}=v;validateStudyConfig(cfg);
  date(asOf,'Date de contrôle');date(declaredOn,'Date de déclaration');check(v.observationDate<=asOf,'Échéance future : aucune observation réelle ne peut être déclarée.');
  check(declaredOn>=v.observationDate&&declaredOn<=asOf,'Date de déclaration incohérente.');
  if(['affectation','situation'].includes(v.kind)){
    object(counts,['total','rows'],'Effectifs');validateCounts(counts.total);
    object(counts.rows,v.scope.categories.map(x=>x.id),'Répartition exhaustive');
    const sum={garcons:0,filles:0,total:0};
    for(const row of Object.values(counts.rows)){validateCounts(row);for(const k of Object.keys(sum))sum[k]+=row[k];}
    check(sameData(sum,counts.total),'Somme des catégories différente du total annoncé (G/F/total).');
  }else if(v.kind==='decouverte'){
    object(counts,['population','measures','domains','immersionDays','stageEvents'],'Découverte');count(counts.population,'Population');
    object(counts.measures,DISCOVERY_MEASURES.map(x=>x[0]),'Croisements');for(const [id,label] of DISCOVERY_MEASURES)ratioMeasure(counts.measures[id],label,counts.population,isNetworkMeasure(id)&&!v.scope.partners.length);
    object(counts.domains,v.scope.domains.map(x=>x.id),'Domaines');
    for(const d of Object.values(counts.domains)){object(d,['immersion','stage'],'Effectifs domaine');for(const k of ['immersion','stage']){count(d[k],k);check(d[k]<=counts.population,'Participants uniques par domaine supérieurs à la population.');}}
    count(counts.immersionDays,'Journées d’immersion');count(counts.stageEvents,'Nombre de stages');
    const m=counts.measures;
    check(counts.immersionDays>=m.immersionPractice.numerator&&counts.stageEvents>=m.stagePractice.numerator,'Nombre d’événements inférieur aux participants uniques.');
    check(m.immersionOutside.denominator<=m.immersionPractice.numerator&&m.immersionMatch.denominator<=m.immersionPractice.numerator&&m.stageMatch.denominator<=m.stagePractice.numerator,'Dénominateur supérieur aux participants déclarés.');
    for(const d of Object.values(counts.domains))check(d.immersion<=m.immersionPractice.numerator&&d.stage<=m.stagePractice.numerator,'Effectif par domaine supérieur aux participants uniques du dispositif.');
    check(m.outsideMatch.numerator<=m.immersionOutside.numerator&&m.outsideMatch.numerator<=m.immersionMatch.numerator,'Concordance hors offre incompatible avec les participants concernés.');
    if(v.scope.partners.length)check(m.networkSpecific.numerator<=m.networkPractice.numerator&&m.networkSpecific.numerator<=m.practiceMatch.numerator&&m.networkSpecific.numerator<=m.networkOffer.numerator,'Apport spécifique incompatible avec la pratique ou la concordance réseau.');
  }else if(v.kind==='diplomes'){
    object(counts,['rows'],'Examens');object(counts.rows,v.scope.categories.map(x=>x.id),'Catégories examen');
    for(const r of Object.values(counts.rows)){object(r,['present','admitted'],'Résultat examen');validateCounts(r.present);validateCounts(r.admitted);check(['garcons','filles','total'].every(k=>r.admitted[k]<=r.present[k]),'Admis supérieurs aux présents à l’examen.');}
  }else{
    object(counts,['population','measures'],'Parcours');count(counts.population,'Population');
    object(counts.measures,PATH_MEASURES.map(x=>x[0]),'Mesures parcours');
    for(const [id,label] of PATH_MEASURES){
      if(!pathMeasureDue(id,v.year,v.observationDate)){object(counts.measures[id],['status'],label);check(counts.measures[id].status==='future',label+' : échéance future.');continue;}
      count(counts.measures[id],label);if(id!=='capAwards')check(counts.measures[id]<=counts.population,label+' : supérieur à la population.');
    }
    const m=counts.measures;
    if(pathMeasureDue('capUnique',v.year,v.observationDate)){check(m.capAwards>=m.capUnique,'Nombre de CAP inférieur au nombre d’élèves diplômés.');check(m.secondCap<=m.capUnique&&m.bridge<=m.capUnique,'Second CAP ou passerelle supérieur aux titulaires d’un CAP.');}
  }
  return v;
}
export function summarizeStudy(store,campaignId,asOf=localToday()){
  validateStore(store,asOf);const campaign=store.campaigns.find(x=>x.campaignId===campaignId);check(campaign&&campaign.kind!==KIND,'Campagne inconnue.');
  const rows=campaign.colleges.map(college=>{
    const contribution=latest(store,campaignId,college.id);
    return {college,contribution,status:contribution?'validated':campaign.observationDate>asOf?'future':'missing'};
  });
  const validated=rows.filter(x=>x.contribution);
  const warnings=[];
  for(const r of validated){
    const c=r.contribution,origin=latest(store,KIND+'-'+campaign.year,r.college.id);
    const total=c.kind==='affectation'||c.kind==='situation'?c.counts.total.total:c.kind==='decouverte'||c.kind==='parcours'?c.counts.population:null;
    if(total!==null&&origin&&total!==origin.counts.total)warnings.push(r.college.label+' : population '+total+' différente des sortants validés ('+origin.counts.total+'). Vérifier le périmètre.');
    if(total!==null&&!origin)warnings.push(r.college.label+' : effectif de sortie non disponible pour le contrôle du périmètre.');
  }
  return {campaign,rows,expected:rows.length,received:validated.length,missing:rows.filter(x=>x.status==='missing').length,future:rows.filter(x=>x.status==='future').length,complete:validated.length===rows.length,warnings};
}
export function sumCounts(list){return list.length?list.reduce((a,b)=>({garcons:a.garcons+b.garcons,filles:a.filles+b.filles,total:a.total+b.total}),{garcons:0,filles:0,total:0}):null;}
export function ratio(n,d){return d>0?n/d:null;}
export function nominalExamDate(year,degree){check(['CAP','BAC_PRO'].includes(degree),'Diplôme inconnu.');integer(year,2000,2099,'Année');return (year+(degree==='CAP'?2:3))+'-06-30';}
