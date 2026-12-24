import type {
  HouseholdConfig,
  IncomeTaxBracket,
  IncomeTaxResult,
  LegislationParams,
} from './types';

/**
 * Calcule l'impôt pour UNE part selon le barème progressif.
 */
export function computeProgressiveScale(
  quotientFamilial: number,
  brackets: IncomeTaxBracket[],
): number {
  if (quotientFamilial <= 0) {
    return 0;
  }

  let tax = 0;
  let lowerBound = 0;

  for (const bracket of brackets) {
    if (quotientFamilial <= lowerBound) {
      break;
    }
    const taxableInBracket = Math.min(quotientFamilial, bracket.upTo) - lowerBound;
    if (taxableInBracket > 0) {
      tax += taxableInBracket * bracket.rate;
    }
    lowerBound = bracket.upTo;
  }

  return tax;
}

/**
 * Calcule l'abattement forfaitaire de 10 % pour frais professionnels sur un salaire net imposable.
 */
export function computeProfessionalAllowance(
  netImposable: number,
  params: LegislationParams,
): number {
  if (netImposable <= 0) {
    return 0;
  }
  const { abattementFraisProTaux, abattementFraisProMin, abattementFraisProMax } =
    params.incomeTax;
  const tenPercent = netImposable * abattementFraisProTaux;
  const clamped = Math.max(abattementFraisProMin, Math.min(abattementFraisProMax, tenPercent));
  return Math.min(netImposable, clamped);
}

/**
 * Calcule le nombre de parts fiscales et le plafond d'avantage lié aux demi-parts enfants.
 */
export function computeFiscalParts(
  household: HouseholdConfig,
  params: LegislationParams,
): {
  baseParts: number;
  extraParts: number;
  totalParts: number;
  plafondAvantageQF: number;
} {
  const baseParts = household.isCouple ? 2 : 1;
  const children = Math.max(0, Math.floor(household.childrenCount));

  if (children === 0) {
    return {
      baseParts,
      extraParts: 0,
      totalParts: baseParts,
      plafondAvantageQF: 0,
    };
  }

  const { plafondDemiPartEnfant, plafondPremierePartParentIsole } = params.incomeTax;

  // Enfants 1 et 2 = 0,5 part chacun ; à partir du 3e enfant = 1,0 part chacun
  const childrenParts =
    children <= 2 ? children * 0.5 : 1.0 + (children - 2) * 1.0;

  // Parent isolé (case T) : +0,5 part supplémentaire sur le 1er enfant (soit 1 part entière)
  const singleParentBonus = !household.isCouple && household.isSingleParent ? 0.5 : 0;
  const extraParts = childrenParts + singleParentBonus;

  let plafondAvantageQF: number;
  if (!household.isCouple && household.isSingleParent) {
    // Première part entière plafonnée à plafondPremierePartParentIsole, puis demi-parts standards
    const remainingHalfParts = Math.max(0, (extraParts - 1.0) * 2);
    plafondAvantageQF =
      plafondPremierePartParentIsole + remainingHalfParts * plafondDemiPartEnfant;
  } else {
    const totalHalfParts = extraParts * 2;
    plafondAvantageQF = totalHalfParts * plafondDemiPartEnfant;
  }

  return {
    baseParts,
    extraParts,
    totalParts: baseParts + extraParts,
    plafondAvantageQF,
  };
}

/**
 * Calcule l'impôt sur le revenu annuel du foyer (barème 2026 + plafonnement QF + décote + seuil 61 €).
 */
export function computeIncomeTax(
  earnerNetImposables: number[],
  household: HouseholdConfig,
  params: LegislationParams,
): IncomeTaxResult {
  const revenuNetImposableFoyer = earnerNetImposables.reduce((sum, netImp) => {
    const abattement = computeProfessionalAllowance(netImp, params);
    return sum + Math.max(0, netImp - abattement);
  }, 0);

  const { baseParts, extraParts, totalParts, plafondAvantageQF } = computeFiscalParts(
    household,
    params,
  );

  if (revenuNetImposableFoyer <= 0) {
    return {
      revenuNetImposableFoyer: 0,
      partsFiscales: totalParts,
      impotSansPlafondQF: 0,
      impotBrut: 0,
      decote: 0,
      impotNet: 0,
      tauxMoyen: 0,
    };
  }

  const { brackets, decotePlafondCouple, decotePlafondSeul, decotePente, seuilRecouvrement } =
    params.incomeTax;

  const impotSansPlafondQF =
    computeProgressiveScale(revenuNetImposableFoyer / totalParts, brackets) * totalParts;

  let impotBrut = impotSansPlafondQF;
  if (extraParts > 0) {
    const impotBase =
      computeProgressiveScale(revenuNetImposableFoyer / baseParts, brackets) * baseParts;
    impotBrut = Math.max(impotSansPlafondQF, impotBase - plafondAvantageQF);
  }

  let decote = 0;
  let impotApresDecote = impotBrut;
  if (impotBrut > 0) {
    const plafondDecote = household.isCouple ? decotePlafondCouple : decotePlafondSeul;
    decote = Math.max(0, plafondDecote - decotePente * impotBrut);
    impotApresDecote = Math.max(0, impotBrut - decote);
  }

  const impotNet = impotApresDecote < seuilRecouvrement ? 0 : impotApresDecote;
  const totalNetImposableBrut = earnerNetImposables.reduce((s, v) => s + Math.max(0, v), 0);
  const tauxMoyen = totalNetImposableBrut > 0 ? impotNet / totalNetImposableBrut : 0;

  return {
    revenuNetImposableFoyer,
    partsFiscales: totalParts,
    impotSansPlafondQF,
    impotBrut,
    decote,
    impotNet,
    tauxMoyen,
  };
}
