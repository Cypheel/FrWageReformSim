# Spécification Technique — Simulateur d'Impact des Réformes du SMIC et des Cotisations (France 2026)

## 1. Objectif du projet
Construire une application web statique (100 % côté client) permettant de simuler l'impact d'une réforme du SMIC et des allègements de cotisations patronales (RGDU) sur :
1. **Les ménages** : salaire brut, net avant impôt, net après IR, prestations sociales (Prime d'activité, APL simplifiée), **revenu net disponible** et taux marginal effectif de prélèvement (TMER).
2. **Les employeurs** : coût total employeur (superbrut), décomposé entre hausse directe des salaires et variation d'allègements (mise en évidence de l'**effet d'aubaine RGDU** sur les salaires supérieurs au SMIC selon la taille et la pyramide salariale de l'entreprise).
3. **Les finances publiques (APU : État + Sécurité sociale + Unédic)** : recettes directes (cotisations + CSG/CRDS + IR), dépenses sociales (Prime d'activité + APL), et effets induits activables (retour TVA sur consommation, effet Impôt sur les Sociétés sur la masse salariale).

---

## 2. Stack technique & Architecture
- **Frontend** : React 19 + TypeScript (strict) + Vite + Tailwind CSS.
- **Graphiques** : Recharts (ou Apache ECharts) avec tooltips interactifs comparant `Baseline` vs `Réforme`.
- **Tests** : Vitest (tests unitaires obligatoires sur le moteur de calcul et les invariants comptables).
- **Séparation stricte** :
  ```text
  src/
  ├── engine/               # Logique métier PURE (zéro import React/DOM)
  │   ├── types.ts          # Contrats de données & interfaces
  │   ├── params2026.ts     # Barèmes officiels France 2026 (baseline)
  │   ├── spillover.ts      # Transformation du brut (SMIC + diffusion salariale)
  │   ├── payroll.ts        # Superbrut, cotisations patronales/salariales, RGDU, CSG/CRDS
  │   ├── incomeTax.ts      # Impôt sur le revenu (quotient familial, barème, décote)
  │   ├── benefits.ts       # Prime d'activité 2026 + APL simplifiée
  │   ├── simulator.ts      # Pipeline individuel complet + solde APU + TMER
  │   └── aggregate.ts      # Agrégation par profil d'entreprise & distribution nationale
  ├── data/
  │   ├── presets.ts        # Scénarios de réforme préconfigurés
  │   └── distributions.ts  # Pyramides salariales types (PME, Grande Entreprise, France EQTP)
  ├── components/           # Composants UI (Sliders, KPI cards, Charts, Tableaux)
  └── tests/                # Tests Vitest (cas URSSAF 2026 + invariants comptables)
  ```
- **Convention de calcul** : tous les calculs internes du moteur s'effectuent en **euros annuels** (temps plein 35h = 151,67 h/mois, 1 820 h/an), avec conversion mensuelle (`÷ 12`) uniquement pour l'affichage et les prestations mensuelles (Prime d'activité, APL).

---

## 3. Constantes de référence — Législation France 2026 (`params2026.ts`)

Toutes ces valeurs doivent être stockées dans un objet typé `LegislationParams` clonable et surchargeable par l'utilisateur.

### 3.1 Seuils généraux 2026
- `smicHoraireJan2026`: `12.02` € → `smicMensuelJan2026`: `1823.03` € → `smicAnnuelRefRgdu`: `21876.40` € (`12.02 * 1820`, référence légale RGDU 2026).
- `smicHoraireActuel`: `12.51` € (en vigueur au 1er décembre 2026) → `smicMensuelActuel`: `1897.35` € → `smicAnnuelActuel`: `22768.20` €.
- `pass`: `48060` €/an (`pmss`: `4005` €/mois).

### 3.2 Cotisations patronales de droit commun (hors RGDU)
- Maladie : `0.1300` (sur totalité du brut)
- Vieillesse plafonnée : `0.0855` (jusqu'à 1 PASS)
- Vieillesse déplafonnée : `0.0211` (totalité)
- Allocations familiales : `0.0525` (totalité)
- Assurance chômage : `0.0400` (jusqu'à 4 PASS) + AGS `0.0025` (jusqu'à 4 PASS)
- AT/MP (taux moyen paramétrable) : `0.0200` (part mutualisée éligible RGDU plafonnée à `0.0049`)
- CSA (Contribution Solidarité Autonomie) : `0.0030` (totalité)
- FNAL : `0.0010` (entreprise < 50 salariés, plafonné à 1 PASS) ou `0.0050` (≥ 50 salariés, totalité)
- Retraite complémentaire Agirc-Arrco + CEG + CET :
  - Tranche 1 (≤ 1 PASS) : `0.0472` (retraite) + `0.0129` (CEG) = `0.0601`
  - Tranche 2 (1 à 8 PASS) : `0.1295` (retraite) + `0.0162` (CEG) = `0.1457`
  - CET (si brut > 1 PASS) : `0.0021` (totalité jusqu'à 8 PASS)
- Autres contributions paramétrables (formation, taxe apprentissage, versement mobilité, mutuelle patronale) : regroupées dans un paramètre `autresCotisationsPatronalesTaux` (par défaut `0.0250` pour < 50 sal., `0.0400` pour ≥ 50 sal. incluant versement mobilité moyen).

### 3.3 Réduction Générale Dégressive Unique (RGDU 2026)
Pour une rémunération annuelle brute `R` strictement inférieure à `seuilMultiple * smicRef` :

$$C = T_{\min} + T_{\delta} \times \left[ \frac{1}{\text{seuilMultiple} - 1} \times \left( \frac{\text{seuilMultiple} \times \text{smicRef}}{R} - 1 \right) \right]^P$$

- Contraintes :
  - Si `R >= seuilMultiple * smicRef` → `C = 0`.
  - Si `R <= smicRef` → `C = T_min + T_delta` (plafonnement au taux maximal).
  - Arrondi légal du coefficient `C` à 4 décimales (`Math.round(C * 10000) / 10000`).
  - Montant annuel de la RGDU = `R * C`, plafonné aux cotisations patronales éligibles effectivement dues.
- Valeurs par défaut 2026 :
  - `seuilMultiple`: `3.0`
  - `P` (exposant de convexité) : `1.75`
  - `T_min`: `0.0200`
  - `T_delta`: `0.3781` (< 50 salariés → max `0.3981`) ou `0.3821` (≥ 50 salariés → max `0.4021`).
- **Paramètre clé de la réforme** : `indexRgduOnNewSmic: boolean`
  - Si `false` (comportement législatif de gel en cours d'année 2026) : `smicRef` reste figé à `21876.40 €` (ou à la valeur choisie avant réforme).
  - Si `true` (indexation mécanique) : `smicRef` prend la valeur du nouveau SMIC réformé.

### 3.4 Cotisations salariales & CSG/CRDS
- Vieillesse plafonnée : `0.0690` (≤ 1 PASS)
- Vieillesse déplafonnée : `0.0040` (totalité)
- Agirc-Arrco + CEG + CET (part salariale) :
  - Tranche 1 (≤ 1 PASS) : `0.0315` + `0.0086` = `0.0401`
  - Tranche 2 (1 à 8 PASS) : `0.0864` + `0.0108` = `0.0972`
  - CET (si brut > 1 PASS) : `0.0014` (≤ 8 PASS)
- Assiette CSG/CRDS : `0.9825 * min(R, 4 * PASS) + max(0, R - 4 * PASS)`
  - CSG déductible : `0.0680`
  - CSG non déductible : `0.0240`
  - CRDS non déductible : `0.0050`
- **Net avant IR** = `Brut - CotisSalariales - CSG_deductible - CSG_non_deductible - CRDS`
- **Net imposable** = `Net avant IR + CSG_non_deductible + CRDS` (+ part patronale mutuelle si activée)
- **Montant Net Social (MNS)** ≈ `Net avant IR` (en V1, hors primes/mutuelle optionnelle).

### 3.5 Impôt sur le revenu (barème 2026)
1. Abattement forfaitaire frais professionnels de `10 %` (plancher `479 €`, plafond `14 426 €`) appliqué au `netImposable` de chaque salarié du foyer → `revenuNetImposableFoyer`.
2. Quotient familial : division par le nombre de parts `N` (avec plafonnement de l'avantage fiscal lié aux demi-parts enfants : `1 791 €` par demi-part, `4 224 €` pour la première part parent isolé — paramétrables).
3. Barème progressif par part :
   - `0` à `11 600 €` : `0 %`
   - `11 600` à `29 579 €` : `11 %`
   - `29 579` à `84 577 €` : `30 %`
   - `84 577` à `181 917 €` : `41 %`
   - `> 181 917 €` : `45 %`
4. Décote (applicable si `impotBrut > 0`) :
   - `plafondDecote` = `897 €` (célibataire/parent isolé) ou `1 483 €` (couple).
   - `decote = Math.max(0, plafondDecote - 0.4525 * impotBrut)`
   - `impotNet = Math.max(0, impotBrut - decote)`
5. Seuil de mise en recouvrement : si `impotNet < 61 €`, alors `impotNet = 0`.

### 3.6 Prestations sociales (`benefits.ts`)
- **Prime d'activité (formule 2026, calcul mensuel puis × 12)** :
  - `montantForfaitaireBase` = `638.28 €` (majoré selon profil : ×1.00 célibataire, ×1.50 couple sans enfant ou parent + 1 enfant, ×1.80 couple 1 enfant, ×2.10 couple 2 enfants ; majoration isolement si parent isolé).
  - `penteRevenusPro` = `0.5985` (59,85 % du MNS mensuel du foyer).
  - `bonificationIndividuelle` (par actif du foyer, sur son MNS mensuel `m`) :
    - Nulle si `m <= 709.18 €` (≈ 0,5 SMIC net).
    - Croissance linéaire entre `709.18 €` et `1 443 €` jusqu'au plafond mensuel (paramétrable, par défaut `175 €` — intégrant la revalorisation d'avril 2026).
    - Constante au plafond au-delà de `1 443 €`.
  - `forfaitLogement` (si locataire avec APL ou propriétaire) : `76.59 €` (1 pers.), `153.19 €` (2 pers.), `189.57 €` (3+ pers.). `0 €` si locataire sans APL.
  - Formule : `prime = max(0, montantForfaitaireMajore + 0.5985 * mnsFoyer + sum(bonifications) - mnsFoyer - forfaitLogement)`.
  - Seuil de versement : si `prime < 15 €`, alors `prime = 0`.
- **APL (module simplifié activable)** :
  - Implémenter une courbe paramétrable (loyer de référence zone 2, participation personnelle minimale `P0` + pente sur ressources `Rp - R0`) activable via checkbox « Inclure APL (locataire) » pour visualiser la perte d'APL près du SMIC sans alourdir la V1 avec les 3 zones géographiques complètes.

---

## 4. Mécanismes de réforme & Modèle de diffusion (`spillover.ts`)

Le panneau de réforme expose un objet `ReformConfig` :
- `newSmicMensuel`: montant cible en € (ou variation en % de `-10 %` à `+30 %`).
- `indexRgduOnNewSmic`: `boolean` (**interrupteur central**).
- `rgduOverride`: overrides optionnels sur `seuilMultiple` (ex: 1.6 à 3.5), `P` (0.5 à 3.0), `T_min`, `T_max`, ou suppression complète de la RGDU.
- `spilloverMode`:
  1. `'none'` (**Tassement**) : `brutReforme = Math.max(brutInitial, newSmicAnnuel)`.
  2. `'linear_decay'` (**Diffusion dégressive jusqu'à un plafond `spilloverCapSmic`**, ex. `2.0 SMIC`) :
     - Si `brutInitial <= smicInitial` : remonte à `newSmicAnnuel`.
     - Si `smicInitial < brutInitial < cap` : hausse proportionnelle décroissant linéairement de `deltaSmicPct * transmissionRate` à `0` au plafond `cap`.
     - Au-delà de `cap` : `brutReforme = brutInitial`.
  3. `'proportional'` (**Indexation générale**) : tous les salaires augmentent du même % que le SMIC.
- `includeVatFeedback`: `boolean` (taux de retour TVA sur Δ net disponible, par défaut `0.12`, pondéré par une propension à consommer décroissante avec le revenu : `0.95` à 1 SMIC → `0.50` à 5 SMIC).
- `includeCitFeedback`: `boolean` (effet Impôt sur les Sociétés au taux de `0.25` appliqué à `-Δ superbrut` pour la fraction d'entreprises bénéficiaires, par défaut `0.70` → taux effectif `17,5 %`).

---

## 5. Agrégation Entreprises & Macro (`aggregate.ts`)

### 5.1 Profils d'entreprises préconfigurés (et éditables)
1. **PME Commerce / Restauration (< 50 sal.)** : forte concentration entre `1.0` et `1.3 SMIC` (65 % des effectifs).
2. **PME / ETI Industrielle (≥ 50 sal.)** : distribution centrée sur `1.2` à `2.2 SMIC`.
3. **Grande Entreprise Services / Tech (≥ 50 sal.)** : très peu de smicards (5 %), forte masse entre `1.5` et `3.0 SMIC` (60 %) et `> 3.0 SMIC` (35 %).

### 5.2 Agrégation Nationale (Population synthétique)
- Distribution des salariés du secteur privé en EQTP (`~17 millions` d'EQTP) répartie en 25 à 30 tranches fines de salaire brut entre `1.0 SMIC` et `6.0+ SMIC`, ventilée `< 50 salariés` / `≥ 50 salariés`.

---

## 6. Tests obligatoires & Critères d'acceptation (`src/tests/`)

1. **Validation RGDU officielle 2026 (Service-Public / URSSAF)** :
   - `R = 21 876,40 €` (1 SMIC janv. 2026), `< 50 sal.` → `C === 0.3981`, réduction `≈ 8 708,99 €`.
   - `R = 21 876,40 €`, `≥ 50 sal.` → `C === 0.4021`, réduction `≈ 8 796,50 €`.
   - `R = 42 000 €` (3 500 €/mois), `< 50 sal.` → `C === 0.0610`.
   - `R = 65 629,20 €` (3 SMIC janv. 2026) → `C === 0`.
2. **Validation de la thèse (Test d'effet d'aubaine)** :
   - Avec `newSmic = +10 %`, `indexRgduOnNewSmic = true`, `spilloverMode = 'none'` : pour un salarié à `2.0 SMIC`, vérifier que `deltaBrut === 0`, `deltaNetDispo === 0`, `deltaSuperbrut < 0` et `deltaSoldeApu < 0`.
   - Avec `indexRgduOnNewSmic = false` : pour ce même salarié à `2.0 SMIC`, vérifier que `deltaSuperbrut === 0`.
3. **Invariant de conservation comptable (sur 50 niveaux de salaire de 1 à 6 SMIC)** :
   - Avant effets induits (TVA/IS désactivés) : `Math.abs(superbrut - (netDisponible + soldeApuDirect)) < 0.01`
   - En différentiel : `Math.abs(deltaSuperbrut - (deltaNetDisponible + deltaSoldeApuDirect)) < 0.01`
