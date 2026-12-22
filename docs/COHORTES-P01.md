# Stat Cohortes P01 - candidat de qualification

## Objectif et périmètre

Première tranche verticale de la nouvelle vue Stat Cohortes : une campagne de sortie par année de cohorte, par collège d'origine, effectifs démographiques garçons/filles/total. Les données de Stat Examen sont conservées dans leur stockage existant. Les cohortes utilisent une sauvegarde et une clé de stockage locales distinctes.

Ce candidat ne reproduit pas encore les tableaux d'affectation, de parcours, d'ateliers, d'immersions, de stages ou de diplômes. Leur contrat doit être défini à partir des agrégats disponibles et de règles de périmètre confirmées. P01 ne collecte aucun nom d'élève ni autre identifiant personnel d'élève.

## Parcours (uniquement données fictives pendant la qualification)

1. Dans StatSEGPA_Portable.html, basculer sur Stat Cohortes.
2. Créer une campagne de sortie : année, date effective d'observation et liste des collèges attendus. Pour chaque ligne, indiquer un identifiant stable (conservé entre les années) suivi d'un point-virgule et du libellé du collège.
3. Télécharger une configuration individuelle pour chaque collège. Elle ne contient pas la liste des autres collèges ni aucun résultat.
4. Le déclarant ouvre StatSEGPA_Declaration.html, importe sa configuration et saisit les trois effectifs réels. Aucun champ chiffré n'est prérempli. Valeur nulle explicitement saisie acceptée; champ vide, incohérence ou échéance future bloquent l'export.
5. Transmettre le fichier de contribution via la procédure institutionnelle autorisée (à qualifier avant données réelles).
6. Importer le fichier dans la campagne correspondante, revoir son contenu puis valider. Avant validation, aucun résultat ne change. Une configuration de correction produit la révision suivante. Une révision déjà intégrée, une campagne inconnue, un collège non attendu, une valeur invalide ou un champ supplémentaire sont refusés.
7. Le tableau distingue collèges validés, manquants et échéances futures, et présente le total connu ou N.R. (aucune déclaration reçue), avec indication de couverture.
8. Sauvegarder les cohortes séparément. La restauration remplace les seules cohortes après confirmation et validation intégrale; elle ne modifie pas Stat Examen.

## Contrat P01

Fichiers JSON stricts : version 1, type sortie-segpa, identifiant de campagne déterministe par année, année, date d'observation, identifiant et libellé du collège, révision. La contribution ajoute sa date de déclaration et `counts` contenant trois entiers non négatifs `garcons`, `filles`, `total` (maximum technique de 100 000 par champ). Le total est contrôlé à la saisie et à l'import. Un JSON de configuration contient seulement le collège destinataire. Une sauvegarde de cohortes conserve les campagnes et toutes leurs révisions validées.

Seul le responsable peut autoriser l'intégration. Le formulaire ne constitue pas un mécanisme d'authentification; la validation syntaxique ne prouve pas l'exactitude des chiffres. P01 n'autorise pas de contribution partielle pour une sortie passée : un collège sans effectif exigible reste manquant.

## Confidentialité : condition de mise en service

Fichiers actuellement en clair, aucune transmission automatique, aucun service en ligne ni télémétrie, aucune cryptographie maison. L'application de déclaration est autonome et n'utilise pas le stockage global. Ne pas utiliser de données réelles avant validation des modalités institutionnelles de collecte, de transfert et de conservation, protection effective des postes et des sauvegardes, règles de diffusion des petits effectifs et recette. Ce candidat n'est pas une attestation de conformité RGPD. Les fichiers de sauvegarde sont eux aussi sensibles; les protéger.

## Qualification

- `node --test tests/cohorts.test.cjs` : tests unitaires du contrat (données uniquement fictives).
- `node scripts/build-cohort-declaration.mjs` : produit le formulaire autonome, sans dépendance d'exécution externe.
- `npm ci && npm test && npm run build` puis suite Playwright existante, incluant `e2e/cohorts.spec.cjs` : qualification intégrée obligatoire.
- `node scripts/build-cohort-declaration.mjs --preview-manager` : aperçu autonome du même contrôleur pour essais locaux, non distribué en production; ignorer ce fichier généré dans Git.
- Limitation connue : liste de collèges figée par campagne après création dans P01; la correction administrative du périmètre devra être conçue avec historique. Le référentiel général, la collecte multi-jalons, le bilan longitudinal, la transmission institutionnelle sécurisée et les indicateurs avancés restent à faire.

Ne pas fusionner avant validation du build, des non-régressions Stat Examen et du parcours dans les deux distributions.
