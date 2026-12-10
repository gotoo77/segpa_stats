# StatSEGPA Ateliers & Orientation - P01

Date de livraison : 10 décembre 2026.

## Installation et recette métier

1. Enregistrer `StatSEGPA_Ateliers_P01.html` dans un dossier stable de l'ordinateur, puis l'ouvrir avec Chrome, Edge ou Firefox. Le fichier est autonome et ne demande ni serveur ni réseau.
2. Cliquer sur **Exemple fictif**, examiner **Saisie des données** et **Bilan & historique**. Cette démonstration n'est pas un jeu de données officiel.
3. Revenir sur **Données de travail**. Toutes les valeurs sont vierges au départ ; Aniche, Somain, les ateliers, les CAP et les cohortes 2023-2025 sont préconfigurés et modifiables dans **Configuration**.
4. Sélectionner un établissement d'origine et une cohorte. Saisir un effectif unique, des participants par atelier, des orientations et des CAP obtenus. Les champs croisés restent facultatifs. Un champ vide est non renseigné ; zéro est un résultat confirmé. Les résultats futurs (cohorte 2025, juin 2027) sont distingués des données manquantes.
5. Consulter le bilan. Les indicateurs croisés ne prouvent pas de causalité ; ils dépendent du suivi des mêmes élèves. Les catégories ne sont pas additionnées sans définition de leur exclusivité. Les incohérences bloquent l'impression applicative.
6. Sauvegarder via **Sauvegarder JSON**. Fermer puis rouvrir le même fichier dans le même profil de navigateur et vérifier la persistance. Restaurer la sauvegarde et vérifier les valeurs.
7. Imprimer le bilan ou enregistrer un PDF via le navigateur ; vérifier les pages et la lisibilité.

**Important :** le stockage local d'un fichier HTML peut varier selon le navigateur et son chemin. Conserver le JSON comme sauvegarde de référence, en particulier avant un transfert, une mise à jour ou un déplacement du HTML. En cas d'alerte de stockage, exporter immédiatement. Ne pas saisir de noms d'élèves.

## État technique

- Dépôt : `gotoo77/segpa_stats`, branche `feat/ateliers-orientation-p01`, base `b8e57f6233ad521f015c787ed68332d123605920`.
- Premier commit d'implémentation : `4221a128fc1376c6590eb7e857ef606405f6e8d6`.
- Fichier : `ateliers/StatSEGPA_Ateliers_P01.html`. Blob Git `8b597a0282ed58d6305dab917a8edbc4a58a9c59`, SHA-256 `6973ceb21299817e6edf0c3edcfd1a9ee267169d2f40b352f486ac82654d1af2`.
- Choix : HTML, CSS et JavaScript natifs, sans dépendance, plutôt qu'un second pipeline React/Vite. Cette tranche de prototype est isolée de l'application DNB/CFG. Le code historique, main et la PR #2 ne sont pas modifiés.
- Les associations HAB/Bâtiment, VDL/Vente, HAS/PSR et AAGA, ERE/Production horticole / Jardinier paysagiste sont des propositions de départ à confirmer. Les participations à plusieurs ateliers ne sont pas additionnées pour calculer un effectif unique. Le périmètre des CAP obtenus doit être confirmé comme identique à la cohorte des participants.

## Validation

Dix groupes de scénarios Playwright Chromium réussis : saisie vierge, zéro explicite, participations multiples et ratios croisés ; rechargement simulé ; renommage ; blocage des données incohérentes et bornes par catégorie ; échéances ; isolation du mode fictif ; aller-retour JSON ; refus JSON malformé ; protection des références ; erreur de stockage simulée. Aucune erreur JavaScript ni requête HTTP(S) observée pendant ce parcours.

**Limite importante :** dans l'environnement de réalisation, les navigations `file://` et HTTP local étaient bloquées par la politique du navigateur (`ERR_BLOCKED_BY_ADMINISTRATOR`). Les interactions ont donc été testées avec le document chargé en mémoire et un stockage simulé. La persistance réelle et l'ouverture directe n'ont pas été validées. La recette sur le poste destinataire reste nécessaire. Firefox, rendu imprimé physique et CI distante non exécutés.

Le test de recette automatisé peut être relancé avec Python et Playwright Chromium (installation et navigateur sur un poste de développement) :

```bash
python -m pip install playwright
python -m playwright install chromium
python ateliers/tests/test_portable.py
```

Le mode explicite `--memory` teste le document chargé en mémoire et ne remplace pas l'essai réel `file://`.

## Hors périmètre P01

Graphiques avancés, diaporama et export PowerPoint, import/export Excel, intégration au tableau de bord DNB/CFG. Un rapport simple est imprimable ; ce n'est pas encore le support final de présentation. Ne pas fusionner avant recette et revue.
