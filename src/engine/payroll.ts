import type {
  CompanySize,
  EmployeeContributionsBreakdown,
  EmployerContributionsBreakdown,
  LegislationParams,
  PayrollResult,
  RgduOverride,
  RgduParams,
  RgduResult,
} from './types';

function round4(value: number): number {
  return Math.round(value * 10000) / 10000;
}

/**
 * Fusionne les paramètres RGDU de base avec d'éventuelles surcharges de réforme.
 */
export function resolveRgduParams(base: RgduParams, override?: RgduOverride): RgduParams {
  if (!override) {
    return base;
  }
  return {
    enabled: override.enabled ?? base.enabled,
    seuilMultiple: override.seuilMultiple ?? base.seuilMultiple,
    exponentP: override.exponentP ?? base.exponentP,
    tMin: override.tMin ?? base.tMin,
    tDeltaUnder50: override.tDeltaUnder50 ?? base.tDeltaUnder50,
    tDeltaOver50: override.tDeltaOver50 ?? base.tDeltaOver50,
  };
}

/**
 * Calcule la Réduction Générale Dégressive Unique (RGDU 2026).
 *
 * Formule officielle 2026 pour R < seuilMultiple * smicRef :
 * C = T_min + T_delta * [ (1 / (seuilMultiple - 1)) * (seuilMultiple * smicRef / R - 1) ] ^ P
 * Arrondi légal au dix-millième le plus proche (4 décimales).
 */
export function computeRgdu(
  brutAnnuel: number,
  smicRefAnnuel: number,
  companySize: CompanySize,
  rgduParams: RgduParams,
  eligibleEmployerContributions: number,
): RgduResult {
  if (!rgduParams.enabled || brutAnnuel <= 0 || smicRefAnnuel <= 0) {
    return {
      coefficientBrut: 0,
      coefficient: 0,
      montantAvantPlafond: 0,
      montant: 0,
      smicRefUtilise: smicRefAnnuel,
    };
  }

  const tDelta = companySize === 'under50' ? rgduParams.tDeltaUnder50 : rgduParams.tDeltaOver50;
  const tMax = rgduParams.tMin + tDelta;
  const seuilSortie = rgduParams.seuilMultiple * smicRefAnnuel;

  const EPSILON = 1e-6;
  let coefficientBrut: number;
  if (brutAnnuel >= seuilSortie - EPSILON) {
    coefficientBrut = 0;
  } else if (brutAnnuel <= smicRefAnnuel + EPSILON || rgduParams.seuilMultiple <= 1) {
    coefficientBrut = tMax;
  } else {
    const ratio = (seuilSortie / brutAnnuel - 1) / (rgduParams.seuilMultiple - 1);
    coefficientBrut = rgduParams.tMin + tDelta * Math.pow(Math.max(0, ratio), rgduParams.exponentP);
  }

  const coefficient = Math.min(round4(tMax), round4(Math.max(0, coefficientBrut)));
  const montantAvantPlafond = brutAnnuel * coefficient;
  const montant = Math.min(montantAvantPlafond, Math.max(0, eligibleEmployerContributions));

  return {
    coefficientBrut,
    coefficient,
    montantAvantPlafond,
    montant,
    smicRefUtilise: smicRefAnnuel,
  };
}

/**
 * Calcule les cotisations patronales de droit commun (avant RGDU) en euros annuels.
 */
