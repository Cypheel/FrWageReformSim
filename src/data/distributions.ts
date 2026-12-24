export type CompanySize = 'under50' | 'over50';

export type HouseholdProfileId =
  | 'single'
  | 'couple_biactive'
  | 'single_parent_1child'
  | 'couple_2children';

/**
 * Tranche de la distribution nationale des salaires privés en EQTP.
 * Les bornes sont exprimées en multiples du SMIC mensuel actif de référence (1 897,35 € en déc. 2026).
 */
export interface NationalWageBracket {
  id: string;
  label: string;
  minSmic: number;
  maxSmic: number | null; // null pour la dernière tranche ouverte
  midpointSmic: number;
  /** Effectif en Équivalents Temps Plein (unités, somme exacte = 17_000_000) */
  eqtp: number;
  /** Part des salariés de cette tranche employés dans des entreprises de < 50 salariés (0..1) */
  shareUnder50: number;
}

/**
 * Ligne d'effectif pour un profil d'entreprise type (éditable dans l'onglet 3).
 */
export interface CompanyWageRow {
  id: string;
  roleLabel: string;
  smicMultiple: number;
  headcount: number;
}

export interface CompanyArchetype {
  id: 'pme_commerce' | 'eti_industrie' | 'ge_services';
  name: string;
  shortName: string;
  description: string;
  companySize: CompanySize;
  /** Effectif total de référence (somme des headcount) */
  totalHeadcount: number;
  rows: CompanyWageRow[];
}

export interface MacroHouseholdWeight {
  profile: HouseholdProfileId;
  label: string;
  /** Poids dans la population salariée EQTP (somme exacte = 1.0) */
  weight: number;
  /**
   * Pour les foyers bi-actifs (ex: couple_biactive, couple_2children avec 2 actifs),
   * indiquer 2 afin que aggregate.ts simule un foyer symétrique (2 × salaire de la tranche)
   * et divise IR + prestations par 2 : l'invariant comptable par EQTP reste exact.
   */
  activeEarners: 1 | 2;
}

/**
 * Distribution synthétique du secteur privé français (17 000 000 EQTP).
 * Calibrée sur les déciles INSEE (Base Tous Salariés) :
 * D1 ≈ 1,02 SMIC | Médiane ≈ 1,53 SMIC | Moyenne ≈ 1,86 SMIC | D9 ≈ 3,08 SMIC.
 * Maillage resserré autour de 1,0–1,25 SMIC (diffusion) et 2,90–3,35 SMIC (falaise RGDU).
 */
