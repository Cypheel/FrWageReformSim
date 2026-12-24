import {
  MACRO_HOUSEHOLD_WEIGHTS,
  MARGINAL_PROPENSITY_TO_CONSUME,
  NATIONAL_DISTRIBUTION_EQTP,
  type CompanyArchetype,
  type CompanyWageRow,
  type HouseholdProfileId,
  type MacroHouseholdWeight,
  type NationalWageBracket,
} from '../data/distributions';
import { createHouseholdPreset, PARAMS_2026 } from './params2026';
import { computePayroll, type HighWageSurchargeOptions } from './payroll';
import { resolveReformRgduSmicRef, simulateReformComparison } from './simulator';
import { computeReformedGross } from './spillover';
import type {
  CompanySize,
  HouseholdConfig,
  HouseholdType,
  LegislationParams,
  ReformConfig,
} from './types';

export interface CompanyRowAggregation {
  row: CompanyWageRow;
  brutInitialAnnuelParSal: number;
  brutReformeAnnuelParSal: number;
  superbrutBaselineTotal: number;
  superbrutReformTotal: number;
  rgduBaselineTotal: number;
  rgduReformTotal: number;
  deltaBrutTotal: number;
  deltaSuperbrutTotal: number;
  /** (Brut_ref + CotisPatBrutes_ref) - (Brut_base + CotisPatBrutes_base), hors RGDU et hors surcotisation */
  deltaEffetHausseBrut: number;
  /** -(RGDU_ref - RGDU_base) : négatif = économie d'aubaine pour l'employeur */
  deltaEffetRgdu: number;
  /** Surcotisation patronale marginale hauts salaires (zéro en baseline) */
  deltaSurcotisation: number;
  deltaSuperbrutParSal: number;
  coeffRgduBaseline: number;
  coeffRgduReform: number;
}

export interface CompanyAggregationResult {
  id: string;
  name: string;
  shortName: string;
  description: string;
  companySize: CompanySize;
  totalHeadcount: number;
  superbrutBaseline: number;
  superbrutReform: number;
  brutBaseline: number;
  brutReform: number;
  rgduBaseline: number;
  rgduReform: number;
  deltaBrut: number;
  deltaSuperbrut: number;
  deltaSuperbrutPct: number;
  deltaEffetHausseBrut: number;
  deltaEffetRgdu: number;
  deltaSurcotisation: number;
  deltaSuperbrutParSal: number;
  rows: CompanyRowAggregation[];
}

export type MacroHouseholdMode = 'weighted' | HouseholdProfileId;

export interface MacroAggregationOptions {
  householdMode?: MacroHouseholdMode;
  includeApl?: boolean;
  brackets?: readonly NationalWageBracket[];
}

export interface MacroWaterfallItem {
  id:
    | 'cotisations_patronales_brutes'
    | 'rgdu'
    | 'surcotisation_hauts_salaires'
    | 'cotisations_salariales_csg'
    | 'ir'
    | 'prime_activite'
    | 'apl'
    | 'tva'
    | 'is';
  label: string;
  shortLabel: string;
  /** Contribution au solde APU en Md€/an (+ = améliore le solde, - = dégrade le solde) */
  impactApuMd: number;
  kind: 'direct' | 'induced';
}

export interface NationalBracketAggregation {
  bracket: NationalWageBracket;
  eqtpUnder50: number;
  eqtpOver50: number;
  deltaSuperbrutMd: number;
  deltaEffetHausseBrutMd: number;
  deltaEffetRgduMd: number;
  deltaSurcotisationMd: number;
  deltaNetDisponibleMd: number;
  deltaSoldeApuDirectMd: number;
  deltaSoldeApuTotalMd: number;
}

