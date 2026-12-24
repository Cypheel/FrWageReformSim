import { NEUTRAL_REFORM, PARAMS_2026 } from '../engine/params2026';
import type { ReformConfig } from '../engine/types';

export interface ReformPreset {
  id: string;
  title: string;
  shortLabel: string;
  description: string;
  config: ReformConfig;
}

const smicPlus10 = Math.round(PARAMS_2026.smicMensuelActuel * 1.1 * 100) / 100;

export const REFORM_PRESETS: ReformPreset[] = [
  {
    id: 'smic_plus_10_aligned',
    title: 'Coup de pouce SMIC +10 % (RGDU alignée)',
    shortLabel: 'SMIC +10 % · RGDU alignée',
    description:
      'Ancre RGDU alignée sur le nouveau SMIC (rattrapage du gel 2026 inclus) : met en évidence l’effet d’aubaine entre 1,1 et 3,3 SMIC.',
    config: {
      ...NEUTRAL_REFORM,
      newSmicMensuel: smicPlus10,
      rgduIndexationMode: 'aligned',
      spilloverMode: 'none',
    },
  },
  {
    id: 'smic_plus_10_frozen',
    title: 'Coup de pouce SMIC +10 % (RGDU gelée, règle 2026)',
    shortLabel: 'SMIC +10 % · RGDU gelée',
    description:
      'Ancre RGDU figée au SMIC janv. 2026 (21 876 €) : aucun effet d’aubaine au-dessus du SMIC, hausse du coût employeur concentrée sur les bas salaires.',
    config: {
      ...NEUTRAL_REFORM,
      newSmicMensuel: smicPlus10,
      rgduIndexationMode: 'frozen',
      spilloverMode: 'none',
    },
  },
  {
    id: 'smic_plus_10_spillover',
    title: 'SMIC +10 % + Diffusion jusqu’à 1,8 SMIC',
    shortLabel: 'SMIC +10 % · Diffusion 1,8x',
    description:
      'Diffusion dégressive de la hausse pour préserver la hiérarchie salariale jusqu’à 1,8 SMIC, avec indexation proportionnelle de la RGDU.',
    config: {
      ...NEUTRAL_REFORM,
      newSmicMensuel: smicPlus10,
      rgduIndexationMode: 'proportional',
      spilloverMode: 'linear_decay',
      spilloverCapSmic: 1.8,
      spilloverTransmissionRate: 1.0,
    },
  },
  {
    id: 'rgdu_recenter_1_6',
    title: 'Recentrage RGDU à 1,6 SMIC',
    shortLabel: 'Recentrage RGDU 1,6 SMIC',
    description:
      'Fin des allègements généraux au-delà de 1,6 SMIC : scénario de financement ciblé sur les bas salaires.',
    config: {
      ...NEUTRAL_REFORM,
      newSmicMensuel: PARAMS_2026.smicMensuelActuel,
      rgduIndexationMode: 'frozen',
      rgduOverride: {
        seuilMultiple: 1.6,
      },
      spilloverMode: 'none',
    },
  },
  {
    id: 'smic_plus_10_neutral_state_pme',
    title: 'SMIC +10 % · Neutre État & PME',
    shortLabel: 'SMIC +10 % · Neutre État & PME',
    description:
      'Diffusion 1,8 SMIC, RGDU recentrée 2,2 SMIC (P=0,70, T_min=0 %) + surcotisation 24,0 % > 2,5 SMIC.',
    config: {
      ...NEUTRAL_REFORM,
      newSmicMensuel: smicPlus10,
      rgduIndexationMode: 'aligned',
      rgduOverride: {
        seuilMultiple: 2.2,
        exponentP: 0.7,
        tMin: 0.0,
      },
      spilloverMode: 'linear_decay',
      spilloverCapSmic: 1.8,
      spilloverTransmissionRate: 1.0,
      highWageSurchargeEnabled: true,
      highWageSurchargeThresholdSmic: 2.5,
      highWageSurchargeRate: 0.24,
    },
  },
];
