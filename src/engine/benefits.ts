import type { BenefitsResult, HouseholdConfig, LegislationParams } from './types';

function getHouseholdPersonCount(household: HouseholdConfig): number {
  return (household.isCouple ? 2 : 1) + Math.max(0, Math.floor(household.childrenCount));
}

/**
 * Calcule le coefficient de majoration du montant forfaitaire de la Prime d'activité.
 */
function getPrimeActiviteFamilyMultiplier(
  household: HouseholdConfig,
  params: LegislationParams,
): number {
  const children = Math.max(0, Math.floor(household.childrenCount));

  if (!household.isCouple && household.isSingleParent && children >= 1) {
    return (
      params.primeActivite.majorationIsolementBase +
      params.primeActivite.majorationIsolementParEnfant * children
    );
  }

  const adults = household.isCouple ? 2 : 1;
  const totalPersons = adults + children;

  if (totalPersons <= 1) {
    return 1.0;
  }
  if (totalPersons === 2) {
    return 1.5;
  }
  if (totalPersons === 3) {
    return 1.8;
  }
  if (totalPersons === 4) {
    return 2.1;
  }

  // Au-delà de 4 personnes (ex: couple + 3 enfants ou plus) : +0,40 par personne supplémentaire
  return 2.1 + (totalPersons - 4) * 0.4;
}

/**
 * Bonification individuelle mensuelle de la Prime d'activité selon le MNS mensuel d'un actif.
 */
export function computeBonificationIndividuelle(
  mnsMensuel: number,
  params: LegislationParams,
): number {
  const {
    bonificationSeuilMinMensuel,
    bonificationSeuilMaxMensuel,
    bonificationMaxMensuel,
  } = params.primeActivite;

  if (mnsMensuel <= bonificationSeuilMinMensuel) {
    return 0;
  }
  if (mnsMensuel >= bonificationSeuilMaxMensuel) {
    return bonificationMaxMensuel;
  }

  const progress =
    (mnsMensuel - bonificationSeuilMinMensuel) /
    (bonificationSeuilMaxMensuel - bonificationSeuilMinMensuel);
  return bonificationMaxMensuel * progress;
}

/**
 * Calcule l'APL mensuelle simplifiée (Zone 2) lorsque le foyer est locataire avec APL activée.
 */
export function computeAplMensuelle(
  mnsFoyerMensuel: number,
  household: HouseholdConfig,
  params: LegislationParams,
): number {
  if (household.housingStatus !== 'renter_with_apl') {
    return 0;
  }

  const a = params.apl;
  const persons = getHouseholdPersonCount(household);

  const loyerReference =
    persons <= 1
      ? a.loyerReference1Pers
      : persons === 2
        ? a.loyerReference2Pers
        : a.loyerReference2Pers + (persons - 2) * a.loyerReferenceParPersSupp;

  const forfaitCharges =
    a.forfaitCharges1Pers + Math.max(0, persons - 1) * a.forfaitChargesParPersSupp;

  const participationMin = Math.max(
    a.participationMinAbsolue,
    a.participationMinTaux * (loyerReference + forfaitCharges),
  );

  const abattementR0 =
    persons <= 1
      ? a.abattementR0Base1Pers
      : persons === 2
        ? a.abattementR0Base2Pers
        : a.abattementR0Base2Pers + (persons - 2) * a.abattementR0ParPersSupp;

  const participationRessources =
    a.penteRessources * Math.max(0, mnsFoyerMensuel - abattementR0);

  const aplBrute = loyerReference + forfaitCharges - participationMin - participationRessources;

  return aplBrute < a.seuilVersementMensuel ? 0 : aplBrute;
}

/**
 * Calcule le forfait logement mensuel imputé sur la Prime d'activité.
 * En pratique CAF : 0 € si locataire sans APL ; sinon plafonné à l'APL réellement perçue pour un locataire,
 * ou forfait plein pour un propriétaire.
 */
function computeForfaitLogementMensuel(
  household: HouseholdConfig,
  aplMensuelle: number,
  params: LegislationParams,
): number {
  if (household.housingStatus === 'renter_no_apl') {
    return 0;
  }

  const persons = getHouseholdPersonCount(household);
  const { forfaitLogement1Pers, forfaitLogement2Pers, forfaitLogement3PersEtPlus } =
    params.primeActivite;

  const forfaitPlein =
    persons <= 1
      ? forfaitLogement1Pers
      : persons === 2
        ? forfaitLogement2Pers
        : forfaitLogement3PersEtPlus;

  if (household.housingStatus === 'owner') {
    return forfaitPlein;
  }

  // Locataire avec module APL activé : forfait logement plafonné au montant d'APL effectivement perçu
  return Math.min(aplMensuelle, forfaitPlein);
}

/**
 * Calcule les prestations sociales (Prime d'activité 2026 + APL simplifiée) en mensuel et annuel.
 */
export function computeBenefits(
  earnerMnsAnnuels: number[],
  household: HouseholdConfig,
  params: LegislationParams,
): BenefitsResult {
  const mnsMensuels = earnerMnsAnnuels.map((m) => Math.max(0, m) / 12);
  const mnsFoyerMensuel = mnsMensuels.reduce((sum, v) => sum + v, 0);

  const aplMensuelle = computeAplMensuelle(mnsFoyerMensuel, household, params);
  const forfaitLogementMensuel = computeForfaitLogementMensuel(
    household,
    aplMensuelle,
    params,
  );

  const pa = params.primeActivite;
  const multiplier = getPrimeActiviteFamilyMultiplier(household, params);
  const montantForfaitaireMajore = pa.montantForfaitaireBase * multiplier;

  const bonificationTotaleMensuelle = mnsMensuels.reduce(
    (sum, m) => sum + computeBonificationIndividuelle(m, params),
    0,
  );

  const primeBruteMensuelle =
    montantForfaitaireMajore +
    pa.penteRevenusPro * mnsFoyerMensuel +
    bonificationTotaleMensuelle -
    mnsFoyerMensuel -
    forfaitLogementMensuel;

  const primeActiviteMensuelle =
    primeBruteMensuelle < pa.seuilVersementMensuel ? 0 : primeBruteMensuelle;

  const primeActiviteAnnuelle = primeActiviteMensuelle * 12;
  const aplAnnuelle = aplMensuelle * 12;

  return {
    primeActiviteMensuelle,
    primeActiviteAnnuelle,
    aplMensuelle,
    aplAnnuelle,
    forfaitLogementMensuel,
    bonificationTotaleMensuelle,
    totalPrestationsAnnuelles: primeActiviteAnnuelle + aplAnnuelle,
  };
}