export interface MacroAggregationResult {
  totalEqtp: number;
  householdMode: MacroHouseholdMode;
  includeApl: boolean;
  /** Flux annuels en milliards d'euros (Md€/an) */
  superbrutBaselineMd: number;
  superbrutReformMd: number;
  deltaSuperbrutMd: number;
  deltaSuperbrutUnder50Md: number;
  deltaSuperbrutOver50Md: number;
  deltaEffetHausseBrutMd: number;
  deltaEffetRgduMd: number;
  deltaEffetRgduUnder50Md: number;
  deltaEffetRgduOver50Md: number;
  deltaSurcotisationMd: number;
  deltaSurcotisationUnder50Md: number;
  deltaSurcotisationOver50Md: number;
  deltaNetDisponibleMd: number;
  deltaSoldeApuDirectMd: number;
  retourTvaMd: number;
  effetIsMd: number;
  deltaSoldeApuTotalMd: number;
  /** Décomposition exacte du solde APU en Md€/an */
  waterfall: MacroWaterfallItem[];
  /** Détail par tranche salariale */
  brackets: NationalBracketAggregation[];
}

/**
 * Interpole linéairement la propension marginale à consommer sur la table
 * MARGINAL_PROPENSITY_TO_CONSUME en fonction du multiple de SMIC initial.
 */
export function interpolateMarginalPropensityToConsume(
  smicMultiple: number,
  table = MARGINAL_PROPENSITY_TO_CONSUME,
): number {
  if (table.length === 0) return 0.75;
  const first = table[0]!;
  const last = table[table.length - 1]!;
  if (smicMultiple <= first.smicMultiple) return first.mpc;
  if (smicMultiple >= last.smicMultiple) return last.mpc;

  for (let i = 0; i < table.length - 1; i++) {
    const a = table[i]!;
    const b = table[i + 1]!;
    if (smicMultiple >= a.smicMultiple && smicMultiple <= b.smicMultiple) {
      const t = (smicMultiple - a.smicMultiple) / (b.smicMultiple - a.smicMultiple);
      return a.mpc + t * (b.mpc - a.mpc);
    }
  }
  return last.mpc;
}

/**
 * Convertit un HouseholdProfileId (distributions.ts) en HouseholdType (types.ts).
 */
export function mapProfileIdToHouseholdType(profile: HouseholdProfileId): HouseholdType {
  switch (profile) {
    case 'single':
      return 'single';
    case 'couple_biactive':
      return 'couple_dual';
    case 'single_parent_1child':
      return 'single_parent_1';
    case 'couple_2children':
      return 'couple_2_children';
  }
}

function buildSymmetricMacroHousehold(
  entry: MacroHouseholdWeight,
  brutAnnuel: number,
  includeApl: boolean,
): HouseholdConfig {
  const type = mapProfileIdToHouseholdType(entry.profile);
  return createHouseholdPreset(type, {
    includeApl,
    partnerBrutAnnuel: entry.activeEarners === 2 ? brutAnnuel : 0,
  });
}

/**
 * Agrège l'impact employeur pour une entreprise (archétype ou pyramide éditée),
 * avec décomposition exacte à 3 termes (zéro résidu) :
 *   deltaSuperbrut = deltaEffetHausseBrut + deltaEffetRgdu + deltaSurcotisation
 */
