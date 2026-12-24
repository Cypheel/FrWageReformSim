import type { HouseholdConfig, HouseholdType, LegislationParams, ReformConfig } from './types';

/**
 * Constantes officielles de la législation France 2026 (baseline).
 * Tous les seuils et barèmes sont clonables et surchargeables.
 */
export const PARAMS_2026: LegislationParams = {
  heuresAnnuellesTempsPlein: 1820,
  heuresMensuellesTempsPlein: 151.67,

  // SMIC au 1er janvier 2026 (ancre légale de la RGDU 2026)
  smicHoraireJan2026: 12.02,
  smicMensuelJan2026: 1823.03,
  smicAnnuelRefRgdu: 21876.4, // 12.02 * 1820

  // SMIC en vigueur au 1er décembre 2026
  smicHoraireActuel: 12.51,
  smicMensuelActuel: 1897.35,
  smicAnnuelActuel: 22768.2, // 12.51 * 1820

  // Plafond de la Sécurité sociale 2026
  pass: 48060,
  pmss: 4005,

  // Cotisations patronales de droit commun (hors RGDU)
  employerRates: {
    maladie: 0.13,
    vieillessePlafonnee: 0.0855,
    vieillesseDeplafonnee: 0.0211,
    allocationsFamiliales: 0.0525,
    chomage: 0.04,
    ags: 0.0025,
    atmp: 0.02,
    atmpPartMutualiseePlafond: 0.0049,
    csa: 0.003,
    fnalUnder50: 0.001,
    fnalOver50: 0.005,
    agircArrcoT1: 0.0472,
    cegT1: 0.0129,
    agircArrcoT2: 0.1295,
    cegT2: 0.0162,
    cet: 0.0021,
    autresCotisationsUnder50: 0.025,
    autresCotisationsOver50: 0.04,
  },

  // Réduction Générale Dégressive Unique (RGDU 2026)
  rgdu: {
    enabled: true,
    seuilMultiple: 3.0,
    exponentP: 1.75,
    tMin: 0.02,
    tDeltaUnder50: 0.3781, // Max 0.3981
    tDeltaOver50: 0.3821, // Max 0.4021
  },

  // Cotisations salariales & CSG/CRDS
  employeeRates: {
    vieillessePlafonnee: 0.069,
    vieillesseDeplafonnee: 0.004,
    agircArrcoT1: 0.0315,
    cegT1: 0.0086,
    agircArrcoT2: 0.0864,
    cegT2: 0.0108,
    cet: 0.0014,
    csgAssietteAbattementTaux: 0.9825,
    csgDeductible: 0.068,
    csgNonDeductible: 0.024,
    crdsNonDeductible: 0.005,
  },

  // Impôt sur le revenu — barème 2026
  incomeTax: {
    abattementFraisProTaux: 0.1,
    abattementFraisProMin: 479,
    abattementFraisProMax: 14426,
    plafondDemiPartEnfant: 1791,
    plafondPremierePartParentIsole: 4224,
    brackets: [
      { upTo: 11600, rate: 0.0 },
      { upTo: 29579, rate: 0.11 },
      { upTo: 84577, rate: 0.3 },
      { upTo: 181917, rate: 0.41 },
      { upTo: Infinity, rate: 0.45 },
    ],
    decotePlafondSeul: 897,
    decotePlafondCouple: 1483,
    decotePente: 0.4525,
    seuilRecouvrement: 61,
  },

  // Prime d'activité 2026 (valeurs mensuelles)
  primeActivite: {
    montantForfaitaireBase: 638.28,
    penteRevenusPro: 0.5985,
    bonificationSeuilMinMensuel: 709.18,
    bonificationSeuilMaxMensuel: 1443.0,
    bonificationMaxMensuel: 175.0,
    forfaitLogement1Pers: 76.59,
    forfaitLogement2Pers: 153.19,
    forfaitLogement3PersEtPlus: 189.57,
    majorationIsolementBase: 1.28412,
    majorationIsolementParEnfant: 0.42804,
    seuilVersementMensuel: 15.0,
  },

  // APL simplifiée Zone 2 (activable via housingStatus === 'renter_with_apl')
  apl: {
    loyerReference1Pers: 325,
    loyerReference2Pers: 375,
    loyerReferenceParPersSupp: 55,
    forfaitCharges1Pers: 60,
    forfaitChargesParPersSupp: 13,
    participationMinAbsolue: 38,
    participationMinTaux: 0.085,
    abattementR0Base1Pers: 560,
    abattementR0Base2Pers: 720,
    abattementR0ParPersSupp: 160,
    penteRessources: 0.26,
    seuilVersementMensuel: 15,
  },

  // Effets macroéconomiques induits (TVA et IS)
  feedback: {
    vatRate: 0.12,
    mpcAt1Smic: 0.95,
    mpcAt5Smic: 0.5,
    citRate: 0.25,
    profitableFirmsShare: 0.7,
  },
};

export function cloneParams(params: LegislationParams = PARAMS_2026): LegislationParams {
  return structuredClone(params);
}

/**
 * Construit une configuration de foyer standard à partir d'un profil type.
 */
export function createHouseholdPreset(
  type: HouseholdType,
  options?: {
    includeApl?: boolean;
    partnerBrutAnnuel?: number;
  },
): HouseholdConfig {
  const housingStatus = options?.includeApl ? 'renter_with_apl' : 'renter_no_apl';

  switch (type) {
    case 'single':
      return {
        type,
        isCouple: false,
        childrenCount: 0,
        isSingleParent: false,
        partnerBrutAnnuel: 0,
        housingStatus,
      };
    case 'single_parent_1':
      return {
        type,
        isCouple: false,
        childrenCount: 1,
        isSingleParent: true,
        partnerBrutAnnuel: 0,
        housingStatus,
      };
    case 'couple_dual':
      return {
        type,
        isCouple: true,
        childrenCount: 0,
        isSingleParent: false,
        partnerBrutAnnuel: options?.partnerBrutAnnuel ?? PARAMS_2026.smicAnnuelActuel * 1.2,
        housingStatus,
      };
    case 'couple_2_children':
      return {
        type,
        isCouple: true,
        childrenCount: 2,
        isSingleParent: false,
        partnerBrutAnnuel: options?.partnerBrutAnnuel ?? PARAMS_2026.smicAnnuelActuel * 1.2,
        housingStatus,
      };
  }
}

/**
 * Configuration de réforme neutre (identique à la baseline 2026).
 */
export const NEUTRAL_REFORM: ReformConfig = {
  newSmicMensuel: PARAMS_2026.smicMensuelActuel,
  rgduIndexationMode: 'frozen',
  spilloverMode: 'none',
  spilloverCapSmic: 2.0,
  spilloverTransmissionRate: 1.0,
  includeVatFeedback: false,
  includeCitFeedback: false,
  highWageSurchargeEnabled: false,
  highWageSurchargeThresholdSmic: 2.5,
  highWageSurchargeRate: 0,
};
