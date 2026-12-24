/**
 * Contrats de données du moteur de calcul (France 2026).
 * Convention : tous les montants monétaires internes sont exprimés en euros ANNUELS,
 * sauf mention explicite (`Mensuel`, `Horaire`).
 */

export type CompanySize = 'under50' | 'over50';

export type HouseholdType =
  | 'single'
  | 'couple_dual'
  | 'single_parent_1'
  | 'couple_2_children';

export type HousingStatus = 'renter_no_apl' | 'renter_with_apl' | 'owner';

export type SpilloverMode = 'none' | 'linear_decay' | 'proportional';

export type RgduIndexationMode = 'frozen' | 'proportional' | 'aligned';

export interface RgduParams {
  /** Active ou supprime complètement la RGDU */
  enabled: boolean;
  /** Multiple de SMIC au-delà duquel la RGDU s'annule (3.0 en 2026) */
  seuilMultiple: number;
  /** Exposant de convexité P (1.75 en 2026) */
  exponentP: number;
  /** Taux plancher minimal T_min (0.0200 en 2026) */
  tMin: number;
  /** Amplitude maximale T_delta pour entreprise < 50 salariés (0.3781 en 2026) */
  tDeltaUnder50: number;
  /** Amplitude maximale T_delta pour entreprise >= 50 salariés (0.3821 en 2026) */
  tDeltaOver50: number;
}

export interface EmployerRatesParams {
  maladie: number;
  vieillessePlafonnee: number;
  vieillesseDeplafonnee: number;
  allocationsFamiliales: number;
  chomage: number;
  ags: number;
  atmp: number;
  atmpPartMutualiseePlafond: number;
  csa: number;
  fnalUnder50: number;
  fnalOver50: number;
  agircArrcoT1: number;
  cegT1: number;
  agircArrcoT2: number;
  cegT2: number;
  cet: number;
  autresCotisationsUnder50: number;
  autresCotisationsOver50: number;
}

export interface EmployeeRatesParams {
  vieillessePlafonnee: number;
  vieillesseDeplafonnee: number;
  agircArrcoT1: number;
  cegT1: number;
  agircArrcoT2: number;
  cegT2: number;
  cet: number;
  csgAssietteAbattementTaux: number;
  csgDeductible: number;
  csgNonDeductible: number;
  crdsNonDeductible: number;
}

export interface IncomeTaxBracket {
  /** Borne supérieure de la tranche (Infinity pour la dernière tranche) */
  upTo: number;
  /** Taux marginal de la tranche (ex: 0.11 pour 11 %) */
  rate: number;
}

export interface IncomeTaxParams {
  abattementFraisProTaux: number;
  abattementFraisProMin: number;
  abattementFraisProMax: number;
  plafondDemiPartEnfant: number;
  plafondPremierePartParentIsole: number;
  brackets: IncomeTaxBracket[];
  decotePlafondSeul: number;
  decotePlafondCouple: number;
  decotePente: number;
  seuilRecouvrement: number;
}

export interface PrimeActiviteParams {
  montantForfaitaireBase: number;
  penteRevenusPro: number;
  bonificationSeuilMinMensuel: number;
  bonificationSeuilMaxMensuel: number;
  bonificationMaxMensuel: number;
  forfaitLogement1Pers: number;
  forfaitLogement2Pers: number;
  forfaitLogement3PersEtPlus: number;
  majorationIsolementBase: number;
  majorationIsolementParEnfant: number;
  seuilVersementMensuel: number;
}

export interface AplParams {
  /** Loyer de référence mensuel Zone 2 (1 personne) */
  loyerReference1Pers: number;
  /** Loyer de référence mensuel Zone 2 (2 personnes) */
  loyerReference2Pers: number;
  /** Majoration du loyer de référence par personne supplémentaire (3+) */
  loyerReferenceParPersSupp: number;
  /** Forfait charges mensuel (1 personne) */
  forfaitCharges1Pers: number;
  /** Majoration forfait charges par personne supplémentaire */
  forfaitChargesParPersSupp: number;
  /** Participation personnelle minimale P0 absolue (€/mois) */
  participationMinAbsolue: number;
  /** Participation personnelle minimale en % de (L + C) */
  participationMinTaux: number;
  /** Abattement ressources mensuel R0 (1 personne) */
  abattementR0Base1Pers: number;
  /** Abattement ressources mensuel R0 (2 personnes) */
  abattementR0Base2Pers: number;
  /** Majoration de R0 par personne supplémentaire */
  abattementR0ParPersSupp: number;
  /** Pente de dégressivité sur (Rp - R0) */
  penteRessources: number;
  /** Seuil minimal de versement mensuel */
  seuilVersementMensuel: number;
}