export const NATIONAL_DISTRIBUTION_EQTP: readonly NationalWageBracket[] = [
  { id: 'b01', label: '1,00 – 1,02 SMIC', minSmic: 1.00, maxSmic: 1.02, midpointSmic: 1.005, eqtp: 1_650_000, shareUnder50: 0.62 },
  { id: 'b02', label: '1,02 – 1,06 SMIC', minSmic: 1.02, maxSmic: 1.06, midpointSmic: 1.040, eqtp:   850_000, shareUnder50: 0.58 },
  { id: 'b03', label: '1,06 – 1,12 SMIC', minSmic: 1.06, maxSmic: 1.12, midpointSmic: 1.090, eqtp:   900_000, shareUnder50: 0.56 },
  { id: 'b04', label: '1,12 – 1,18 SMIC', minSmic: 1.12, maxSmic: 1.18, midpointSmic: 1.150, eqtp:   900_000, shareUnder50: 0.54 },
  { id: 'b05', label: '1,18 – 1,25 SMIC', minSmic: 1.18, maxSmic: 1.25, midpointSmic: 1.215, eqtp:   950_000, shareUnder50: 0.52 },
  { id: 'b06', label: '1,25 – 1,32 SMIC', minSmic: 1.25, maxSmic: 1.32, midpointSmic: 1.285, eqtp:   900_000, shareUnder50: 0.50 },
  { id: 'b07', label: '1,32 – 1,40 SMIC', minSmic: 1.32, maxSmic: 1.40, midpointSmic: 1.360, eqtp:   950_000, shareUnder50: 0.48 },
  { id: 'b08', label: '1,40 – 1,48 SMIC', minSmic: 1.40, maxSmic: 1.48, midpointSmic: 1.440, eqtp:   900_000, shareUnder50: 0.46 },
  { id: 'b09', label: '1,48 – 1,56 SMIC', minSmic: 1.48, maxSmic: 1.56, midpointSmic: 1.520, eqtp:   850_000, shareUnder50: 0.44 },
  { id: 'b10', label: '1,56 – 1,65 SMIC', minSmic: 1.56, maxSmic: 1.65, midpointSmic: 1.605, eqtp:   800_000, shareUnder50: 0.43 },
  { id: 'b11', label: '1,65 – 1,75 SMIC', minSmic: 1.65, maxSmic: 1.75, midpointSmic: 1.700, eqtp:   750_000, shareUnder50: 0.41 },
  { id: 'b12', label: '1,75 – 1,85 SMIC', minSmic: 1.75, maxSmic: 1.85, midpointSmic: 1.800, eqtp:   680_000, shareUnder50: 0.40 },
  { id: 'b13', label: '1,85 – 2,00 SMIC', minSmic: 1.85, maxSmic: 2.00, midpointSmic: 1.925, eqtp:   820_000, shareUnder50: 0.38 },
  { id: 'b14', label: '2,00 – 2,15 SMIC', minSmic: 2.00, maxSmic: 2.15, midpointSmic: 2.075, eqtp:   700_000, shareUnder50: 0.37 },
  { id: 'b15', label: '2,15 – 2,30 SMIC', minSmic: 2.15, maxSmic: 2.30, midpointSmic: 2.225, eqtp:   600_000, shareUnder50: 0.35 },
  { id: 'b16', label: '2,30 – 2,50 SMIC', minSmic: 2.30, maxSmic: 2.50, midpointSmic: 2.400, eqtp:   680_000, shareUnder50: 0.34 },
  { id: 'b17', label: '2,50 – 2,70 SMIC', minSmic: 2.50, maxSmic: 2.70, midpointSmic: 2.600, eqtp:   560_000, shareUnder50: 0.33 },
  { id: 'b18', label: '2,70 – 2,90 SMIC', minSmic: 2.70, maxSmic: 2.90, midpointSmic: 2.800, eqtp:   480_000, shareUnder50: 0.32 },
  { id: 'b19', label: '2,90 – 3,00 SMIC', minSmic: 2.90, maxSmic: 3.00, midpointSmic: 2.950, eqtp:   230_000, shareUnder50: 0.31 },
  { id: 'b20', label: '3,00 – 3,15 SMIC', minSmic: 3.00, maxSmic: 3.15, midpointSmic: 3.075, eqtp:   270_000, shareUnder50: 0.30 },
  { id: 'b21', label: '3,15 – 3,35 SMIC', minSmic: 3.15, maxSmic: 3.35, midpointSmic: 3.250, eqtp:   280_000, shareUnder50: 0.29 },
  { id: 'b22', label: '3,35 – 3,65 SMIC', minSmic: 3.35, maxSmic: 3.65, midpointSmic: 3.500, eqtp:   320_000, shareUnder50: 0.28 },
  { id: 'b23', label: '3,65 – 4,10 SMIC', minSmic: 3.65, maxSmic: 4.10, midpointSmic: 3.875, eqtp:   330_000, shareUnder50: 0.27 },
  { id: 'b24', label: '4,10 – 4,80 SMIC', minSmic: 4.10, maxSmic: 4.80, midpointSmic: 4.450, eqtp:   290_000, shareUnder50: 0.26 },
  { id: 'b25', label: '4,80 – 6,00 SMIC', minSmic: 4.80, maxSmic: 6.00, midpointSmic: 5.350, eqtp:   210_000, shareUnder50: 0.25 },
  { id: 'b26', label: '6,00 SMIC et plus', minSmic: 6.00, maxSmic: null, midpointSmic: 7.500, eqtp:   150_000, shareUnder50: 0.24 },
];

export const TOTAL_NATIONAL_EQTP = 17_000_000;

/**
 * Pondération démographique utilisée par défaut dans l'agrégation macro (onglet 4)
 * pour éviter les biais d'un calcul 100 % « célibataire » sur l'IR et la Prime d'activité.
 */
