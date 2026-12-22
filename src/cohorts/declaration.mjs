import { FILE_LIMIT, KIND, STUDY_LABELS, localToday, makeContribution, parseJson, validateConfig } from './contract.mjs';
import { readJsonFile, downloadJson } from './io.mjs';
import { renderStudyFields, readStudyFields } from './study-form.mjs';

export function mountDeclaration(root) {
  root.classList.add('statsegpa-cohorts');
  root.innerHTML=`
    <h1>StatSEGPA · Déclaration collège</h1>
      <p class="cohort-error">Candidat P01-P04 : données fictives uniquement tant que la recette et le canal sécurisé ne sont pas validés.</p>
    <p>Effectifs agrégés de la cohorte d’origine. Ce formulaire autonome ne contient aucune donnée consolidée.</p>
    <section><h2>1. Charger la configuration reçue</h2>
      <label for="cfg-file">Configuration de votre collège (JSON)</label><input id="cfg-file" type="file" accept=".json,application/json">
      <p id="identity" aria-live="polite">Aucune configuration chargée.</p>
    </section>
    <section><h2>2. Déclarer les effectifs observés</h2>
      <form id="declaration-form" novalidate>
        <div id="study-fields" class="cohort-grid">
          <label>Garçons<input name="garcons" type="number" min="0" max="100000" step="1" required disabled></label>
          <label>Filles<input name="filles" type="number" min="0" max="100000" step="1" required disabled></label>
          <label>Total confirmé<input name="total" type="number" min="0" max="100000" step="1" required disabled></label>
        </div>
        <div id="validation" role="status" aria-live="polite"></div>
        <button id="submit-declaration" type="submit" disabled>Exporter la déclaration (JSON)</button>
      </form>
      <p class="cohort-muted">Aucun envoi automatique. Le fichier est en clair : utilisez uniquement le canal sécurisé autorisé par votre établissement. N'ajoutez aucune donnée nominative.</p>
    </section>
  `;
  let config=null, sequence=0;
  const file=root.querySelector('#cfg-file');
  const identity=root.querySelector('#identity');
  const form=root.querySelector('#declaration-form');
  const status=root.querySelector('#validation');
  const submit=root.querySelector('#submit-declaration');
  const fields=form.querySelector('#study-fields');
  function current() {
    if (!config) throw new Error('Chargez la configuration.');
    const counts=readStudyFields(fields,config);
    return makeContribution(config,counts,localToday());
  }
  function validate() {
    try { current(); status.textContent='Déclaration cohérente. Vérifiez les chiffres avant export.'; status.className='cohort-good'; submit.disabled=false; }
    catch(e){status.textContent=String(e.message);status.className='cohort-error';submit.disabled=true;}
  }
  file.addEventListener('change',async()=>{
    const token=++sequence;
    config=null;identity.textContent='Chargement…';fields.querySelectorAll('input').forEach(x=>{x.value='';x.disabled=true;});validate();
    try {
      const parsed=validateConfig(parseJson(await readJsonFile(file.files[0],FILE_LIMIT)));
      if(token!==sequence)return;
      config=parsed;identity.textContent=parsed.college.label+' · cohorte '+parsed.year+' · '+(parsed.kind===KIND?'sortie':STUDY_LABELS[parsed.kind])+' '+parsed.observationDate+' · révision '+parsed.revision;
      renderStudyFields(fields,parsed);validate();
    }catch(e){if(token!==sequence)return;identity.textContent=String(e.message);validate();}
  });
  form.addEventListener('input',validate);
  form.addEventListener('submit',e=>{
    e.preventDefault();
    try {
      const contribution=current();
      downloadJson(contribution,'declaration-'+contribution.campaignId+'-'+contribution.college.id+'-r'+contribution.revision+'.json');
      status.textContent='Fichier préparé. Transmettez-le par le canal institutionnel autorisé.';
    }catch(error){validate();}
  });
}
