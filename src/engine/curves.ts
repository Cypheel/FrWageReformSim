import { PARAMS_2026 } from './params2026';
import { resolveRgduParams } from './payroll';
import { resolveReformRgduSmicRef, simulateReformComparison } from './simulator';
import type {
  CompanySize,
  HouseholdConfig,
  LegislationParams,
  ReformComparisonResult,
  ReformConfig,
} from './types';

export interface DiscontinuityMarker {
  kind: 'baseline_rgdu' | 'reform_rgdu';
  label: string;
  brutInitialAnnuel: number;
  multipleSmicInitial: number;
}

export interface CurveDataset {
  points: ReformComparisonResult[];
  markers: DiscontinuityMarker[];
}

/**
 * Trouve le salaire brut initial qui, après spillover, atteint exactement `targetReformedBrut`.
 * Permet d'injecter les points juste avant/après la marche RGDU de la réforme dans l'espace brut initial.
 */
function invertSpilloverToInitialGross(
  targetReformedBrut: number,
  smicInitialAnnuel: number,
  reform: ReformConfig,
): number | null {
  const newSmicAnnuel = reform.newSmicMensuel * 12;
  if (targetReformedBrut <= newSmicAnnuel) {
    return null;
  }

  const deltaSmicPct = (newSmicAnnuel - smicInitialAnnuel) / smicInitialAnnuel;

  switch (reform.spilloverMode) {
    case 'none':
      return targetReformedBrut;

    case 'proportional': {
      const factor = 1 + deltaSmicPct;
      return factor > 0 ? targetReformedBrut / factor : null;
    }

    case 'linear_decay': {
      const cap = Math.max(smicInitialAnnuel, reform.spilloverCapSmic * smicInitialAnnuel);
      if (targetReformedBrut >= cap) {
        return targetReformedBrut;
      }
      // Résolution quadratique exacte sur (smicInitial, cap) :
      // x * (1 + k * (cap - x) / (cap - s)) = target
      const transmission = Math.max(0, Math.min(1, reform.spilloverTransmissionRate));
      const k = deltaSmicPct * transmission;
      if (Math.abs(k) < 1e-9 || cap <= smicInitialAnnuel) {
        return targetReformedBrut;
      }
      const denom = cap - smicInitialAnnuel;
      // - (k / denom) x^2 + (1 + k * cap / denom) x - target = 0
      const a = -k / denom;
      const b = 1 + (k * cap) / denom;
      const c = -targetReformedBrut;
      const disc = b * b - 4 * a * c;
      if (disc < 0) {
        return targetReformedBrut;
      }
      const sqrtDisc = Math.sqrt(disc);
      const r1 = (-b + sqrtDisc) / (2 * a);
      const r2 = (-b - sqrtDisc) / (2 * a);
      if (r1 >= smicInitialAnnuel && r1 <= cap) return r1;
      if (r2 >= smicInitialAnnuel && r2 <= cap) return r2;
      return targetReformedBrut;
    }
  }
}

/**
 * Génère une grille de salaires bruts annuels entre `minMultiple` et `maxMultiple` SMIC,
 * en injectant explicitement les points juste avant/après les seuils de discontinuité :
 * - seuil RGDU Baseline (marche T_min = 2 % autour de 3 SMIC janv. 2026)
 * - seuil RGDU Réforme (après inversion éventuelle du spillover)
 * - plancher nouveau SMIC et plafond de diffusion
 */