export function aggregateCompany(
  company: Pick<
    CompanyArchetype,
    'name' | 'shortName' | 'description' | 'companySize' | 'rows'
  > & { id: string },
  reform: ReformConfig,
  params: LegislationParams = PARAMS_2026,
): CompanyAggregationResult {
  const smicRefReform = resolveReformRgduSmicRef(reform, params);
  const highWageSurcharge: HighWageSurchargeOptions = {
    enabled: reform.highWageSurchargeEnabled,
    thresholdSmic: reform.highWageSurchargeThresholdSmic,
    rate: reform.highWageSurchargeRate,
  };

  let totalHeadcount = 0;
  let superbrutBaseline = 0;
  let superbrutReform = 0;
  let brutBaseline = 0;
  let brutReform = 0;
  let rgduBaseline = 0;
  let rgduReform = 0;
  let deltaEffetHausseBrut = 0;
  let deltaEffetRgdu = 0;
  let deltaSurcotisation = 0;

  const rows: CompanyRowAggregation[] = company.rows.map((row) => {
    const headcount = Math.max(0, row.headcount);
    const brutInit = row.smicMultiple * params.smicAnnuelActuel;
    const brutRef = computeReformedGross(brutInit, params.smicAnnuelActuel, reform);

    const basePayroll = computePayroll(brutInit, company.companySize, params, {
      smicRefRgdu: params.smicAnnuelRefRgdu,
    });
    const refPayroll = computePayroll(brutRef, company.companySize, params, {
      smicRefRgdu: smicRefReform,
      rgduOverride: reform.rgduOverride,
      highWageSurcharge,
    });

    const rowSuperBase = basePayroll.superbrut * headcount;
    const rowSuperRef = refPayroll.superbrut * headcount;
    const rowRgduBase = basePayroll.rgdu.montant * headcount;
    const rowRgduRef = refPayroll.rgdu.montant * headcount;
    const rowSurcotBase = basePayroll.surcotisationHautsSalaires * headcount;
    const rowSurcotRef = refPayroll.surcotisationHautsSalaires * headcount;

    // Décomposition exacte à 3 termes (zéro résidu) :
    // deltaEffetHausseBrut = (Superbrut_ref + RGDU_ref - Surcot_ref) - (Superbrut_base + RGDU_base - Surcot_base)
    // deltaEffetRgdu = -(RGDU_ref - RGDU_base)
    // deltaSurcotisation = Surcot_ref - Surcot_base
    const rowEffetHausseBrut =
      rowSuperRef + rowRgduRef - rowSurcotRef - (rowSuperBase + rowRgduBase - rowSurcotBase);
    const rowEffetRgdu = -(rowRgduRef - rowRgduBase);
    const rowSurcot = rowSurcotRef - rowSurcotBase;
    const rowDeltaSuperbrut = rowSuperRef - rowSuperBase;
    const rowDeltaBrut = (brutRef - brutInit) * headcount;

    totalHeadcount += headcount;
    superbrutBaseline += rowSuperBase;
    superbrutReform += rowSuperRef;
    brutBaseline += brutInit * headcount;
    brutReform += brutRef * headcount;
    rgduBaseline += rowRgduBase;
    rgduReform += rowRgduRef;
    deltaEffetHausseBrut += rowEffetHausseBrut;
    deltaEffetRgdu += rowEffetRgdu;
    deltaSurcotisation += rowSurcot;

    return {
      row,
      brutInitialAnnuelParSal: brutInit,
      brutReformeAnnuelParSal: brutRef,
      superbrutBaselineTotal: rowSuperBase,
      superbrutReformTotal: rowSuperRef,
      rgduBaselineTotal: rowRgduBase,
      rgduReformTotal: rowRgduRef,
      deltaBrutTotal: rowDeltaBrut,
      deltaSuperbrutTotal: rowDeltaSuperbrut,
      deltaEffetHausseBrut: rowEffetHausseBrut,
      deltaEffetRgdu: rowEffetRgdu,
      deltaSurcotisation: rowSurcot,
      deltaSuperbrutParSal: headcount > 0 ? rowDeltaSuperbrut / headcount : 0,
      coeffRgduBaseline: basePayroll.rgdu.coefficient,
      coeffRgduReform: refPayroll.rgdu.coefficient,
    };
  });

  const deltaSuperbrut = superbrutReform - superbrutBaseline;
  const deltaBrut = brutReform - brutBaseline;
  const deltaSuperbrutPct = superbrutBaseline > 0 ? deltaSuperbrut / superbrutBaseline : 0;
  const deltaSuperbrutParSal = totalHeadcount > 0 ? deltaSuperbrut / totalHeadcount : 0;

  return {
    id: company.id,
    name: company.name,
    shortName: company.shortName,
    description: company.description,
    companySize: company.companySize,
    totalHeadcount,
    superbrutBaseline,
    superbrutReform,
    brutBaseline,
    brutReform,
    rgduBaseline,
    rgduReform,
    deltaBrut,
    deltaSuperbrut,
    deltaSuperbrutPct,
    deltaEffetHausseBrut,
    deltaEffetRgdu,
    deltaSurcotisation,
    deltaSuperbrutParSal,
    rows,
  };
}

/**
 * Agrège l'impact national sur les 17 M d'EQTP du secteur privé (en Md€/an),
 * avec décomposition à 3 termes du coût employeur et règle de symétrie des couples bi-actifs :
 *   deltaSuperbrutMd === deltaEffetHausseBrutMd + deltaEffetRgduMd + deltaSurcotisationMd
 *   deltaSuperbrutMd === deltaNetDisponibleMd + deltaSoldeApuDirectMd
 */