export function computeEmployerContributions(
  brutAnnuel: number,
  companySize: CompanySize,
  params: LegislationParams,
): EmployerContributionsBreakdown {
  if (brutAnnuel <= 0) {
    return {
      maladie: 0,
      vieillessePlafonnee: 0,
      vieillesseDeplafonnee: 0,
      allocationsFamiliales: 0,
      chomage: 0,
      ags: 0,
      atmp: 0,
      atmpEligibleRgdu: 0,
      csa: 0,
      fnal: 0,
      agircArrcoCegT1: 0,
      agircArrcoCegT2: 0,
      cet: 0,
      autresCotisations: 0,
      totalBrut: 0,
      totalEligibleRgdu: 0,
    };
  }

  const r = params.employerRates;
  const pass = params.pass;

  const tranche1 = Math.min(brutAnnuel, pass);
  const tranche2 = Math.max(0, Math.min(brutAnnuel, 8 * pass) - pass);
  const assiette4Pass = Math.min(brutAnnuel, 4 * pass);
  const assiette8Pass = Math.min(brutAnnuel, 8 * pass);

  const maladie = brutAnnuel * r.maladie;
  const vieillessePlafonnee = tranche1 * r.vieillessePlafonnee;
  const vieillesseDeplafonnee = brutAnnuel * r.vieillesseDeplafonnee;
  const allocationsFamiliales = brutAnnuel * r.allocationsFamiliales;
  const chomage = assiette4Pass * r.chomage;
  const ags = assiette4Pass * r.ags;
  const atmp = brutAnnuel * r.atmp;
  const atmpEligibleRgdu = brutAnnuel * Math.min(r.atmp, r.atmpPartMutualiseePlafond);
  const csa = brutAnnuel * r.csa;
  const fnal =
    companySize === 'under50' ? tranche1 * r.fnalUnder50 : brutAnnuel * r.fnalOver50;
  const agircArrcoCegT1 = tranche1 * (r.agircArrcoT1 + r.cegT1);
  const agircArrcoCegT2 = tranche2 * (r.agircArrcoT2 + r.cegT2);
  const cet = brutAnnuel > pass ? assiette8Pass * r.cet : 0;
  const autresCotisations =
    brutAnnuel *
    (companySize === 'under50' ? r.autresCotisationsUnder50 : r.autresCotisationsOver50);

  const totalBrut =
    maladie +
    vieillessePlafonnee +
    vieillesseDeplafonnee +
    allocationsFamiliales +
    chomage +
    ags +
    atmp +
    csa +
    fnal +
    agircArrcoCegT1 +
    agircArrcoCegT2 +
    cet +
    autresCotisations;

  // Cotisations patronales éligibles à l'imputation RGDU (hors AGS, CET, part AT/MP > 0,49 % et autres)
  const totalEligibleRgdu =
    maladie +
    vieillessePlafonnee +
    vieillesseDeplafonnee +
    allocationsFamiliales +
    chomage +
    atmpEligibleRgdu +
    csa +
    fnal +
    agircArrcoCegT1 +
    agircArrcoCegT2;

  return {
    maladie,
    vieillessePlafonnee,
    vieillesseDeplafonnee,
    allocationsFamiliales,
    chomage,
    ags,
    atmp,
    atmpEligibleRgdu,
    csa,
    fnal,
    agircArrcoCegT1,
    agircArrcoCegT2,
    cet,
    autresCotisations,
    totalBrut,
    totalEligibleRgdu,
  };
}

/**
 * Calcule les cotisations salariales et la CSG/CRDS en euros annuels.
 */
