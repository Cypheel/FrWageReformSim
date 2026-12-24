import { computeBenefits } from './benefits';
import { computeIncomeTax } from './incomeTax';
import { PARAMS_2026 } from './params2026';
import { computePayroll, type HighWageSurchargeOptions } from './payroll';
import { computeReformedGross } from './spillover';
import type {
  CompanySize,
  HouseholdConfig,
  IndividualStateResult,
  LegislationParams,
  MarginalRatesResult,
  ReformComparisonResult,
  ReformConfig,
  RgduOverride,
} from './types';

export interface EvaluateStateOptions {
  smicRefRgdu?: number;
  rgduOverride?: RgduOverride;
  partnerBrutAnnuelOverride?: number;
  highWageSurcharge?: HighWageSurchargeOptions;
}

/**
 * Calcule la propension marginale à consommer (linéaire entre 1 SMIC et 5 SMIC, bornée).
 */
export function computeMarginalPropensityToConsume(
  multipleSmicInitial: number,
  params: LegislationParams,
): number {
  const { mpcAt1Smic, mpcAt5Smic } = params.feedback;
  if (multipleSmicInitial <= 1) {
    return mpcAt1Smic;
  }
  if (multipleSmicInitial >= 5) {
    return mpcAt5Smic;
  }
  const t = (multipleSmicInitial - 1) / (5 - 1);
  return mpcAt1Smic + t * (mpcAt5Smic - mpcAt1Smic);
}

/**
 * Exécute le pipeline microéconomique complet (paie, IR, prestations, solde APU direct)
 * pour un niveau de salaire brut annuel donné.
 *
 * Invariant comptable garanti :
 *   superbrut === netDisponible + soldeApuDirect
 */
export function evaluateIndividualState(
  brutAnnuel: number,
  companySize: CompanySize,
  household: HouseholdConfig,
  params: LegislationParams = PARAMS_2026,
  options?: EvaluateStateOptions,
): IndividualStateResult {
  const payroll = computePayroll(brutAnnuel, companySize, params, {
    smicRefRgdu: options?.smicRefRgdu,
    rgduOverride: options?.rgduOverride,
    highWageSurcharge: options?.highWageSurcharge,
  });

  const partnerBrut =
    household.isCouple
      ? (options?.partnerBrutAnnuelOverride ?? household.partnerBrutAnnuel)
      : 0;

  const partnerPayroll =
    partnerBrut > 0
      ? computePayroll(partnerBrut, companySize, params, {
          smicRefRgdu: options?.smicRefRgdu,
          rgduOverride: options?.rgduOverride,
          highWageSurcharge: options?.highWageSurcharge,
        })
      : null;

  const earnerNetImposables = partnerPayroll
    ? [payroll.netImposable, partnerPayroll.netImposable]
    : [payroll.netImposable];

  const earnerMnsAnnuels = partnerPayroll
    ? [payroll.montantNetSocial, partnerPayroll.montantNetSocial]
    : [payroll.montantNetSocial];

  const incomeTax = computeIncomeTax(earnerNetImposables, household, params);
  const benefits = computeBenefits(earnerMnsAnnuels, household, params);

  const superbrut = payroll.superbrut + (partnerPayroll?.superbrut ?? 0);
  const brutTotal = payroll.brutAnnuel + (partnerPayroll?.brutAnnuel ?? 0);
  const netAvantIR = payroll.netAvantIR + (partnerPayroll?.netAvantIR ?? 0);
  const netApresIR = netAvantIR - incomeTax.impotNet;
  const netDisponible = netApresIR + benefits.totalPrestationsAnnuelles;

  const cotisationsPatronalesNettesTotal =
    payroll.cotisationsPatronalesNettes + (partnerPayroll?.cotisationsPatronalesNettes ?? 0);
  const cotisationsSalarialesEtCsgTotal =
    payroll.employee.total + (partnerPayroll?.employee.total ?? 0);

  const recettesApuDirectes =
    cotisationsPatronalesNettesTotal + cotisationsSalarialesEtCsgTotal + incomeTax.impotNet;
  const depensesApuDirectes = benefits.totalPrestationsAnnuelles;
  const soldeApuDirect = recettesApuDirectes - depensesApuDirectes;

  return {
    payroll,
    partnerPayroll,
    incomeTax,
    benefits,
    superbrut,
    brutTotal,
    netAvantIR,
    netApresIR,
    netDisponible,
    recettesApuDirectes,
    depensesApuDirectes,
    soldeApuDirect,
  };
}

/**
 * Calcule le TMER (sur superbrut et sur brut) et le coût marginal employeur pour +100 € de net disponible,
 * par différence finie (+120 €/an = +10 €/mois sur le salaire brut du salarié principal).
 */