export const MACRO_HOUSEHOLD_WEIGHTS: readonly MacroHouseholdWeight[] = [
  { profile: 'single',               label: 'Célibataire',            weight: 0.40, activeEarners: 1 },
  { profile: 'couple_biactive',      label: 'Couple bi-actif',        weight: 0.35, activeEarners: 2 },
  { profile: 'single_parent_1child', label: 'Parent isolé (1 enf.)',  weight: 0.10, activeEarners: 1 },
  { profile: 'couple_2children',     label: 'Couple bi-actif (2 enf.)', weight: 0.15, activeEarners: 2 },
];

/**
 * Propension marginale à consommer utilisée pour le retour TVA optionnel,
 * interpolée linéairement entre les points clés selon le multiple de SMIC initial.
 */
export const MARGINAL_PROPENSITY_TO_CONSUME: ReadonlyArray<{ smicMultiple: number; mpc: number }> = [
  { smicMultiple: 1.0, mpc: 0.95 },
  { smicMultiple: 1.5, mpc: 0.88 },
  { smicMultiple: 2.0, mpc: 0.78 },
  { smicMultiple: 3.0, mpc: 0.65 },
  { smicMultiple: 5.0, mpc: 0.50 },
];

/**
 * 3 archétypes d'entreprises pour le comparateur (onglet 3).
 * Conçus pour contraster l'exposition à la hausse directe du SMIC vs l'effet d'aubaine RGDU.
 */
export const COMPANY_ARCHETYPES: readonly CompanyArchetype[] = [
  {
    id: 'pme_commerce',
    name: 'PME Commerce / Restauration',
    shortName: 'PME Commerce',
    description: '25 salariés (< 50), 64 % des effectifs entre 1,0 et 1,3 SMIC : très exposée à la hausse directe du plancher.',
    companySize: 'under50',
    totalHeadcount: 25,
    rows: [
      { id: 'c1', roleLabel: 'Employés polyvalents / service',   smicMultiple: 1.00, headcount: 8 },
      { id: 'c2', roleLabel: 'Équipiers confirmés / commis',     smicMultiple: 1.10, headcount: 5 },
      { id: 'c3', roleLabel: 'Vendeurs qualifiés / chefs rang',  smicMultiple: 1.25, headcount: 3 },
      { id: 'c4', roleLabel: 'Cuisiniers / responsables équipe', smicMultiple: 1.50, headcount: 4 },
      { id: 'c5', roleLabel: 'Adjoints / chef de cuisine',       smicMultiple: 1.85, headcount: 3 },
      { id: 'c6', roleLabel: 'Direction / gérant salarié',       smicMultiple: 2.40, headcount: 2 },
    ],
  },
  {
    id: 'eti_industrie',
    name: 'PME / ETI Industrielle',
    shortName: 'ETI Industrie',
    description: '150 salariés (≥ 50), cœur de pyramide entre 1,2 et 2,2 SMIC (76 % des effectifs) : sensible à la diffusion salariale et à la pente RGDU.',
    companySize: 'over50',
    totalHeadcount: 150,
    rows: [
      { id: 'i1', roleLabel: 'Opérateurs débutants / logistique', smicMultiple: 1.02, headcount: 15 },
      { id: 'i2', roleLabel: 'Opérateurs qualifiés',              smicMultiple: 1.20, headcount: 30 },
      { id: 'i3', roleLabel: 'Techniciens production / maint.',   smicMultiple: 1.45, headcount: 36 },
      { id: 'i4', roleLabel: 'Chefs atelier / tech. supérieurs',  smicMultiple: 1.80, headcount: 30 },
      { id: 'i5', roleLabel: 'Ingénieurs / fonctions support',    smicMultiple: 2.20, headcount: 18 },
      { id: 'i6', roleLabel: 'Ingénieurs seniors / responsables', smicMultiple: 2.80, headcount: 12 },
      { id: 'i7', roleLabel: 'Direction / cadres dirigeants',     smicMultiple: 3.80, headcount:  9 },
    ],
  },
  {
    id: 'ge_services',
    name: 'Grande Entreprise Services / Tech',
    shortName: 'Grand Groupe Tech',
    description: '1 000 salariés (≥ 50), seulement 5 % au SMIC, 60 % entre 1,5 et 3,0 SMIC et 35 % au-delà : bénéficiaire typique d’une RGDU indexée.',
    companySize: 'over50',
    totalHeadcount: 1000,
    rows: [
      { id: 'g1', roleLabel: 'Accueil / services généraux',       smicMultiple: 1.00, headcount:  50 },
      { id: 'g2', roleLabel: 'Chargés de clientèle / assistants', smicMultiple: 1.55, headcount: 120 },
      { id: 'g3', roleLabel: 'Consultants / développeurs juniors', smicMultiple: 1.95, headcount: 180 },
      { id: 'g4', roleLabel: 'Ingénieurs / chefs de projet',      smicMultiple: 2.40, headcount: 180 },
      { id: 'g5', roleLabel: 'Managers / experts (sous 3 SMIC)',  smicMultiple: 2.85, headcount: 120 },
      { id: 'g6', roleLabel: 'Cadres seniors / tech leads',       smicMultiple: 3.40, headcount: 150 },
      { id: 'g7', roleLabel: 'Directeurs de département',         smicMultiple: 4.30, headcount: 120 },
      { id: 'g8', roleLabel: 'Direction générale / top experts',  smicMultiple: 6.00, headcount:  80 },
    ],
  },
];

