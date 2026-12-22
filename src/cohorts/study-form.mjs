import { KIND, STUDY_LABELS, DISCOVERY_MEASURES, PATH_MEASURES, pathMeasureDue, accessibleFields, domainOutsideOffer } from './contract.mjs';

// A flat DOM field list maps to strictly defined nested aggregates. Never infer a zero.
function sfNode(tag,text){const el=document.createElement(tag);if(text!==undefined)el.textContent=text;return el;}
function sfNumber(parent,label,path){
  const wrapper=sfNode('label',label),input=sfNode('input');input.type='number';input.min='0';input.max='100000';input.step='1';input.required=true;
  input.dataset.path=JSON.stringify(path);wrapper.append(input);parent.append(wrapper);return input;
}
function sfGroup(parent,title){
  const box=sfNode('fieldset');box.className='cohort-fieldset';box.append(sfNode('legend',title));parent.append(box);return box;
}
function sfTriplet(parent,path,label){
  const grid=sfNode('div');grid.className='cohort-grid';
  for(const [key,name] of [['garcons','Garçons'],['filles','Filles'],['total','Total confirmé']])sfNumber(grid,label+' : '+name,[...path,key]);
  parent.append(grid);
}
export function renderStudyFields(parent,config){
  parent.replaceChildren();
  if(config.kind===KIND){
    parent.className='cohort-grid';
    for(const [key,name] of [['garcons','Garçons'],['filles','Filles'],['total','Total confirmé']]){const x=sfNumber(parent,name,[key]);x.name=key;}
    return;
  }
  parent.className='';
  if(['affectation','situation'].includes(config.kind)){
    parent.append(sfNode('p','Répartition exclusive et exhaustive des élèves de la cohorte d’origine à ce jalon. Chaque élève figure dans une seule ligne; renseignez explicitement les zéros.'));
    sfTriplet(sfGroup(parent,'Effectif total du périmètre'),['total'],'Population');
    for(const r of config.scope.categories)sfTriplet(sfGroup(parent,r.label),['rows',r.id],r.label);
  }else if(config.kind==='decouverte'){
    parent.append(sfNode('p','Ateliers locaux : '+config.scope.local.join(', ')),sfNode('p','Champs accessibles localement et en réseau : '+accessibleFields(config.scope).join(', ')));
    sfNumber(parent,'Population de la cohorte d’origine',['population']);
    parent.append(sfNode('p','Comptez les élèves uniques pour chaque indicateur. Les différents dispositifs peuvent se chevaucher; ne les additionnez pas. Le dénominateur est le périmètre effectivement connu.'));
    for(const [id,title,denom,num] of DISCOVERY_MEASURES){
      const box=sfGroup(parent,title);
      if(!config.scope.partners.length&&['networkOffer','networkPractice','networkSpecific'].includes(id)){box.append(sfNode('p','Non applicable : aucun partenaire déclaré.'));continue;}
      sfNumber(box,denom,['measures',id,'denominator']);sfNumber(box,num,['measures',id,'numerator']);
    }
    const box=sfGroup(parent,'Journées et stages (événements, pas élèves uniques)');
    sfNumber(box,'Journées d’immersion',['immersionDays']);sfNumber(box,'Nombre de stages',['stageEvents']);
    for(const d of config.scope.domains){
      const group=sfGroup(parent,d.label+(domainOutsideOffer(config.scope,d.id)?' (hors offre accessible)':' (champ couvert)'));
      sfNumber(group,'Élèves uniques en immersion – '+d.label,['domains',d.id,'immersion']);sfNumber(group,'Élèves uniques en stage – '+d.label,['domains',d.id,'stage']);
    }
  }else if(config.kind==='diplomes'){
    parent.append(sfNode('p','Résultats de la session observée : candidats présents et admis, pas le stock en formation. Ne comptez pas les mêmes candidats deux fois pour le même diplôme.'));
    for(const r of config.scope.categories){const box=sfGroup(parent,r.label);sfTriplet(box,['rows',r.id,'present'],r.label+' présents');sfTriplet(box,['rows',r.id,'admitted'],r.label+' admis');}
  }else{
    parent.append(sfNode('p','Cumuls à la date du jalon. Déclarez directement les élèves uniques; ils peuvent appartenir à plusieurs catégories. Ne déduisez pas les transitions des variations de stocks.'));
    sfNumber(parent,'Population de la cohorte d’origine',['population']);
    for(const [id,label] of PATH_MEASURES){if(pathMeasureDue(id,config.year,config.observationDate))sfNumber(parent,label,['measures',id]);else parent.append(sfNode('p',label+' : échéance future à ce jalon.'));}
  }
}
function sfSet(root,path,value){
  let current=root;for(const k of path.slice(0,-1)){if(!Object.hasOwn(current,k))Object.defineProperty(current,k,{value:{},writable:true,enumerable:true,configurable:true});current=current[k];}
  Object.defineProperty(current,path.at(-1),{value,writable:true,enumerable:true,configurable:true});
}
export function readStudyFields(parent,config){
  const counts={};
  if(config.kind==='decouverte'){
    counts.domains={};counts.measures={};
    if(!config.scope.partners.length)for(const id of ['networkOffer','networkPractice','networkSpecific'])counts.measures[id]={status:'na'};
  }
  if(config.kind==='parcours'){counts.measures={};for(const [id] of PATH_MEASURES)if(!pathMeasureDue(id,config.year,config.observationDate))counts.measures[id]={status:'future'};}
  for(const input of parent.querySelectorAll('input[data-path]')){
    if(!/^\d+$/.test(input.value))throw new Error('Tous les effectifs doivent être renseignés par des nombres entiers (0 si confirmé).');
    sfSet(counts,JSON.parse(input.dataset.path),Number(input.value));
  }
  return counts;
}