export function computeMarginalRates(
  brutAnnuel: number,
  companySize: CompanySize,
  household: HouseholdConfig,
  params: LegislationParams = PARAMS_2026,
  options?: EvaluateStateOptions,
  stepBrutAnnuel = 120,
): MarginalRatesResult {
  const base = evaluateIndividualState(brutAnnuel, companySize, household, params, options);
  const bumped = evaluateIndividualState(
    brutAnnuel + stepBrutAnnuel,
    companySize,
    household,
    params,
    options,
  );

  const dSuperbrut = bumped.superbrut - base.superbrut;
  const dNetDisponible = bumped.netDisponible - base.netDisponible;

  const tmerSuperbrut = dSuperbrut > 0 ? 1 - dNetDisponible / dSuperbrut : 0;
  const tmerBrut = stepBrutAnnuel > 0 ? 1 - dNetDisponible / stepBrutAnnuel : 0;
  const coutMarginalPour100Net =
    dNetDisponible > 0 ? (dSuperbrut / dNetDisponible) * 100 : Number.POSITIVE_INFINITY;

  return {
    tmerSuperbrut,
    tmerBrut,
    coutMarginalPour100Net,
  };
}

/**
 * Détermine l'ancre SMIC annuelle de la RGDU sous la réforme selon le mode d'indexation :
 * - 'frozen' : reste figée au SMIC janv. 2026 (21 876,40 €)
 * - 'proportional' : ancre janv. 2026 × (nouveau SMIC / SMIC actuel), sans rattraper le gel 2026
 * - 'aligned' : alignée directement sur le nouveau SMIC (rattrapage du gel 2026 inclus)
 */
export function resolveReformRgduSmicRef(
  reform: Pick<ReformConfig, 'newSmicMensuel' | 'rgduIndexationMode'>,
  params: LegislationParams = PARAMS_2026,
): number {
  const newSmicAnnuel = reform.newSmicMensuel * 12;
  switch (reform.rgduIndexationMode) {
    case 'frozen':
      return params.smicAnnuelRefRgdu;
    case 'proportional':
      return params.smicAnnuelRefRgdu * (newSmicAnnuel / params.smicAnnuelActuel);
    case 'aligned':
      return newSmicAnnuel;
  }
}

/**
 * Compare l'état Baseline 2026 et l'état Réforme pour un niveau de salaire brut initial donné.
 */
