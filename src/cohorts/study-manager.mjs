import { KIND, STUDY_LABELS, DISCOVERY_MEASURES, PATH_MEASURES, pathMeasureDue, DEFAULT_DESTINATIONS, DEFAULT_EXAMS, makeStudyCampaign, summarizeStudy, sumCounts, ratio, nominalExamDate, accessibleFields } from './contract.mjs';

function smNode(tag,text){const n=document.createElement(tag);if(text!==undefined)n.textContent=String(text);return n;}
function smButton(text,fn){const n=smNode('button',text);n.type='button';n.onclick=fn;return n;}
function smTable(parent,headers,rows){
  const area=smNode('div');area.className='cohort-table';const table=smNode('table'),head=smNode('thead'),body=smNode('tbody'),tr=smNode('tr');
  for(const h of headers){const th=smNode('th',h);th.scope='col';tr.append(th);}head.append(tr);
  for(const r of rows){const row=smNode('tr');for(const v of r)row.append(smNode('td',v??'N.R.'));body.append(row);}
  table.append(head,body);area.append(table);parent.append(area);return body;
}
function smInput(parent,label,value='',type='text'){
  const wrap=smNode('label',label),input=smNode('input');input.type=type;input.value=value;wrap.append(input);parent.append(wrap);return input;
}
function smTextarea(parent,label,value=''){
  const wrap=smNode('label',label),input=smNode('textarea');input.rows=4;input.value=value;wrap.append(input);parent.append(wrap);return input;
}
function smLines(input,columns){
  return input.value.split(/\r?\n/).filter(x=>x.trim()).map(x=>{const parts=x.split(';').map(v=>v.trim());if(parts.length!==columns)throw new Error('Chaque ligne doit contenir '+columns+' colonnes séparées par ;');return parts;});
}
function smFields(value){return value.split(',').map(x=>x.trim()).filter(Boolean);}
function smPretty(id){return STUDY_LABELS[id]||id;}
export function mountStudyCreation(area,store,active,onCreate,onError){
  const origins=store.campaigns.filter(x=>x.kind===KIND);if(!origins.length)return;
  const details=smNode('details');details.append(smNode('summary','Ouvrir une campagne d’affectation, découverte ou suivi'));
  const form=smNode('form');form.noValidate=true;details.append(form);area.append(details);
  const originLabel=smNode('label','Cohorte d’origine'),originSelect=smNode('select');originLabel.append(originSelect);form.append(originLabel);
  for(const origin of origins){const o=smNode('option',origin.year);o.value=origin.campaignId;originSelect.append(o);}
  const initial=store.campaigns.find(x=>x.campaignId===active);originSelect.value=origins.find(x=>x.year===initial?.year)?.campaignId||origins.at(-1).campaignId;
  const familyLabel=smNode('label','Famille de déclaration'),family=smNode('select');familyLabel.append(family);form.append(familyLabel);
  for(const [id,label] of Object.entries(STUDY_LABELS)){const o=smNode('option',label);o.value=id;family.append(o);}
  const dateInput=smInput(form,'Date du jalon','','date'),scopeArea=smNode('div');form.append(scopeArea);
  let collectScope;
  function refresh(resetDate=true){
    const origin=origins.find(x=>x.campaignId===originSelect.value),kind=family.value;
    if(resetDate)dateInput.value=kind==='situation'?origin.year+'-11-30':kind==='diplomes'?nominalExamDate(origin.year,'CAP'):kind==='parcours'?nominalExamDate(origin.year,'CAP'):origin.observationDate;
    scopeArea.replaceChildren();
    const previous=store.campaigns.filter(x=>x.kind===kind).at(-1);
    if(kind==='decouverte'){
      scopeArea.append(smNode('p','Définissez deux champs locaux et les accès partenaires pour chaque collège. Les accès ne sont pas supposés réciproques. Les domaines et correspondances sont figés pour cette campagne.'));
      const editors=[];
      for(const co of origin.colleges){
        const prior=previous?.scope.byCollege.find(x=>x.collegeId===co.id)?.offer;
        const box=smNode('fieldset');box.className='cohort-fieldset';box.append(smNode('legend',co.label));scopeArea.append(box);
        const a=smInput(box,'Champ local 1',prior?.local[0]||''),b=smInput(box,'Champ local 2',prior?.local[1]||'');
        const p=smTextarea(box,'Partenaires (identifiant collège ; champs accessibles séparés par des virgules)',(prior?.partners||[]).map(x=>x.collegeId+';'+x.fields.join(',')).join('\n'));
        editors.push({co,a,b,p});
      }
      const domains=smTextarea(scopeArea,'Domaines (id ; libellé ; champs correspondants séparés par des virgules; laisser la dernière colonne vide si aucun)',(previous?.scope.byCollege[0]?.offer.domains||[]).map(d=>[d.id,d.label,d.fields.join(',')].join(';')).join('\n'));
      collectScope=()=>{
        const mapping=smLines(domains,3).map(([id,label,fields])=>({id,label,fields:smFields(fields)}));
        return {byCollege:editors.map(({co,a,b,p})=>({collegeId:co.id,offer:{local:[a.value.trim(),b.value.trim()],partners:smLines(p,2).map(([collegeId,fields])=>({collegeId,fields:smFields(fields)})),domains:mapping}}))};
      };
    }else if(kind==='parcours'){
      scopeArea.append(smNode('p','Mesures cumulées déclarées directement : élèves uniques diplômés CAP/bac pro, nombre de CAP, second CAP, redoublement, passerelle, réorientation.'));
      collectScope=()=>({});
    }else{
      scopeArea.append(smNode('p','Référentiel figé à la création. Ajoutez, renommez ou retirez les lignes avant d’ouvrir une nouvelle campagne. Les anciennes campagnes gardent leurs catégories. Utilisez les mêmes codes pour les comparaisons.'));
      const defaults=kind==='diplomes'?DEFAULT_EXAMS:DEFAULT_DESTINATIONS;
      const eligible=r=>(kind!=='affectation'||r.situation!=='ABANDON_ENTREE')&&(kind!=='diplomes'||dateInput.value>=nominalExamDate(origin.year,r.formation));
      const rows=(previous?.scope.categories||defaults).filter(eligible);
      // A new degree becoming eligible must be available to add; no automatic change to an existing snapshot.
      const list=smTextarea(scopeArea,'Catégories (id ; libellé ; structure ; formation ; situation ; code établissement ; code spécialité)',rows.map(x=>[x.id,x.label,x.structure,x.formation,x.situation,x.establishment,x.specialty].join(';')).join('\n'));
      scopeArea.append(smNode('p','Codes conseillés : LP, CFA, EREA, MFR ; CAP, BAC_PRO, AUTRE, AUCUNE ; formation, ML, ABANDON_ENTREE, AUTRE. Identifiants établissement et spécialité stables (NON_PRECISE / NON_PRECISEE si regroupés). Une ligne exclusive par destination et formation. Aucun nom d’élève.'));
      if(kind==='diplomes')scopeArea.append(smNode('p','Échéances nominales : CAP '+nominalExamDate(origin.year,'CAP')+' ; bac pro '+nominalExamDate(origin.year,'BAC_PRO')+'. Les formations non encore éligibles ne doivent pas être déclarées.'));
      collectScope=()=>({categories:smLines(list,7).map(([id,label,structure,formation,situation,establishment,specialty])=>({id,label,structure,formation,situation,establishment,specialty}))});
    }
  }
  originSelect.onchange=()=>refresh();family.onchange=()=>refresh();refresh();
  const submit=smNode('button','Créer le jalon de suivi');submit.type='submit';form.append(submit);
  form.onsubmit=e=>{e.preventDefault();try{onCreate(makeStudyCampaign(origins.find(x=>x.campaignId===originSelect.value),family.value,dateInput.value,collectScope()));}catch(err){onError(err.message);}};
}
function smRate(n,d){const p=ratio(n,d);return p===null?'N.C.':(p*100).toLocaleString('fr-FR',{maximumFractionDigits:1})+' %';}
function smValues(n){return [n?.garcons,n?.filles,n?.total];}
function smAggregate(entries,categories,selector){
  return sumCounts(entries.flatMap(v=>categories.map(c=>selector(v.counts.rows[c.id]))));
}
function smGroupCategories(categories){
  const groups=new Map();
  for(const row of categories){for(const key of [row.structure,row.structure+' / '+row.formation,...(!['NON_PRECISE','AUCUN'].includes(row.establishment)?[row.structure+' / '+row.establishment,row.structure+' / '+row.establishment+' / '+row.formation]:[])]){if(!groups.has(key))groups.set(key,[]);groups.get(key).push(row);}}
  return groups;
}
function smGroupFilter(label,cats){
  return r=>cats.some(c=>{const keys=[c.structure,c.structure+' / '+c.formation,c.structure+' / '+c.establishment,c.structure+' / '+c.establishment+' / '+c.formation];if(label===keys[0])return r.structure===c.structure;if(label===keys[1])return r.structure===c.structure&&r.formation===c.formation;if(label===keys[2])return r.structure===c.structure&&r.establishment===c.establishment;if(label===keys[3])return r.structure===c.structure&&r.establishment===c.establishment&&r.formation===c.formation;return r.structure===c.structure&&r.formation===c.formation;});
}
export function compareStudyStocks(store,current,group,filter,currentSelector,heading,baselineKind,baselineFilter,asOf){
  const campaign=current.campaign;
  const base=store.campaigns.filter(x=>x.year===campaign.year&&x.kind===baselineKind&&baselineFilter(x)&&x.observationDate<campaign.observationDate).sort((a,b)=>a.observationDate.localeCompare(b.observationDate)).at(-1);
  if(!base)return [heading,'N.R.','N.R.','N.C.','Jalon de référence absent'];
  const b=summarizeStudy(store,base.campaignId,asOf);
  const baseCats=base.scope.categories.filter(filter);
  if(!baseCats.length)return [heading,'N.R.','N.R.','N.C.','Catégorie absente du référentiel de référence'];
  const comparable=current.rows.filter(x=>x.contribution&&b.rows.some(y=>y.college.id===x.college.id&&y.contribution));
  if(!comparable.length)return [heading,'N.R.','N.R.','N.C.','Aucun collège commun'];
  const currentCounts=smAggregate(comparable.map(x=>x.contribution),group,currentSelector);
  const baseCounts=smAggregate(b.rows.filter(x=>comparable.some(y=>y.college.id===x.college.id)).map(x=>x.contribution),baseCats,r=>r);
  return [heading,currentCounts.total,baseCounts.total,smRate(currentCounts.total,baseCounts.total),comparable.length+'/'+current.expected+' collèges communs · '+base.observationDate];
}
export function renderStudyReport(area,store,summary){
  const c=summary.campaign,entries=summary.rows.flatMap(x=>x.contribution?[x.contribution]:[]);
  area.append(smNode('h3',smPretty(c.kind)+' · '+c.observationDate));
  area.append(smNode('p',summary.received+' collèges validés sur '+summary.expected+'; les totaux portent uniquement sur les contributions validées.'));
  for(const warning of summary.warnings){const p=smNode('p',warning);p.className='cohort-error';area.append(p);}
  if(c.kind==='affectation'||c.kind==='situation'){
    const total=sumCounts(entries.map(v=>v.counts.total));
    smTable(area,['Destination / situation','Garçons','Filles','Total'],[
      ['Total recensé',...smValues(total)],
      ...c.scope.categories.map(cat=>[cat.label,...smValues(smAggregate(entries,[cat],r=>r))])
    ]);
    const groups=smGroupCategories(c.scope.categories);
    smTable(area,['Structure / formation','Garçons','Filles','Total'],[...groups].map(([label,cats])=>[label,...smValues(smAggregate(entries,cats,r=>r))]));
    if(c.kind==='situation'){
      const comparisons=[];
      for(const [label,cats] of groups){
        const filter=smGroupFilter(label,cats);
        comparisons.push(compareStudyStocks(store,summary,cats,filter,r=>r,label+' / affectés','affectation',()=>true));
        comparisons.push(compareStudyStocks(store,summary,cats,filter,r=>r,label+' / novembre N','situation',x=>x.observationDate.startsWith(c.year+'-11')));
      }
      area.append(smNode('p','Rapports de stocks, pas des taux de maintien individuels. Un rapport supérieur à 100 % peut refléter des arrivées.'));
      smTable(area,['Périmètre','Stock actuel','Stock de référence','Rapport','Couverture'],comparisons);
    }
  }else if(c.kind==='decouverte'){
    const rows=DISCOVERY_MEASURES.map(([id,label])=>{
      const applicable=c.colleges.filter(co=>!['networkOffer','networkPractice','networkSpecific'].includes(id)||c.scope.byCollege.find(x=>x.collegeId===co.id).offer.partners.length);
      const measured=entries.filter(v=>applicable.some(co=>co.id===v.college.id));
      if(!applicable.length)return [label,'S.O.','S.O.','S.O.','Aucun collège éligible'];
      if(!measured.length)return [label,'N.R.','N.R.','N.C.','0/'+applicable.length+' collèges'];
      const n=measured.reduce((a,v)=>a+v.counts.measures[id].numerator,0),d=measured.reduce((a,v)=>a+v.counts.measures[id].denominator,0),population=measured.reduce((a,v)=>a+v.counts.population,0);
      return [label,n,d,smRate(n,d),measured.length+'/'+applicable.length+' collèges; '+d+'/'+population+' élèves du périmètre classés'];
    });
    smTable(area,['Indicateur','Numérateur','Dénominateur connu','Taux','Couverture'],rows);
    area.append(smNode('p','Les dénominateurs sont propres aux indicateurs. Les taux se chevauchent et ne sont pas additionnables. Concordance ne signifie pas causalité.'));
    const offers=c.scope.byCollege.map(x=>[c.colleges.find(co=>co.id===x.collegeId).label,x.offer.local.join(', '),accessibleFields(x.offer).join(', ')]);
    smTable(area,['Collège','Champs locaux','Offre accessible'],offers);
    const domainRows=[];for(const e of entries)for(const d of e.scope.domains)domainRows.push([e.college.label,d.label,e.counts.domains[d.id].immersion,e.counts.domains[d.id].stage]);
    if(domainRows.length)smTable(area,['Collège','Domaine','Élèves uniques en immersion','Élèves uniques en stage'],domainRows);
    smTable(area,['Événements','Total'],[['Journées d’immersion',entries.length?entries.reduce((a,v)=>a+v.counts.immersionDays,0):null],['Stages',entries.length?entries.reduce((a,v)=>a+v.counts.stageEvents,0):null]]);
  }else if(c.kind==='diplomes'){
    const groups=new Map([...smGroupCategories(c.scope.categories)].filter(([label,cats])=>cats.every(x=>x.formation===cats[0].formation)&&label.endsWith(' / '+cats[0].formation))),rows=[],comparisons=[];
    const scopes=[...c.scope.categories.map(cat=>[cat.label,[cat]]),...groups];
    for(const degree of ['CAP','BAC_PRO']){
      const cats=c.scope.categories.filter(r=>r.formation===degree&&['LP','CFA'].includes(r.structure));
      if(cats.length)scopes.push(['LP + CFA / '+degree,cats]);
    }
    for(const [label,cats] of scopes){
      const p=smAggregate(entries,cats,r=>r.present),a=smAggregate(entries,cats,r=>r.admitted);
      rows.push([label,p?.total,a?.total,smRate(a?.total,p?.total),smRate(a?.garcons,p?.garcons),smRate(a?.filles,p?.filles)]);
    }
    for(const [label,cats] of [...groups,...scopes.filter(([label])=>label.startsWith('LP + CFA / '))]){
      const filter=label.startsWith('LP + CFA / ')?r=>cats.some(cat=>r.structure===cat.structure&&r.formation===cat.formation):smGroupFilter(label,cats);
      comparisons.push(compareStudyStocks(store,summary,cats,filter,r=>r.admitted,label+' admis / novembre N','situation',x=>x.observationDate.startsWith(c.year+'-11')));
    }
    area.append(smNode('p','Présents et admis à la session. Ces effectifs ne sont pas des nombres cumulés d’élèves diplômés uniques. Échéance nominale CAP : '+nominalExamDate(c.year,'CAP')+' ; bac pro : '+nominalExamDate(c.year,'BAC_PRO')+'.'));
    smTable(area,['Périmètre','Présents','Admis','Réussite total','Garçons','Filles'],rows);
    smTable(area,['Périmètre','Admis','Stock initial','Rapport','Couverture'],comparisons);
  }else{
    smTable(area,['Indicateur cumulatif (non exclusif)','Effectif connu'],PATH_MEASURES.map(([id,label])=>[label,!pathMeasureDue(id,c.year,c.observationDate)?'Échéance future':entries.length?entries.reduce((a,v)=>a+v.counts.measures[id],0):null]));
    area.append(smNode('p','Les cumuls de personnes et les événements de diplômes sont déclarés directement. Ne pas additionner les jalons ni les catégories.'));
  }
}
export function studyPreview(area,v){
  const pre=smNode('details');pre.open=true;pre.append(smNode('summary','Effectifs détaillés à contrôler'));
  const rows=[];
  const walk=(value,path=[])=>{if(value&&typeof value==='object')for(const [k,x] of Object.entries(value))walk(x,[...path,k]);else rows.push([path.join(' / '),value]);};
  walk(v.counts);smTable(pre,['Mesure déclarée','Valeur'],rows);area.append(pre);
}
export function renderCohortTimeline(area,store,year,onSelect,today){
  const campaigns=store.campaigns.filter(x=>x.year===year&&x.kind!==KIND).sort((a,b)=>a.observationDate.localeCompare(b.observationDate)||a.kind.localeCompare(b.kind));
  const details=smNode('details');details.append(smNode('summary','Chronologie de la cohorte '+year));area.append(details);
  details.append(smNode('p','Chaque ligne est un jalon distinct. Les chiffres partiels concernent uniquement les collèges validés; ne pas additionner les dates.'));
  const milestones=[
    ['affectation',year+'-07','Affectations',year+'-07-31'],
    ['situation',year+'-09','Situation septembre N',year+'-09-30'],
    ['situation',year+'-11','Situation novembre N',year+'-11-30'],
    ['situation',(year+1)+'-11','Situation novembre N+1',(year+1)+'-11-30'],
    ['situation',(year+2)+'-06','Situation juin N+2',(year+2)+'-06-30'],
    ['situation',(year+3)+'-06','Situation juin N+3',(year+3)+'-06-30'],
    ['diplomes',(year+2)+'-06','CAP nominal',nominalExamDate(year,'CAP'),'CAP'],
    ['diplomes',(year+3)+'-06','Bac pro nominal',nominalExamDate(year,'BAC_PRO'),'BAC_PRO']
  ];
  const rows=[];
  for(const [kind,month,label,date,degree] of milestones){
    if(!campaigns.some(c=>c.kind===kind&&c.observationDate.startsWith(month)&&(!degree||c.scope.categories.some(r=>r.formation===degree))))rows.push({date,label,status:date>today?'Échéance future':'Campagne non ouverte / N.R.'});
  }
  for(const c of campaigns){
    const summary=summarizeStudy(store,c.campaignId,today),entries=summary.rows.flatMap(x=>x.contribution?[x.contribution]:[]);
    let lp=null,cfa=null,cap=null,bac=null;
    if(['affectation','situation'].includes(c.kind)){
      const stock=structure=>{const cats=c.scope.categories.filter(x=>x.structure===structure);return cats.length?smAggregate(entries,cats,r=>r)?.total:null;};lp=stock('LP');cfa=stock('CFA');
    }else if(c.kind==='diplomes'){
      const admitted=degree=>{const cats=c.scope.categories.filter(x=>x.formation===degree);return cats.length?smAggregate(entries,cats,r=>r.admitted)?.total:null;};cap=admitted('CAP');bac=admitted('BAC_PRO');
    }
    rows.push({date:c.observationDate,label:smPretty(c.kind),status:summary.future?'Échéance future':summary.received+' / '+summary.expected+' validés',lp,cfa,cap,bac,id:c.campaignId});
  }
  rows.sort((a,b)=>a.date.localeCompare(b.date)||a.label.localeCompare(b.label));
  const body=smTable(details,['Date','Jalon','Collecte','LP (stock)','CFA (stock)','CAP admis','Bac pro admis','Ouvrir'],rows.map(r=>[r.date,r.label,r.status,r.lp,r.cfa,r.cap,r.bac,'']));
  rows.forEach((r,i)=>{if(r.id)body.children[i].lastElementChild.append(smButton('Voir',()=>onSelect(r.id)));});
}
