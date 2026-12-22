# Stat Cohortes : candidat P02 à P04

Périmètre du candidat : données synthétiques, même branche de développement que P01, aucune modification de Stat Examen. Les deux HTML restent autonomes, sans dépendance distante pour le formulaire. La version 1 des configurations et sauvegardes P01 reste lisible; les nouvelles contributions utilisent le contrat 2 et les campagnes sont des instantanés immuables. Les anciens programmes P01 seuls ne lisent pas les nouvelles campagnes : sauvegarder avant toute mise à niveau.

## P02 - Affectations et situations

Créer d'abord la campagne de sortie et les collèges attendus. Ouvrir une nouvelle famille dans Stat Cohortes. Le référentiel est éditable avant création; les sept colonnes sont identifiant stable, libellé, type de structure, diplôme, situation, identifiant d'établissement et identifiant de spécialité. Un établissement peut proposer plusieurs diplômes. Un code peut être ajouté ou retiré d'une prochaine campagne; la révision d'une contribution utilise le référentiel d'origine. Les catégories exclusives doivent couvrir le périmètre défini; absence à l'entrée est une situation observée, pas une affectation anticipée. Les sommes G/F et les répartitions sont contrôlées. Les différences avec l'effectif de sortie déclenchent un avertissement, jamais une correction implicite.

## P03 - Découverte professionnelle

Deux champs locaux par collège, accès aux champs du partenaire déclarés explicitement et directionnels, dédoublonnage des champs accessibles, domaines et correspondances explicites. Le formulaire ne reçoit que l'offre du collège concerné (avec les accès partenaires utiles). Treize indicateurs déclarés directement par croisement agrégé avec numérateur et dénominateur connu; participation, concordances locales/réseau/pratique, apport réseau spécifique, immersions et stages, concordance globale en union dédoublonnée. Les indicateurs réseau sont non applicables en l'absence de partenaire. Les journées et événements ne sont pas assimilés aux élèves uniques. Des domaines peuvent être ajoutés au référentiel; les champs correspondants permettent de classifier un domaine vis-à-vis de l'offre locale ET partenaire. La participation connue, les croisements et la portée de l'offre doivent être calculés à la source, selon les définitions; les chiffres du formulaire ne prouvent pas de causalité.

## P04 - Suivi longitudinal

Campagnes datées de situation, résultats de session et parcours cumulatifs. Le calendrier nominal retient le 30 juin N+2 pour CAP et N+3 pour bac pro, convention de fin de mois à valider métier. Les diplômes dont l'échéance nominale n'est pas atteinte ne sont pas inclus dans le référentiel de résultats de la session. N+3 et au-delà permettent d'observer les sessions supplémentaires. Préserver la distinction entre présents, admis, diplômés uniques, diplômes obtenus, et transitions. Le rapport de stocks et le rapport admis / novembre N utilisent seulement les collèges validés communs et les codes de structure/formation (et d'établissement lorsqu'indiqué); un rapport > 100 % est possible. Les taux de réussite sont pondérés par les effectifs de candidats. Chronologie de la cohorte : jalons attendus, campagnes réellement ouvertes, couverture et effectifs connus, aucun cumul entre dates.

## Mode opératoire de recette (données fictives)

1. Ouvrir StatSEGPA_Portable.html puis Stat Cohortes. Créer une cohorte avec des collèges fictifs et une date passée.
2. Ouvrir une campagne de suivi. Choisir la famille, la date et contrôler son référentiel. Dans la liste de collecte, télécharger la configuration du collège.
3. Ouvrir StatSEGPA_Declaration.html séparément, charger la configuration, saisir les agrégats. Les champs numériques sont vides; la validation bloque une absence ou une incohérence. Le zéro doit être confirmé.
4. Télécharger le JSON de déclaration, importer dans le bilan, vérifier les effectifs, puis valider. Les corrections ont une révision incrémentée. Pour un bilan futur, ouvrir la campagne datée mais ne pas déclarer de résultats anticipés.
5. Contrôler la chronologie, les taux et la couverture. Tester sauvegarde et restauration avant toute exploitation ultérieure.

## Limites de ce candidat

- Les référentiels sont administrés par instantané de campagne (édition tabulaire texte, copier le précédent); pas de catalogue global ni de fusion/reclassification historique automatique.
- Les catégories numériques obligatoires ne supportent pas encore une transmission partielle par case avec motif. Un collège non répondant reste manquant; les dénominateurs connus de découverte mesurent la couverture, et le réseau sans partenaire est non applicable.
- Pas de rapprochement individuel, ni d'inférence de trajectoire. Les croisements et cumuls sont à fournir par les collèges. Le dictionnaire métier doit être confirmé sur des tableaux synthétiques représentatifs.
- La chronologie et les tableaux sont exploitables, mais la reproduction graphique exacte du bilan PDF et les exports de rapport restent à qualifier. Les contrôles de rapprochement sont des alertes, pas une preuve d'exhaustivité.
- Le stockage local et les fichiers JSON ne sont pas chiffrés. Pas d'authentification de l'émetteur ni de transfert automatique. P05 doit qualifier canal, protection des sauvegardes, habilitations, conservation et diffusion. Aucune donnée réelle avant validation institutionnelle.
- Les nouvelles campagnes et leur historique sont sauvegardés avec P01 dans le même store; aucune migration des données Stat Examen.