export function computeEmployeeContributions(
  brutAnnuel: number,
  params: LegislationParams,
): EmployeeContributionsBreakdown {
  if (brutAnnuel <= 0) {
    return {
      vieillessePlafonnee: 0,
      vieillesseDeplafonnee: 0,
      agircArrcoCegT1: 0,
      agircArrcoCegT2: 0,
      cet: 0,
      cotisationsHorsCsg: 0,
      assietteCsgCrds: 0,
      csgDeductible: 0,
      csgNonDeductible: 0,
      crds: 0,
      total: 0,
    };
  }

  const r = params.employeeRates;
  const pass = params.pass;

  const tranche1 = Math.min(brutAnnuel, pass);
  const tranche2 = Math.max(0, Math.min(brutAnnuel, 8 * pass) - pass);
  const assiette4Pass = Math.min(brutAnnuel, 4 * pass);
  const assiette8Pass = Math.min(brutAnnuel, 8 * pass);

  const vieillessePlafonnee = tranche1 * r.vieillessePlafonnee;
  const vieillesseDeplafonnee = brutAnnuel * r.vieillesseDeplafonnee;
  const agircArrcoCegT1 = tranche1 * (r.agircArrcoT1 + r.cegT1);
  const agircArrcoCegT2 = tranche2 * (r.agircArrcoT2 + r.cegT2);
  const cet = brutAnnuel > pass ? assiette8Pass * r.cet : 0;

  const cotisationsHorsCsg =
    vieillessePlafonnee + vieillesseDeplafonnee + agircArrcoCegT1 + agircArrcoCegT2 + cet;

  const assietteCsgCrds =
    r.csgAssietteAbattementTaux * assiette4Pass + Math.max(0, brutAnnuel - 4 * pass);
  const csgDeductible = assietteCsgCrds * r.csgDeductible;
  const csgNonDeductible = assietteCsgCrds * r.csgNonDeductible;
  const crds = assietteCsgCrds * r.crdsNonDeductible;

  const total = cotisationsHorsCsg + csgDeductible + csgNonDeductible + crds;

  return {
    vieillessePlafonnee,
    vieillesseDeplafonnee,
    agircArrcoCegT1,
    agircArrcoCegT2,
    cet,
    cotisationsHorsCsg,
    assietteCsgCrds,
    csgDeductible,
    csgNonDeductible,
    crds,
    total,
  };
}

export interface HighWageSurchargeOptions {
  enabled: boolean;
  thresholdSmic: number;
  rate: number;
}

/**
 * Calcule la surcotisation patronale marginale sur la seule fraction du brut excédant le seuil
 * (en multiples du SMIC actif de base `params.smicAnnuelActuel`). Aucun effet de falaise.
 */
export function computeHighWageSurcharge(
  brutAnnuel: number,
  params: LegislationParams,
  surcharge?: HighWageSurchargeOptions,
): number {
  if (!surcharge?.enabled || surcharge.rate <= 0 || brutAnnuel <= 0) {
    return 0;
  }
  const thresholdEur = surcharge.thresholdSmic * params.smicAnnuelActuel;
  return Math.max(0, brutAnnuel - thresholdEur) * surcharge.rate;
}

/**
 * Calcule la fiche de paie annuelle complète (superbrut, RGDU, surcotisation hauts salaires, net avant IR, net imposable, MNS).
 */
export function computePayroll(
  brutAnnuel: number,
  companySize: CompanySize,
  params: LegislationParams,
  options?: {
    smicRefRgdu?: number;
    rgduOverride?: RgduOverride;
    highWageSurcharge?: HighWageSurchargeOptions;
  },
): PayrollResult {
  const employer = computeEmployerContributions(brutAnnuel, companySize, params);
  const rgduParams = resolveRgduParams(params.rgdu, options?.rgduOverride);
  const smicRefRgdu = options?.smicRefRgdu ?? params.smicAnnuelRefRgdu;

  const rgdu = computeRgdu(
    brutAnnuel,
    smicRefRgdu,
    companySize,
    rgduParams,
    employer.totalEligibleRgdu,
  );

  // Surcotisation marginale hauts salaires (hors champ RGDU, ne modifie pas le net salarié)
  const surcotisationHautsSalaires = computeHighWageSurcharge(
    brutAnnuel,
    params,
    options?.highWageSurcharge,
  );

  const cotisationsPatronalesNettes =
    employer.totalBrut - rgdu.montant + surcotisationHautsSalaires;
  const superbrut = brutAnnuel + cotisationsPatronalesNettes;

  const employee = computeEmployeeContributions(brutAnnuel, params);
  const netAvantIR = brutAnnuel - employee.total;
  const netImposable = netAvantIR + employee.csgNonDeductible + employee.crds;
  const montantNetSocial = netAvantIR;

  return {
    brutAnnuel,
    companySize,
    employer,
    rgdu,
    surcotisationHautsSalaires,
    cotisationsPatronalesNettes,
    superbrut,
    employee,
    netAvantIR,
    netImposable,
    montantNetSocial,
  };
}