export interface NationalDistributionStats {
  totalEqtp: number;
  bracketCount: number;
  shareUnder50: number;
  shareOver50: number;
  d1Smic: number;
  medianSmic: number;
  meanSmic: number;
  d9Smic: number;
  d9OverD1: number;
  eqtpUnder3Smic: number;
  shareUnder3Smic: number;
}

function interpolateQuantileSmic(
  brackets: readonly NationalWageBracket[],
  totalEqtp: number,
  quantile: number,
): number {
  const target = quantile * totalEqtp;
  let cumulative = 0;

  for (const b of brackets) {
    const next = cumulative + b.eqtp;
    if (next >= target && b.eqtp > 0) {
      const fraction = (target - cumulative) / b.eqtp;
      const upper = b.maxSmic ?? b.midpointSmic + (b.midpointSmic - b.minSmic);
      return b.minSmic + fraction * (upper - b.minSmic);
    }
    cumulative = next;
  }

  const last = brackets[brackets.length - 1];
  return last ? last.midpointSmic : 1;
}

/**
 * Calcule dynamiquement les indicateurs statistiques clés (déciles, médiane, moyenne,
 * ventilation < 50 / >= 50 et effectifs sous 3 SMIC) directement depuis la table EQTP.
 */
export function computeNationalDistributionStats(
  brackets: readonly NationalWageBracket[] = NATIONAL_DISTRIBUTION_EQTP,
): NationalDistributionStats {
  let totalEqtp = 0;
  let eqtpUnder50 = 0;
  let weightedSmicSum = 0;
  let eqtpUnder3Smic = 0;

  for (const b of brackets) {
    totalEqtp += b.eqtp;
    eqtpUnder50 += b.eqtp * b.shareUnder50;
    weightedSmicSum += b.eqtp * b.midpointSmic;
    if (b.maxSmic !== null && b.maxSmic <= 3.0) {
      eqtpUnder3Smic += b.eqtp;
    }
  }

  const d1Smic = interpolateQuantileSmic(brackets, totalEqtp, 0.1);
  const medianSmic = interpolateQuantileSmic(brackets, totalEqtp, 0.5);
  const d9Smic = interpolateQuantileSmic(brackets, totalEqtp, 0.9);
  const shareUnder50 = totalEqtp > 0 ? eqtpUnder50 / totalEqtp : 0;

  return {
    totalEqtp,
    bracketCount: brackets.length,
    shareUnder50,
    shareOver50: 1 - shareUnder50,
    d1Smic,
    medianSmic,
    meanSmic: totalEqtp > 0 ? weightedSmicSum / totalEqtp : 0,
    d9Smic,
    d9OverD1: d1Smic > 0 ? d9Smic / d1Smic : 0,
    eqtpUnder3Smic,
    shareUnder3Smic: totalEqtp > 0 ? eqtpUnder3Smic / totalEqtp : 0,
  };
}

