import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
const root=resolve(import.meta.dirname,'..');
const read=f=>readFileSync(resolve(root,'src/cohorts',f),'utf8');
const core=read('contract.mjs'), io=read('io.mjs');
const css=read('cohorts.css');
function standalone(entry, mount, destination, title) {
  const strip=text=>text.replace(/^import .* from '\.\/(?:contract|io|study-form|study-manager)\.mjs';\n/gm,'');
  const payload=strip(read(entry==='declaration.mjs'?'study-form.mjs':'study-manager.mjs'))+'\n'+strip(read(entry));
  if(/^import /m.test(payload)||/<\/script/i.test(core+io+payload))throw new Error('Dépendance externe ou script invalide.');
  const html=`<!doctype html><html lang="fr"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; connect-src 'none'; base-uri 'none'; form-action 'none'"><title>${title}</title><style>body{margin:0;background:#f1f5f9}.cohort-dark{background:#0b1524}@media(prefers-color-scheme:dark){body{background:#0b1524}}${css}</style></head><body><main id="root"></main><script type="module">\n${core}\n${io}\n${payload}\nconst root=document.querySelector('#root');if(matchMedia('(prefers-color-scheme: dark)').matches)root.classList.add('cohort-dark');${mount}(root);\n</script></body></html>`;
  writeFileSync(destination,html);
  console.log('HTML autonome : '+destination);
}
standalone('declaration.mjs','mountDeclaration',resolve(root,'StatSEGPA_Declaration.html'),'StatSEGPA · Déclaration collège');
if(process.argv.includes('--preview-manager'))standalone('manager.mjs','mountCohorts',resolve(root,'StatSEGPA_Cohortes_P01.preview.html'),'StatSEGPA · Aperçu Stat Cohortes P01');
