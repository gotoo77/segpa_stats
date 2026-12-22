import { BACKUP_LIMIT, FILE_LIMIT, KIND, STUDY_LABELS, summarizeStudy, acceptContribution, addCampaign, configFor, emptyStore, localToday, makeCampaign, parseJson, previewContribution, summarize, validateStore } from './contract.mjs';
import { readJsonFile, downloadJson } from './io.mjs';
import { mountStudyCreation, renderStudyReport, studyPreview, renderCohortTimeline } from './study-manager.mjs';

export const STORAGE_KEY='statsegpa_cohorts_v1';
function node(tag,text,className) {
  const x=document.createElement(tag);
  if(text!==undefined)x.textContent=String(text);
  if(className)x.className=className;
  return x;
}
function action(text,fn) {
  const b=node('button',text);b.type='button';b.addEventListener('click',fn);return b;
}
export function mountCohorts(root) {
  root.classList.add('statsegpa-cohorts');
  let store=emptyStore(), raw=null, loadError='', active='', pending=null, disposed=false, sequence=0;
  try {
    raw=localStorage.getItem(STORAGE_KEY);
    if(raw!==null)store=validateStore(parseJson(raw,BACKUP_LIMIT));
  }catch(e){loadError='Données cohortes illisibles ou inaccessibles. Aucune sauvegarde n’a été écrasée. Restaurez une sauvegarde vérifiée : '+e.message;}
  function save(next,restore=false) {
    if(loadError && !restore)throw new Error('Restaurez d’abord les données.');
    validateStore(next);
    const serialized=JSON.stringify(next);
    if(new TextEncoder().encode(serialized).length>BACKUP_LIMIT)throw new Error('Limite technique de sauvegarde atteinte.');
    if(localStorage.getItem(STORAGE_KEY)!==raw)throw new Error('Le stockage a changé dans un autre onglet. Rechargez la page avant de continuer.');
    localStorage.setItem(STORAGE_KEY,serialized);
    raw=serialized;store=next;loadError='';
  }
  function render(message='',error=false) {
    if(disposed)return;
    const token=++sequence;
    active=store.campaigns.some(c=>c.campaignId===active)?active:(store.campaigns.at(-1)?.campaignId||'');
    root.innerHTML=`
      <h1>Stat Cohortes</h1>
      <p class="cohort-error">Candidat P01-P04 : données fictives uniquement tant que la recette et le canal sécurisé ne sont pas validés.</p>
      <p>Collecte des sortants de troisième SEGPA par collège d'origine. Affectations, découvertes, situations et diplômes.</p>
      <div id="cohort-message" role="status" aria-live="polite"></div>
      <section>
        <h2>Sauvegarde des cohortes</h2>
        <p class="cohort-muted">Distincte de la sauvegarde Stat Examen. Conservez les fichiers dans un emplacement protégé.</p>
        <button id="backup-cohorts" type="button">Sauvegarder les cohortes (JSON)</button>
        <label for="restore-cohorts">Restaurer une sauvegarde de cohortes (JSON)</label><input id="restore-cohorts" type="file" accept=".json,application/json">
      </section>
      <section id="create-campaign">
        <h2>Ouvrir une campagne de sortie</h2>
        <form id="new-campaign" novalidate>
          <div class="cohort-grid">
            <label>Année de cohorte<input name="year" type="number" min="2000" max="2099" step="1" required></label>
            <label>Date d'observation<input name="observation" type="date" required></label>
          </div>
          <label>Collèges attendus (un par ligne, identifiant stable ; nom)<textarea name="roster" rows="4" placeholder="COL-A;Collège A&#10;COL-B;Collège B" required></textarea></label>
          <button type="submit">Créer la campagne</button>
        </form>
      </section>
      <section id="study-creation"></section>
      <section id="campaign-section">
        <h2>Suivi de la collecte</h2>
        <label for="choose-campaign">Cohorte à observer</label><select id="choose-campaign"></select>
        <p id="coverage" aria-live="polite"></p>
        <div id="study-report"></div>
        <div id="cohort-timeline"></div>
        <div id="cohort-kpis" class="cohort-grid"></div>
        <div class="cohort-table"><table><thead><tr><th>Collège</th><th>État</th><th>Garçons</th><th>Filles</th><th>Total</th><th>Action</th></tr></thead><tbody id="cohort-rows"></tbody></table></div>
        <h2 style="margin-top:24px">Importer une déclaration</h2>
        <p class="cohort-muted">Vérifiez la provenance via le canal institutionnel avant d'intégrer. Seules les déclarations validées alimentent le bilan.</p>
        <label for="import-cohort">Fichier de contribution (JSON)</label><input id="import-cohort" type="file" accept=".json,application/json">
        <div id="cohort-preview" aria-live="polite"></div>
      </section>
    `;
    const banner=root.querySelector('#cohort-message');
    function inform(msg,isError){banner.textContent=msg;banner.className=isError?'cohort-error':'cohort-good';}
    inform(loadError||message,!!loadError||error);
    const backup=root.querySelector('#backup-cohorts');
    backup.disabled=!!loadError;
    backup.addEventListener('click',()=>downloadJson(store,'statsegpa-cohortes-sauvegarde.json'));
    root.querySelector('#restore-cohorts').addEventListener('change',async e=>{
      const file=e.target.files[0];
      try{
        const candidate=validateStore(parseJson(await readJsonFile(file,BACKUP_LIMIT),BACKUP_LIMIT));
        if(disposed||token!==sequence)return;
        if(!confirm('Remplacer toutes les campagnes et contributions de cohortes ? Les données Stat Examen ne sont pas modifiées.'))return;
        save(candidate,true);pending=null;render('Sauvegarde de cohortes restaurée.');
      }catch(err){if(!disposed&&token===sequence)inform(err.message,true);}
    });
    const creation=root.querySelector('#new-campaign');
    if(loadError)creation.querySelectorAll('input,textarea,button').forEach(x=>x.disabled=true);
    creation.addEventListener('submit',e=>{
      e.preventDefault();
      try{
        const values=new FormData(creation);
        const year=String(values.get('year'));
        if(!/^\d{4}$/.test(year))throw new Error("Indiquez l'année de cohorte.");
        const roster=String(values.get('roster')).split(/\r?\n/).filter(x=>x.trim()).map(line=>{
          const parts=line.split(';');
          if(parts.length!==2)throw new Error('Chaque ligne doit contenir identifiant;nom.');
          return {id:parts[0].trim(),label:parts[1].trim()};
        });
        const c=makeCampaign(Number(year),String(values.get('observation')),roster);
        save(addCampaign(store,c));active=c.campaignId;pending=null;render('Campagne créée.');
      }catch(err){inform(err.message,true);}
    });
    if(!loadError&&store.campaigns.some(c=>c.kind===KIND))mountStudyCreation(root.querySelector('#study-creation'),store,active,c=>{save(addCampaign(store,c));active=c.campaignId;pending=null;render('Jalon créé.');},msg=>inform(msg,true));
    else root.querySelector('#study-creation').hidden=true;
    const campaign=root.querySelector('#choose-campaign');
    for(const c of store.campaigns) {
      const o=node('option','Cohorte '+c.year+(c.kind===KIND?' · Sortie':' · '+STUDY_LABELS[c.kind]+' · '+c.observationDate));o.value=c.campaignId;campaign.append(o);
    }
    campaign.value=active;campaign.disabled=!!loadError||!active;
    campaign.addEventListener('change',()=>{active=campaign.value;pending=null;render();});
    const imp=root.querySelector('#import-cohort');
    imp.disabled=!!loadError||!active;
    const cover=root.querySelector('#coverage');
    if(!active||loadError){cover.textContent=loadError?'Collecte indisponible.':'Aucune campagne. Créez une cohorte et sa liste de collèges attendus.';return;}
    const isStudy=store.campaigns.find(c=>c.campaignId===active).kind!==KIND;
    const summary=isStudy?summarizeStudy(store,active):summarize(store,active);
    renderCohortTimeline(root.querySelector('#cohort-timeline'),store,store.campaigns.find(c=>c.campaignId===active).year,id=>{active=id;pending=null;render();},localToday());
    if(isStudy)renderStudyReport(root.querySelector('#study-report'),store,summary);
    cover.textContent=summary.received+' / '+summary.expected+' collèges validés · '+summary.missing+' manquants · '+summary.future+' à échéance future · '+(summary.complete?'Collecte complète':'Collecte incomplète / en attente');
    const kpis=root.querySelector('#cohort-kpis');
    const n=summary.totals;
    if(!isStudy)for(const [label,value] of [['Élèves recensés',n?.total??'N.R.'],['Garçons recensés',n?.garcons??'N.R.'],['Filles recensées',n?.filles??'N.R.']]){
      const cell=node('div',undefined,'cohort-kpi');cell.append(node('span',label),node('strong',value));kpis.append(cell);
    }
    const rows=root.querySelector('#cohort-rows');
    if(isStudy){const header=rows.parentElement.querySelector('thead tr');header.replaceChildren(...['Collège','État','Action'].map(x=>node('th',x)));}
    for(const r of summary.rows) {
      const tr=node('tr');
      const status=r.status==='validated'?'Validé · r'+r.contribution.revision:r.status==='future'?'Échéance future':'Manquant';
      const counts=isStudy?(r.contribution?.counts?.total??null):r.contribution?.counts;
      for(const value of (isStudy?[r.college.label,status]:[r.college.label,status,counts?.garcons??'N.R.',counts?.filles??'N.R.',counts?.total??'N.R.']))tr.append(node('td',value));
      const td=node('td');td.append(action(r.contribution?'Configuration correction':'Configuration déclaration',()=>{
        try{
          const config=configFor(store,active,r.college.id);
          downloadJson(config,'configuration-'+config.campaignId+'-'+config.college.id+'-r'+config.revision+'.json');
        }catch(e){inform(e.message,true);}
      }));tr.append(td);rows.append(tr);
    }
    function showPreview(){
      const area=root.querySelector('#cohort-preview');
      area.replaceChildren();
      if(!pending)return;
      const {previous,incoming}=pending;
      area.append(node('h3','Contribution à contrôler'),node('p',incoming.college.label+' · cohorte '+incoming.year+' · révision '+incoming.revision));
      if(previous)area.append(node('p','Remplace la révision '+previous.revision+(isStudy?'': ' : '+previous.counts.total+' élèves.')));
      if(isStudy)studyPreview(area,incoming);else area.append(node('p','Garçons : '+incoming.counts.garcons+' · Filles : '+incoming.counts.filles+' · Total : '+incoming.counts.total));
      area.append(action('Valider et intégrer',()=>{
        try{
          save(acceptContribution(store,incoming));pending=null;render('Contribution validée et intégrée.');
        }catch(e){inform(e.message,true);}
      }),action('Annuler l’import',()=>{pending=null;area.replaceChildren();imp.value='';}));
    }
    let importToken=0;
    imp.addEventListener('change',async e=>{
      const seq=++importToken;pending=null;showPreview();
      try{
        const v=parseJson(await readJsonFile(e.target.files[0],FILE_LIMIT));
        if(disposed||token!==sequence||seq!==importToken)return;
        if(v?.campaignId!==active)throw new Error('Cette déclaration concerne une autre cohorte. Sélectionnez-la avant l’import.');
        pending=previewContribution(store,v);inform('Contrôles structurels réussis. Vérifiez la contribution avant validation.',false);showPreview();
      }catch(err){if(!disposed&&token===sequence&&seq===importToken)inform(err.message,true);}
    });
    showPreview();
  }
  render();
  return ()=>{disposed=true;sequence++;root.replaceChildren();root.classList.remove('statsegpa-cohorts');};
}
