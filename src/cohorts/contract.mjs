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
  return c;
}
export function validateStore(store, asOf = localToday()) {
  object(store, ['version','campaigns','accepted'], 'Sauvegarde cohortes');
  check(store.version === VERSION, 'Version de sauvegarde incompatible.');
  check(Array.isArray(store.campaigns) && Array.isArray(store.accepted) && store.campaigns.length <= MAX_CAMPAIGNS && store.accepted.length <= MAX_RECORDS, 'Sauvegarde trop volumineuse ou mal formée.');
  const ids = new Set();
  for (const c of store.campaigns) { validateCampaign(c); check(!ids.has(c.campaignId), 'Campagne en double.'); ids.add(c.campaignId); }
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
  check(!store.campaigns.some(x => x.campaignId === c.campaignId), 'Une campagne de sortie existe déjà pour cette cohorte.');
  return validateStore({...store,campaigns:[...store.campaigns,c]},asOf);
}
export function configFor(store, campaignId, collegeId, asOf = localToday()) {
  validateStore(store,asOf);
  const c = store.campaigns.find(x=>x.campaignId===campaignId);
  check(c, 'Campagne inconnue.');
  const co = c.colleges.find(x=>x.id===collegeId);
  check(co, 'Collège non attendu.');
  const { colleges, ...meta } = c;
  const old = latest(store,campaignId,collegeId);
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
  const totals=validated.length ? validated.reduce((a,x)=>({garcons:a.garcons+x.contribution.counts.garcons,filles:a.filles+x.contribution.counts.filles,total:a.total+x.contribution.counts.total}),{garcons:0,filles:0,total:0}) : null;
  return {rows, expected:rows.length, received:validated.length, missing:rows.filter(x=>x.status==='missing').length, future:rows.filter(x=>x.status==='future').length, complete:validated.length===rows.length, totals};
}