export function simulateReformComparison(
  brutInitialAnnuel: number,
  companySize: CompanySize,
  household: HouseholdConfig,
  reform: ReformConfig,
  params: LegislationParams = PARAMS_2026,
): ReformComparisonResult {
  const multipleSmicInitial = brutInitialAnnuel / params.smicAnnuelActuel;

  // Baseline : SMIC actuel + ancre RGDU légale 2026 (1er janv. 2026), sans surcotisation
  const baselineOptions: EvaluateStateOptions = {
    smicRefRgdu: params.smicAnnuelRefRgdu,
  };
  const baseline = evaluateIndividualState(
    brutInitialAnnuel,
    companySize,
    household,
    params,
    baselineOptions,
  );

  // Réforme : transformation du salaire brut (et conjoint si présent) + ancre RGDU + surcotisation éventuelle
  const brutReforme = computeReformedGross(brutInitialAnnuel, params.smicAnnuelActuel, reform);
  const partnerBrutReforme =
    household.isCouple && household.partnerBrutAnnuel > 0
      ? computeReformedGross(household.partnerBrutAnnuel, params.smicAnnuelActuel, reform)
      : 0;

  const smicRefRgduReforme = resolveReformRgduSmicRef(reform, params);
  const highWageSurcharge: HighWageSurchargeOptions = {
    enabled: reform.highWageSurchargeEnabled,
    thresholdSmic: reform.highWageSurchargeThresholdSmic,
    rate: reform.highWageSurchargeRate,
  };

  const reformOptions: EvaluateStateOptions = {
    smicRefRgdu: smicRefRgduReforme,
    rgduOverride: reform.rgduOverride,
    partnerBrutAnnuelOverride: partnerBrutReforme,
    highWageSurcharge,
  };
  const reformState = evaluateIndividualState(
    brutReforme,
    companySize,
    household,
    params,
    reformOptions,
  );

  const baselineCotisPatBrutes =
    baseline.payroll.employer.totalBrut + (baseline.partnerPayroll?.employer.totalBrut ?? 0);
  const reformCotisPatBrutes =
    reformState.payroll.employer.totalBrut + (reformState.partnerPayroll?.employer.totalBrut ?? 0);

  const baselineRgdu =
    baseline.payroll.rgdu.montant + (baseline.partnerPayroll?.rgdu.montant ?? 0);
  const reformRgdu =
    reformState.payroll.rgdu.montant + (reformState.partnerPayroll?.rgdu.montant ?? 0);

  const baselineSurcot =
    baseline.payroll.surcotisationHautsSalaires +
    (baseline.partnerPayroll?.surcotisationHautsSalaires ?? 0);
  const reformSurcot =
    reformState.payroll.surcotisationHautsSalaires +
    (reformState.partnerPayroll?.surcotisationHautsSalaires ?? 0);

  const baselineCotisPatNettes =
    baseline.payroll.cotisationsPatronalesNettes +
    (baseline.partnerPayroll?.cotisationsPatronalesNettes ?? 0);
  const reformCotisPatNettes =
    reformState.payroll.cotisationsPatronalesNettes +
    (reformState.partnerPayroll?.cotisationsPatronalesNettes ?? 0);

  const baselineCotisSal =
    baseline.payroll.employee.total + (baseline.partnerPayroll?.employee.total ?? 0);
  const reformCotisSal =
    reformState.payroll.employee.total + (reformState.partnerPayroll?.employee.total ?? 0);

  const deltaBrut = reformState.brutTotal - baseline.brutTotal;
  const deltaCotisPatBrutes = reformCotisPatBrutes - baselineCotisPatBrutes;
  const deltaRgdu = reformRgdu - baselineRgdu;
  const deltaSurcotisation = reformSurcot - baselineSurcot;
  const deltaCotisPatNettes = reformCotisPatNettes - baselineCotisPatNettes;
  const deltaSuperbrut = reformState.superbrut - baseline.superbrut;

  // Décomposition exacte à 3 termes de deltaSuperbrut (zéro résidu) :
  // effetHausseSalarialeDirecte + effetVariationRgdu + surcotisationHautsSalaires === deltaSuperbrut
  const effetHausseSalarialeDirecte = deltaBrut + deltaCotisPatBrutes;
  const effetVariationRgdu = -deltaRgdu;

  const deltaNetAvantIR = reformState.netAvantIR - baseline.netAvantIR;
  const deltaImpotRevenu = reformState.incomeTax.impotNet - baseline.incomeTax.impotNet;
  const deltaNetApresIR = reformState.netApresIR - baseline.netApresIR;
  const deltaPrimeActivite =
    reformState.benefits.primeActiviteAnnuelle - baseline.benefits.primeActiviteAnnuelle;
  const deltaApl = reformState.benefits.aplAnnuelle - baseline.benefits.aplAnnuelle;
  const deltaPrestations =
    reformState.benefits.totalPrestationsAnnuelles - baseline.benefits.totalPrestationsAnnuelles;
  const deltaNetDisponible = reformState.netDisponible - baseline.netDisponible;
  const deltaSoldeApuDirect = reformState.soldeApuDirect - baseline.soldeApuDirect;

  // Effets macroéconomiques induits (activables)
  const mpc = computeMarginalPropensityToConsume(multipleSmicInitial, params);
  const retourTva = reform.includeVatFeedback
    ? deltaNetDisponible * mpc * params.feedback.vatRate
    : 0;
  const effetIs = reform.includeCitFeedback
    ? -deltaSuperbrut * params.feedback.citRate * params.feedback.profitableFirmsShare
    : 0;
  const soldeApuTotal = deltaSoldeApuDirect + retourTva + effetIs;

  const marginalBaseline = computeMarginalRates(
    brutInitialAnnuel,
    companySize,
    household,
    params,
    baselineOptions,
  );
  const marginalReform = computeMarginalRates(
    brutReforme,
    companySize,
    household,
    params,
    reformOptions,
  );

  return {
    brutInitialAnnuel,
    multipleSmicInitial,
    baseline,
    reform: reformState,
    delta: {
      brut: deltaBrut,
      superbrut: deltaSuperbrut,
      effetHausseSalarialeDirecte,
      effetVariationRgdu,
      surcotisationHautsSalaires: deltaSurcotisation,
      cotisationsPatronalesBrutes: deltaCotisPatBrutes,
      rgdu: deltaRgdu,
      cotisationsPatronalesNettes: deltaCotisPatNettes,
      cotisationsSalarialesEtCsg: reformCotisSal - baselineCotisSal,
      netAvantIR: deltaNetAvantIR,
      impotRevenu: deltaImpotRevenu,
      netApresIR: deltaNetApresIR,
      primeActivite: deltaPrimeActivite,
      apl: deltaApl,
      prestations: deltaPrestations,
      netDisponible: deltaNetDisponible,
      soldeApuDirect: deltaSoldeApuDirect,
      retourTva,
      effetIs,
      soldeApuTotal,
    },
    marginalBaseline,
    marginalReform,
  };
}
