import type { ReformConfig } from './types';

/**
 * Calcule le salaire brut annuel après réforme du SMIC selon le mode de diffusion choisi.
 *
 * Modes :
 * - 'none' (Tassement) : seuls les salaires sous le nouveau SMIC sont relevés au plancher.
 * - 'linear_decay' (Diffusion dégressive) : hausse proportionnelle décroissant linéairement
 *   de deltaSmicPct * transmissionRate au niveau du SMIC initial jusqu'à 0 au plafond spilloverCapSmic.
 * - 'proportional' (Indexation générale) : tous les salaires varient du même pourcentage que le SMIC.
 */
export function computeReformedGross(
  brutInitialAnnuel: number,
  smicInitialAnnuel: number,
  reform: Pick<
    ReformConfig,
    'newSmicMensuel' | 'spilloverMode' | 'spilloverCapSmic' | 'spilloverTransmissionRate'
  >,
): number {
  if (brutInitialAnnuel <= 0) {
    return 0;
  }

  const newSmicAnnuel = reform.newSmicMensuel * 12;
  const deltaSmicPct = (newSmicAnnuel - smicInitialAnnuel) / smicInitialAnnuel;

  switch (reform.spilloverMode) {
    case 'none':
      return Math.max(brutInitialAnnuel, newSmicAnnuel);

    case 'proportional':
      return Math.max(0, brutInitialAnnuel * (1 + deltaSmicPct));

    case 'linear_decay': {
      const cap = Math.max(smicInitialAnnuel, reform.spilloverCapSmic * smicInitialAnnuel);
      const transmission = Math.max(0, Math.min(1, reform.spilloverTransmissionRate));

      if (brutInitialAnnuel <= smicInitialAnnuel) {
        return Math.max(brutInitialAnnuel, newSmicAnnuel);
      }

      if (brutInitialAnnuel >= cap || cap <= smicInitialAnnuel) {
        return Math.max(brutInitialAnnuel, newSmicAnnuel);
      }

      const weight = (cap - brutInitialAnnuel) / (cap - smicInitialAnnuel);
      const rate = deltaSmicPct * transmission * weight;
      const diffusedGross = brutInitialAnnuel * (1 + rate);

      return Math.max(diffusedGross, newSmicAnnuel);
    }
  }
}