export function generateSalaryGrid(options: {
  minMultiple: number;
  maxMultiple: number;
  stepMultiple: number;
  reform: ReformConfig;
  params?: LegislationParams;
}): { bruts: number[]; markers: DiscontinuityMarker[] } {
  const params = options.params ?? PARAMS_2026;
  const smic = params.smicAnnuelActuel;
  const minBrut = options.minMultiple * smic;
  const maxBrut = options.maxMultiple * smic;
  const cliffDelta = 0.5; // ±0,50 €/an pour capturer la marche verticale exacte

  const rawPoints: number[] = [];
  const steps = Math.round((options.maxMultiple - options.minMultiple) / options.stepMultiple);
  for (let i = 0; i <= steps; i++) {
    const mult = options.minMultiple + i * options.stepMultiple;
    rawPoints.push(Math.min(maxBrut, mult * smic));
  }
  rawPoints.push(maxBrut);

  const markers: DiscontinuityMarker[] = [];

  const pushCliffPair = (brutThreshold: number) => {
    const before = brutThreshold - cliffDelta;
    const after = brutThreshold + cliffDelta;
    if (before >= minBrut && before <= maxBrut) rawPoints.push(before);
    if (after >= minBrut && after <= maxBrut) rawPoints.push(after);
  };

  // 1. Marche RGDU Baseline
  if (params.rgdu.enabled) {
    const baseCliff = params.rgdu.seuilMultiple * params.smicAnnuelRefRgdu;
    if (baseCliff >= minBrut && baseCliff <= maxBrut) {
      pushCliffPair(baseCliff);
      markers.push({
        kind: 'baseline_rgdu',
        label: `Seuil RGDU base (${(baseCliff / smic).toFixed(2)} SMIC)`,
        brutInitialAnnuel: baseCliff,
        multipleSmicInitial: baseCliff / smic,
      });
    }
  }

  // 2. Marche RGDU Réforme
  const reformRgdu = resolveRgduParams(params.rgdu, options.reform.rgduOverride);
  if (reformRgdu.enabled) {
    const reformSmicRef = resolveReformRgduSmicRef(options.reform, params);
    const reformCliffPost = reformRgdu.seuilMultiple * reformSmicRef;
    const reformCliffInitial = invertSpilloverToInitialGross(reformCliffPost, smic, options.reform);
    if (
      reformCliffInitial !== null &&
      reformCliffInitial >= minBrut &&
      reformCliffInitial <= maxBrut
    ) {
      pushCliffPair(reformCliffInitial);
      markers.push({
        kind: 'reform_rgdu',
        label: `Seuil RGDU réforme (${(reformCliffInitial / smic).toFixed(2)} SMIC)`,
        brutInitialAnnuel: reformCliffInitial,
        multipleSmicInitial: reformCliffInitial / smic,
      });
    }
  }

  // 3. Points d'inflexion : nouveau SMIC plancher, plafond de diffusion et seuil de surcotisation hauts salaires
  const newSmicAnnuel = options.reform.newSmicMensuel * 12;
  if (newSmicAnnuel > minBrut && newSmicAnnuel < maxBrut) {
    rawPoints.push(newSmicAnnuel - cliffDelta, newSmicAnnuel, newSmicAnnuel + cliffDelta);
  }
  if (options.reform.spilloverMode === 'linear_decay') {
    const capBrut = options.reform.spilloverCapSmic * smic;
    if (capBrut > minBrut && capBrut < maxBrut) {
      rawPoints.push(capBrut);
    }
  }
  if (options.reform.highWageSurchargeEnabled && options.reform.highWageSurchargeRate > 0) {
    const surchargeThresholdPost = options.reform.highWageSurchargeThresholdSmic * smic;
    const surchargeThresholdInit = invertSpilloverToInitialGross(
      surchargeThresholdPost,
      smic,
      options.reform,
    );
    if (
      surchargeThresholdInit !== null &&
      surchargeThresholdInit > minBrut &&
      surchargeThresholdInit < maxBrut
    ) {
      // ±125 €/an encadre le pas de différence finie (120 €) pour rendre net le cran de TMER
      rawPoints.push(
        surchargeThresholdInit - 125,
        surchargeThresholdInit,
        surchargeThresholdInit + 1,
      );
    }
  }

  // Tri croissant et dédoublonnage fin (< 0,05 €) en conservant les paires ±0,50 €
  rawPoints.sort((a, b) => a - b);
  const bruts: number[] = [];
  for (const val of rawPoints) {
    if (val < minBrut - 1e-6 || val > maxBrut + 1e-6) continue;
    const last = bruts[bruts.length - 1];
    if (last === undefined || val - last >= 0.05) {
      bruts.push(val);
    }
  }

  return { bruts, markers };
}

/**
 * Calcule l'ensemble des points de courbe (Baseline vs Réforme) avec les marches RGDU explicites.
 */
export function generateCurveDataset(options: {
  minMultiple: number;
  maxMultiple: number;
  stepMultiple: number;
  companySize: CompanySize;
  household: HouseholdConfig;
  reform: ReformConfig;
  params?: LegislationParams;
}): CurveDataset {
  const params = options.params ?? PARAMS_2026;
  const { bruts, markers } = generateSalaryGrid({
    minMultiple: options.minMultiple,
    maxMultiple: options.maxMultiple,
    stepMultiple: options.stepMultiple,
    reform: options.reform,
    params,
  });

  const points = bruts.map((brut) =>
    simulateReformComparison(brut, options.companySize, options.household, options.reform, params),
  );

  return { points, markers };
}