export function aggregateNationalMacro(
  reform: ReformConfig,
  params: LegislationParams = PARAMS_2026,
  options?: MacroAggregationOptions,
): MacroAggregationResult {
  const householdMode: MacroHouseholdMode = options?.householdMode ?? 'weighted';
  const includeApl = options?.includeApl ?? false;
  const bracketsInput = options?.brackets ?? NATIONAL_DISTRIBUTION_EQTP;

  const activeWeights: readonly MacroHouseholdWeight[] =
    householdMode === 'weighted'
      ? MACRO_HOUSEHOLD_WEIGHTS
      : MACRO_HOUSEHOLD_WEIGHTS.filter((w) => w.profile === householdMode).map((w) => ({
          ...w,
          weight: 1.0,
        }));

  const BILLION = 1e9;
  const citEffRate = params.feedback.citRate * params.feedback.profitableFirmsShare;

  let totalEqtp = 0;
  let superbrutBaseline = 0;
  let superbrutReform = 0;
  let deltaSuperbrutUnder50 = 0;
  let deltaSuperbrutOver50 = 0;
  let deltaEffetHausseBrut = 0;
  let deltaEffetRgdu = 0;
  let deltaEffetRgduUnder50 = 0;
  let deltaEffetRgduOver50 = 0;
  let deltaSurcotisation = 0;
  let deltaSurcotisationUnder50 = 0;
  let deltaSurcotisationOver50 = 0;
  let deltaNetDisponible = 0;
  let deltaSoldeApuDirect = 0;

  let wfCotisPatBrutes = 0;
  let wfRgdu = 0;
  let wfSurcot = 0;
  let wfCotisSalCsg = 0;
  let wfIr = 0;
  let wfPrimeActivite = 0;
  let wfApl = 0;
  let wfTva = 0;
  let wfIs = 0;

  const bracketResults: NationalBracketAggregation[] = [];

  for (const bracket of bracketsInput) {
    const brutInit = bracket.midpointSmic * params.smicAnnuelActuel;
    const eqtpUnder50 = bracket.eqtp * bracket.shareUnder50;
    const eqtpOver50 = bracket.eqtp * (1 - bracket.shareUnder50);
    const mpc = interpolateMarginalPropensityToConsume(bracket.midpointSmic);

    totalEqtp += bracket.eqtp;

    let brDeltaSuperbrut = 0;
    let brDeltaEffetHausseBrut = 0;
    let brDeltaEffetRgdu = 0;
    let brDeltaSurcot = 0;
    let brDeltaNetDispo = 0;
    let brDeltaApuDirect = 0;
    let brDeltaApuTotal = 0;

    const sizeEntries: Array<{ size: CompanySize; eqtp: number }> = [
      { size: 'under50', eqtp: eqtpUnder50 },
      { size: 'over50', eqtp: eqtpOver50 },
    ];

    for (const { size, eqtp: sizeEqtp } of sizeEntries) {
      if (sizeEqtp <= 0) continue;

      for (const hhEntry of activeWeights) {
        const subEqtp = sizeEqtp * hhEntry.weight;
        if (subEqtp <= 0) continue;

        const household = buildSymmetricMacroHousehold(hhEntry, brutInit, includeApl);
        const cmp = simulateReformComparison(brutInit, size, household, reform, params);
        const invEarners = 1 / hhEntry.activeEarners;

        const baseSuperEqtp = cmp.baseline.superbrut * invEarners;
        const refSuperEqtp = cmp.reform.superbrut * invEarners;
        const baseRgduEqtp =
          (cmp.baseline.payroll.rgdu.montant + (cmp.baseline.partnerPayroll?.rgdu.montant ?? 0)) *
          invEarners;
        const refRgduEqtp =
          (cmp.reform.payroll.rgdu.montant + (cmp.reform.partnerPayroll?.rgdu.montant ?? 0)) *
          invEarners;
        const baseSurcotEqtp =
          (cmp.baseline.payroll.surcotisationHautsSalaires +
            (cmp.baseline.partnerPayroll?.surcotisationHautsSalaires ?? 0)) *
          invEarners;
        const refSurcotEqtp =
          (cmp.reform.payroll.surcotisationHautsSalaires +
            (cmp.reform.partnerPayroll?.surcotisationHautsSalaires ?? 0)) *
          invEarners;

        const dSuperEqtp = refSuperEqtp - baseSuperEqtp;
        const dEffetHausseBrutEqtp =
          refSuperEqtp +
          refRgduEqtp -
          refSurcotEqtp -
          (baseSuperEqtp + baseRgduEqtp - baseSurcotEqtp);
        const dEffetRgduEqtp = -(refRgduEqtp - baseRgduEqtp);
        const dSurcotEqtp = refSurcotEqtp - baseSurcotEqtp;

        const dCotisPatBrutesEqtp = cmp.delta.cotisationsPatronalesBrutes * invEarners;
        const dRgduEqtp = cmp.delta.rgdu * invEarners;
        const dCotisSalCsgEqtp = cmp.delta.cotisationsSalarialesEtCsg * invEarners;
        const dIrEqtp = cmp.delta.impotRevenu * invEarners;
        const dPrimeActEqtp = cmp.delta.primeActivite * invEarners;
        const dAplEqtp = cmp.delta.apl * invEarners;
        const dNetDispoEqtp = cmp.delta.netDisponible * invEarners;
        const dApuDirectEqtp = cmp.delta.soldeApuDirect * invEarners;

        const tvaEqtp = reform.includeVatFeedback
          ? dNetDispoEqtp * mpc * params.feedback.vatRate
          : 0;
        const isEqtp = reform.includeCitFeedback ? -dSuperEqtp * citEffRate : 0;
        const dApuTotalEqtp = dApuDirectEqtp + tvaEqtp + isEqtp;

        superbrutBaseline += baseSuperEqtp * subEqtp;
        superbrutReform += refSuperEqtp * subEqtp;
        if (size === 'under50') {
          deltaSuperbrutUnder50 += dSuperEqtp * subEqtp;
          deltaEffetRgduUnder50 += dEffetRgduEqtp * subEqtp;
          deltaSurcotisationUnder50 += dSurcotEqtp * subEqtp;
        } else {
          deltaSuperbrutOver50 += dSuperEqtp * subEqtp;
          deltaEffetRgduOver50 += dEffetRgduEqtp * subEqtp;
          deltaSurcotisationOver50 += dSurcotEqtp * subEqtp;
        }

        deltaEffetHausseBrut += dEffetHausseBrutEqtp * subEqtp;
        deltaEffetRgdu += dEffetRgduEqtp * subEqtp;
        deltaSurcotisation += dSurcotEqtp * subEqtp;
        deltaNetDisponible += dNetDispoEqtp * subEqtp;
        deltaSoldeApuDirect += dApuDirectEqtp * subEqtp;

        wfCotisPatBrutes += dCotisPatBrutesEqtp * subEqtp;
        wfRgdu += -dRgduEqtp * subEqtp;
        wfSurcot += dSurcotEqtp * subEqtp;
        wfCotisSalCsg += dCotisSalCsgEqtp * subEqtp;
        wfIr += dIrEqtp * subEqtp;
        wfPrimeActivite += -dPrimeActEqtp * subEqtp;
        wfApl += -dAplEqtp * subEqtp;
        wfTva += tvaEqtp * subEqtp;
        wfIs += isEqtp * subEqtp;

        brDeltaSuperbrut += dSuperEqtp * subEqtp;
        brDeltaEffetHausseBrut += dEffetHausseBrutEqtp * subEqtp;
        brDeltaEffetRgdu += dEffetRgduEqtp * subEqtp;
        brDeltaSurcot += dSurcotEqtp * subEqtp;
        brDeltaNetDispo += dNetDispoEqtp * subEqtp;
        brDeltaApuDirect += dApuDirectEqtp * subEqtp;
        brDeltaApuTotal += dApuTotalEqtp * subEqtp;
      }
    }

    bracketResults.push({
      bracket,
      eqtpUnder50,
      eqtpOver50,
      deltaSuperbrutMd: brDeltaSuperbrut / BILLION,
      deltaEffetHausseBrutMd: brDeltaEffetHausseBrut / BILLION,
      deltaEffetRgduMd: brDeltaEffetRgdu / BILLION,
      deltaSurcotisationMd: brDeltaSurcot / BILLION,
      deltaNetDisponibleMd: brDeltaNetDispo / BILLION,
      deltaSoldeApuDirectMd: brDeltaApuDirect / BILLION,
      deltaSoldeApuTotalMd: brDeltaApuTotal / BILLION,
    });
  }

  const deltaSuperbrut = superbrutReform - superbrutBaseline;
  const deltaSoldeApuTotal = deltaSoldeApuDirect + wfTva + wfIs;
  const thresholdLabel = reform.highWageSurchargeThresholdSmic.toFixed(1).replace('.', ',');

  const waterfall: MacroWaterfallItem[] = [
    {
      id: 'cotisations_patronales_brutes',
      label: 'Cotisations patronales brutes',
      shortLabel: 'Cotis. pat.',
      impactApuMd: wfCotisPatBrutes / BILLION,
      kind: 'direct',
    },
    {
      id: 'rgdu',
      label: 'Allègements RGDU',
      shortLabel: 'RGDU',
      impactApuMd: wfRgdu / BILLION,
      kind: 'direct',
    },
    ...(wfSurcot > 1e-6
      ? [
          {
            id: 'surcotisation_hauts_salaires' as const,
            label: `Surcotisation hauts salaires (> ${thresholdLabel} SMIC)`,
            shortLabel: `Surcot. > ${thresholdLabel}x`,
            impactApuMd: wfSurcot / BILLION,
            kind: 'direct' as const,
          },
        ]
      : []),
    {
      id: 'cotisations_salariales_csg',
      label: 'Cotisations salariales & CSG/CRDS',
      shortLabel: 'Cotis. sal./CSG',
      impactApuMd: wfCotisSalCsg / BILLION,
      kind: 'direct',
    },
    {
      id: 'ir',
      label: 'Impôt sur le revenu (IR)',
      shortLabel: 'IR',
      impactApuMd: wfIr / BILLION,
      kind: 'direct',
    },
    {
      id: 'prime_activite',
      label: 'Prime d’activité',
      shortLabel: 'Prime act.',
      impactApuMd: wfPrimeActivite / BILLION,
      kind: 'direct',
    },
    {
      id: 'apl',
      label: 'APL (module Zone 2)',
      shortLabel: 'APL',
      impactApuMd: wfApl / BILLION,
      kind: 'direct',
    },
    {
      id: 'tva',
      label: 'Retour TVA induit',
      shortLabel: 'TVA induite',
      impactApuMd: wfTva / BILLION,
      kind: 'induced',
    },
    {
      id: 'is',
      label: 'Effet Impôt sur les Sociétés (IS)',
      shortLabel: 'IS induit',
      impactApuMd: wfIs / BILLION,
      kind: 'induced',
    },
  ];

  return {
    totalEqtp,
    householdMode,
    includeApl,
    superbrutBaselineMd: superbrutBaseline / BILLION,
    superbrutReformMd: superbrutReform / BILLION,
    deltaSuperbrutMd: deltaSuperbrut / BILLION,
    deltaSuperbrutUnder50Md: deltaSuperbrutUnder50 / BILLION,
    deltaSuperbrutOver50Md: deltaSuperbrutOver50 / BILLION,
    deltaEffetHausseBrutMd: deltaEffetHausseBrut / BILLION,
    deltaEffetRgduMd: deltaEffetRgdu / BILLION,
    deltaEffetRgduUnder50Md: deltaEffetRgduUnder50 / BILLION,
    deltaEffetRgduOver50Md: deltaEffetRgduOver50 / BILLION,
    deltaSurcotisationMd: deltaSurcotisation / BILLION,
    deltaSurcotisationUnder50Md: deltaSurcotisationUnder50 / BILLION,
    deltaSurcotisationOver50Md: deltaSurcotisationOver50 / BILLION,
    deltaNetDisponibleMd: deltaNetDisponible / BILLION,
    deltaSoldeApuDirectMd: deltaSoldeApuDirect / BILLION,
    retourTvaMd: wfTva / BILLION,
    effetIsMd: wfIs / BILLION,
    deltaSoldeApuTotalMd: deltaSoldeApuTotal / BILLION,
    waterfall,
    brackets: bracketResults,
  };
}
