# Simulateur SMIC & RGDU — France 2026 (`FrWageReformSim`)

Application web statique (100 % côté client, TypeScript + React + Tailwind CSS) permettant de simuler l’impact micro et macro-économique de réformes structurelles du SMIC, des allègements généraux de cotisations patronales (**RGDU 2026**), de la diffusion salariale (*spillover*) et d’une surcotisation patronale marginale sur les hauts salaires.

- **Démo en ligne (GitHub Pages)** : https://cypheel.github.io/FrWageReformSim/

---

## Fonctionnalités principales

- **5 scénarios préconfigurés en 1 clic**, dont le scénario calibré *« SMIC +10 % · Neutre État & PME »* (`P = 0,70`, RGDU recentrée à `2,2 SMIC`, `T_min = 0 %`, surcotisation marginale `24,0 %` au-delà de `2,5 SMIC`).
- **Onglet 1 — Courbes individuelles (1 à 5 SMIC)** : Δ net disponible, Δ superbrut, Δ solde APU, TMER, coût marginal pour `+100 €` net et fiche de paie comparée Baseline vs Réforme.
- **Onglet 2 — Focus « Effet d’aubaine RGDU »** : courbe du coefficient RGDU (marche `T_min` incluse) et gain/perte de cotisations patronales par niveau de salaire.
- **Onglet 3 — Comparateur d’entreprises (PME vs ETI vs Grand Groupe)** : décomposition exacte à 3 termes (`Hausse directe + Effet RGDU + Surcotisation = Δ Superbrut`) et éditeur interactif de pyramide salariale.
- **Onglet 4 — Bilan Macro (17 M EQTP)** : KPI en Md€/an, graphique en cascade (*waterfall*) des finances publiques (APU direct + effets induits TVA/IS optionnels) et ventilation par tranche.
- **Onglet 5 — Méthodologie** : barèmes 2026 et statistiques EQTP lus dynamiquement depuis le code source, formules, conventions et limites d’un modèle statique.
- **Glossaire interactif** (16 notions au survol/clic + modale de recherche), **partage par URL** (query params bidirectionnels) et **export CSV / JSON** de l’onglet actif.

---

## Installation & développement local

```bash
npm install
npm run dev      # Serveur de développement Vite
npm test         # Suite de tests unitaires Vitest (45 tests + invariants comptables)
npm run build    # Vérification TypeScript strict + build statique dist/
```

---

## Propriété intellectuelle, licences & non-affiliation

- **Code source** : code original publié sous licence **MIT** (voir [`LICENSE`](./LICENSE)). Aucun code tiers sous licence copyleft (tels qu’OpenFisca ou LexImpact, sous AGPLv3) n’est intégré.
- **Dépendances** : exclusivement sous licences open-source permissives (`MIT` pour React, Vite, Tailwind CSS, Vitest, tsx ; `Apache-2.0` pour TypeScript). Tous les graphiques SVG sont implémentés en interne sans bibliothèque tierce propriétaire.
- **Barèmes et données publiques** :
  - Les taux, seuils et formules de législation sociale et fiscale France 2026 (SMIC, PASS, RGDU, cotisations URSSAF / Agirc-Arrco, barème IR DGFiP, Prime d’activité CAF) proviennent de textes législatifs et réglementaires officiels français (actes officiels libres de droits).
  - La distribution nationale de `17 000 000 EQTP` (`src/data/distributions.ts`) est une **distribution synthétique originale** calibrée sur les déciles publics publiés par l’**INSEE (Base Tous Salariés)** sous **Licence Ouverte / Open License v2.0 (Etalab)** ; aucune micro-donnée brute n’est redistribuée.
- **Absence d’affiliation** : ce projet est un outil pédagogique et analytique indépendant, sans aucun lien ni affiliation avec l’État français, l’Assemblée nationale, l’URSSAF, la DGFiP, la CAF, l’INSEE ou Agirc-Arrco. Les résultats simulés ne se substituent pas aux simulateurs officiels.