export interface MacroFeedbackParams {
  /** Taux de retour TVA moyen sur la consommation induite */
  vatRate: number;
  /** Propension marginale à consommer à 1 SMIC */
  mpcAt1Smic: number;
  /** Propension marginale à consommer à 5 SMIC */
  mpcAt5Smic: number;
  /** Taux normal d'Impôt sur les Sociétés (0.25) */
  citRate: number;
  /** Fraction de la masse salariale dans des entreprises bénéficiaires à l'IS (0.70) */
  profitableFirmsShare: number;
}

export interface LegislationParams {
  heuresAnnuellesTempsPlein: number;
  heuresMensuellesTempsPlein: number;
  smicHoraireJan2026: number;
  smicMensuelJan2026: number;
  smicAnnuelRefRgdu: number;
  smicHoraireActuel: number;
  smicMensuelActuel: number;
  smicAnnuelActuel: number;
  pass: number;
  pmss: number;
  employerRates: EmployerRatesParams;
  rgdu: RgduParams;
  employeeRates: EmployeeRatesParams;
  incomeTax: IncomeTaxParams;
  primeActivite: PrimeActiviteParams;
  apl: AplParams;
  feedback: MacroFeedbackParams;
}

export interface RgduOverride {
  enabled?: boolean;
  seuilMultiple?: number;
  exponentP?: number;
  tMin?: number;
  tDeltaUnder50?: number;
  tDeltaOver50?: number;
}

export interface ReformConfig {
  /** Nouveau SMIC mensuel brut cible en € (temps plein 35h) */
  newSmicMensuel: number;
  /**
   * Mode d'indexation de l'ancre SMIC de la RGDU :
   * - 'frozen' : gelée au SMIC janv. 2026 (21 876,40 €)
   * - 'proportional' : ancre janv. 2026 × variation % du SMIC (préserve l'écart de gel 2026)
   * - 'aligned' : ancre alignée sur le nouveau SMIC (rattrapage complet du gel inclus)
   */
  rgduIndexationMode: RgduIndexationMode;
  /** Surcharges optionnelles des paramètres RGDU */
  rgduOverride?: RgduOverride;
  /** Mode de diffusion de la hausse du SMIC sur l'échelle des salaires */
  spilloverMode: SpilloverMode;
  /** Plafond de diffusion en multiples du SMIC initial (utilisé pour 'linear_decay', ex: 2.0) */
  spilloverCapSmic: number;
  /** Taux de transmission à la borne basse pour 'linear_decay' (0 à 1, défaut 1.0) */
  spilloverTransmissionRate: number;
  /** Inclure l'effet retour TVA dans le solde APU total */
  includeVatFeedback: boolean;
  /** Inclure l'effet Impôt sur les Sociétés dans le solde APU total */
  includeCitFeedback: boolean;
  /** Active une surcotisation patronale marginale sur la fraction de brut au-delà du seuil */
  highWageSurchargeEnabled: boolean;
  /** Seuil de déclenchement en multiples du SMIC actif de base (22 768,20 €/an, défaut 2.5) */
  highWageSurchargeThresholdSmic: number;
  /** Taux marginal de surcotisation sur la part > seuil (0 à 0.20, défaut 0) */
  highWageSurchargeRate: number;
}

export interface HouseholdConfig {
  type: HouseholdType;
  isCouple: boolean;
  childrenCount: number;
  isSingleParent: boolean;
  /** Salaire brut annuel du conjoint (0 si célibataire ou mono-actif) */
  partnerBrutAnnuel: number;
  /** Statut d'occupation du logement (pilote APL et forfait logement) */
  housingStatus: HousingStatus;
}

export interface EmployerContributionsBreakdown {
  maladie: number;
  vieillessePlafonnee: number;
  vieillesseDeplafonnee: number;
  allocationsFamiliales: number;
  chomage: number;
  ags: number;
  atmp: number;
  atmpEligibleRgdu: number;
  csa: number;
  fnal: number;
  agircArrcoCegT1: number;
  agircArrcoCegT2: number;
  cet: number;
  autresCotisations: number;
  /** Total des cotisations patronales de droit commun avant RGDU */
  totalBrut: number;
  /** Sous-total des cotisations patronales éligibles à l'imputation RGDU */
  totalEligibleRgdu: number;
}

export interface EmployeeContributionsBreakdown {
  vieillessePlafonnee: number;
  vieillesseDeplafonnee: number;
  agircArrcoCegT1: number;
  agircArrcoCegT2: number;
  cet: number;
  cotisationsHorsCsg: number;
  assietteCsgCrds: number;
  csgDeductible: number;
  csgNonDeductible: number;
  crds: number;
  total: number;
}

export interface RgduResult {
  /** Coefficient théorique non arrondi */
  coefficientBrut: number;
  /** Coefficient légal arrondi à 4 décimales */
  coefficient: number;
  /** Montant théorique R * C avant plafonnement */
  montantAvantPlafond: number;
  /** Montant annuel effectif de la RGDU (plafonné aux cotisations éligibles) */
  montant: number;
  /** SMIC annuel de référence utilisé pour le calcul */
  smicRefUtilise: number;
}

export interface PayrollResult {
  brutAnnuel: number;
  companySize: CompanySize;
  employer: EmployerContributionsBreakdown;
  rgdu: RgduResult;
  /** Surcotisation patronale marginale sur la fraction de brut > seuil (hors champ RGDU) */
  surcotisationHautsSalaires: number;
  /** Cotisations patronales nettes effectivement dues après RGDU (+ surcotisation éventuelle) */
  cotisationsPatronalesNettes: number;
  /** Coût total employeur annuel (brut + cotisations patronales nettes) */
  superbrut: number;
  employee: EmployeeContributionsBreakdown;
  netAvantIR: number;
  netImposable: number;
  montantNetSocial: number;
}

export interface IncomeTaxResult {
  revenuNetImposableFoyer: number;
  partsFiscales: number;
  impotSansPlafondQF: number;
  impotBrut: number;
  decote: number;
  impotNet: number;
  tauxMoyen: number;
}

export interface BenefitsResult {
  primeActiviteMensuelle: number;
  primeActiviteAnnuelle: number;
  aplMensuelle: number;
  aplAnnuelle: number;
  forfaitLogementMensuel: number;
  bonificationTotaleMensuelle: number;
  totalPrestationsAnnuelles: number;
}

export interface IndividualStateResult {
  payroll: PayrollResult;
  partnerPayroll: PayrollResult | null;
  incomeTax: IncomeTaxResult;
  benefits: BenefitsResult;
  /** Coût total employeur du foyer (salarié principal + conjoint si présent) */
  superbrut: number;
  /** Salaire brut annuel total du foyer */
  brutTotal: number;
  /** Net avant impôt total du foyer */
  netAvantIR: number;
  /** Net après impôt sur le revenu du foyer */
  netApresIR: number;
  /** Revenu net disponible annuel = netApresIR + prestations */
  netDisponible: number;
  /** Recettes publiques directes = cotis patronales nettes + cotis salariales/CSG + IR */
  recettesApuDirectes: number;
  /** Dépenses publiques directes = Prime d'activité + APL */
  depensesApuDirectes: number;
  /** Solde APU direct = recettesApuDirectes - depensesApuDirectes */
  soldeApuDirect: number;
}

export interface MarginalRatesResult {
  /** Taux marginal effectif de prélèvement sur le coût superbrut (1 - dNetDispo / dSuperbrut) */
  tmerSuperbrut: number;
  /** Taux marginal effectif de prélèvement sur le salaire brut (1 - dNetDispo / dBrut) */
  tmerBrut: number;
  /** Coût employeur supplémentaire requis pour +100 € de revenu net disponible */
  coutMarginalPour100Net: number;
}

export interface ReformComparisonResult {
  brutInitialAnnuel: number;
  multipleSmicInitial: number;
  baseline: IndividualStateResult;
  reform: IndividualStateResult;
  /** Écarts Réforme - Baseline (en €/an) */
  delta: {
    brut: number;
    superbrut: number;
    /** Part de deltaSuperbrut due à la hausse du brut et des cotisations patronales brutes avant RGDU */
    effetHausseSalarialeDirecte: number;
    /** Part de deltaSuperbrut due à la variation de RGDU (négatif = gain d'aubaine employeur) */
    effetVariationRgdu: number;
    /** Part de deltaSuperbrut due à la surcotisation patronale marginale hauts salaires */
    surcotisationHautsSalaires: number;
    cotisationsPatronalesBrutes: number;
    rgdu: number;
    cotisationsPatronalesNettes: number;
    cotisationsSalarialesEtCsg: number;
    netAvantIR: number;
    impotRevenu: number;
    netApresIR: number;
    primeActivite: number;
    apl: number;
    prestations: number;
    netDisponible: number;
    soldeApuDirect: number;
    retourTva: number;
    effetIs: number;
    soldeApuTotal: number;
  };
  marginalBaseline: MarginalRatesResult;
  marginalReform: MarginalRatesResult;
}
