import { describe, expect, it } from 'vitest';
import { computeBenefits, computeBonificationIndividuelle } from '../engine/benefits';
import { generateCurveDataset } from '../engine/curves';
import { computeIncomeTax } from '../engine/incomeTax';
import { createHouseholdPreset, NEUTRAL_REFORM, PARAMS_2026 } from '../engine/params2026';
import {
  evaluateIndividualState,
  resolveReformRgduSmicRef,
  simulateReformComparison,
} from '../engine/simulator';
import { computeReformedGross } from '../engine/spillover';
import type { CompanySize, HouseholdType, ReformConfig } from '../engine/types';

describe('Validation de la thèse — Effet d’aubaine RGDU (3 modes d’indexation)', () => {
  const single = createHouseholdPreset('single');
  const brut2Smic = 2.0 * PARAMS_2026.smicAnnuelActuel;
  const smicPlus10Mensuel = PARAMS_2026.smicMensuelActuel * 1.1;

  it('Distingue correctement les ancres RGDU : frozen, proportional et aligned', () => {
    const frozenRef = resolveReformRgduSmicRef(
      { newSmicMensuel: smicPlus10Mensuel, rgduIndexationMode: 'frozen' },
      PARAMS_2026,
    );
    const propRef = resolveReformRgduSmicRef(
      { newSmicMensuel: smicPlus10Mensuel, rgduIndexationMode: 'proportional' },
      PARAMS_2026,
    );
    const alignedRef = resolveReformRgduSmicRef(
      { newSmicMensuel: smicPlus10Mensuel, rgduIndexationMode: 'aligned' },
      PARAMS_2026,
    );

    expect(frozenRef).toBeCloseTo(PARAMS_2026.smicAnnuelRefRgdu, 2);
    expect(propRef).toBeCloseTo(PARAMS_2026.smicAnnuelRefRgdu * 1.1, 2);
    expect(alignedRef).toBeCloseTo(PARAMS_2026.smicAnnuelActuel * 1.1, 2);
    expect(frozenRef).toBeLessThan(propRef);
    expect(propRef).toBeLessThan(alignedRef);

    // À variation 0 % du SMIC : 'proportional' reste neutre, 'aligned' rattrape le gel 2026
    const propZero = resolveReformRgduSmicRef(
      { newSmicMensuel: PARAMS_2026.smicMensuelActuel, rgduIndexationMode: 'proportional' },
      PARAMS_2026,
    );
    const alignedZero = resolveReformRgduSmicRef(
      { newSmicMensuel: PARAMS_2026.smicMensuelActuel, rgduIndexationMode: 'aligned' },
      PARAMS_2026,
    );
    expect(propZero).toBeCloseTo(PARAMS_2026.smicAnnuelRefRgdu, 2);
    expect(alignedZero).toBeCloseTo(PARAMS_2026.smicAnnuelActuel, 2);
  });

  it('SMIC +10 %, spillover=none à 2.0 SMIC : aubaine nulle (frozen), modérée (proportional), maximale (aligned)', () => {
    const resFrozen = simulateReformComparison(
      brut2Smic,
      'over50',
      single,
      { ...NEUTRAL_REFORM, newSmicMensuel: smicPlus10Mensuel, rgduIndexationMode: 'frozen' },
      PARAMS_2026,
    );
    const resProp = simulateReformComparison(
      brut2Smic,
      'over50',
      single,
      { ...NEUTRAL_REFORM, newSmicMensuel: smicPlus10Mensuel, rgduIndexationMode: 'proportional' },
      PARAMS_2026,
    );
    const resAligned = simulateReformComparison(
      brut2Smic,
      'over50',
      single,
      { ...NEUTRAL_REFORM, newSmicMensuel: smicPlus10Mensuel, rgduIndexationMode: 'aligned' },
      PARAMS_2026,
    );

    // Frozen : aucun effet à 2.0 SMIC
    expect(resFrozen.delta.brut).toBe(0);
    expect(resFrozen.delta.netDisponible).toBe(0);
    expect(resFrozen.delta.superbrut).toBe(0);
    expect(resFrozen.delta.soldeApuDirect).toBe(0);

    // Proportional : effet d'aubaine pur sur la seule hausse +10 %
    expect(resProp.delta.brut).toBe(0);
    expect(resProp.delta.netDisponible).toBe(0);
    expect(resProp.delta.rgdu).toBeGreaterThan(0);
    expect(resProp.delta.superbrut).toBeLessThan(0);
    expect(resProp.delta.soldeApuDirect).toBeLessThan(0);

    // Aligned : effet d'aubaine encore plus fort (rattrapage du gel 2026 inclus)
    expect(resAligned.delta.brut).toBe(0);
    expect(resAligned.delta.netDisponible).toBe(0);
    expect(resAligned.delta.rgdu).toBeGreaterThan(resProp.delta.rgdu);
    expect(resAligned.delta.superbrut).toBeLessThan(resProp.delta.superbrut);
    expect(resAligned.delta.soldeApuDirect).toBeLessThan(resProp.delta.soldeApuDirect);
    expect(resAligned.delta.effetHausseSalarialeDirecte).toBe(0);
    expect(resAligned.delta.effetVariationRgdu).toBeCloseTo(resAligned.delta.superbrut, 8);
  });
});

describe('Vérification APL & forfait logement dans la Prime d’activité', () => {
  it('Célibataire à 1.0 SMIC avec includeApl=true applique exactement 76,59 €/mois de forfait logement', () => {
    const withoutApl = evaluateIndividualState(
      PARAMS_2026.smicAnnuelActuel,
      'under50',
      createHouseholdPreset('single', { includeApl: false }),
      PARAMS_2026,
    );
    const withApl = evaluateIndividualState(
      PARAMS_2026.smicAnnuelActuel,
      'under50',
      createHouseholdPreset('single', { includeApl: true }),
      PARAMS_2026,
    );

    expect(withoutApl.benefits.aplMensuelle).toBe(0);
    expect(withoutApl.benefits.forfaitLogementMensuel).toBe(0);

    expect(withApl.benefits.aplMensuelle).toBeGreaterThan(
      PARAMS_2026.primeActivite.forfaitLogement1Pers,
    );
    expect(withApl.benefits.forfaitLogementMensuel).toBeCloseTo(
      PARAMS_2026.primeActivite.forfaitLogement1Pers,
      2,
    );
    expect(
      withoutApl.benefits.primeActiviteMensuelle - withApl.benefits.primeActiviteMensuelle,
    ).toBeCloseTo(PARAMS_2026.primeActivite.forfaitLogement1Pers, 2);
  });

  it('Parent isolé 1 enfant à 1.0 SMIC avec includeApl=true applique 153,19 €/mois de forfait logement', () => {
    const withoutApl = evaluateIndividualState(
      PARAMS_2026.smicAnnuelActuel,
      'under50',
      createHouseholdPreset('single_parent_1', { includeApl: false }),
      PARAMS_2026,
    );
    const withApl = evaluateIndividualState(
      PARAMS_2026.smicAnnuelActuel,
      'under50',
      createHouseholdPreset('single_parent_1', { includeApl: true }),
      PARAMS_2026,
    );

    expect(withApl.benefits.forfaitLogementMensuel).toBeCloseTo(
      PARAMS_2026.primeActivite.forfaitLogement2Pers,
      2,
    );
    expect(
      withoutApl.benefits.primeActiviteMensuelle - withApl.benefits.primeActiviteMensuelle,
    ).toBeCloseTo(PARAMS_2026.primeActivite.forfaitLogement2Pers, 2);
  });
});

describe('Injection des points de discontinuité RGDU (marche T_min = 2 %)', () => {
  it('Injecte explicitement les points avant/après les seuils RGDU baseline et réforme', () => {
    const single = createHouseholdPreset('single');
    const reform: ReformConfig = {
      ...NEUTRAL_REFORM,
      newSmicMensuel: PARAMS_2026.smicMensuelActuel * 1.1,
      rgduIndexationMode: 'aligned',
      spilloverMode: 'none',
    };

    const dataset = generateCurveDataset({
      minMultiple: 1.0,
      maxMultiple: 3.5,
      stepMultiple: 0.05,
      companySize: 'under50',
      household: single,
      reform,
      params: PARAMS_2026,
    });

    // Vérifier la marche verticale Baseline autour de 3 * SMIC janv. 2026 (65 629,20 €)
    const baseCliff = 3 * PARAMS_2026.smicAnnuelRefRgdu;
    const baseBefore = dataset.points.find(
      (p) => Math.abs(p.brutInitialAnnuel - (baseCliff - 0.5)) < 0.1,
    );
    const baseAfter = dataset.points.find(
      (p) => Math.abs(p.brutInitialAnnuel - (baseCliff + 0.5)) < 0.1,
    );

    expect(baseBefore !== undefined).toBe(true);
    expect(baseAfter !== undefined).toBe(true);
    expect(baseBefore!.baseline.payroll.rgdu.coefficient).toBe(0.02);
    expect(baseAfter!.baseline.payroll.rgdu.coefficient).toBe(0);

    // Vérifier la marche verticale Réforme autour de 3 * nouveau SMIC (75 135,06 €)
    const reformCliff = 3 * (reform.newSmicMensuel * 12);
    const refBefore = dataset.points.find(
      (p) => Math.abs(p.brutInitialAnnuel - (reformCliff - 0.5)) < 0.1,
    );
    const refAfter = dataset.points.find(
      (p) => Math.abs(p.brutInitialAnnuel - (reformCliff + 0.5)) < 0.1,
    );

    expect(refBefore !== undefined).toBe(true);
    expect(refAfter !== undefined).toBe(true);
    expect(refBefore!.reform.payroll.rgdu.coefficient).toBe(0.02);
    expect(refAfter!.reform.payroll.rgdu.coefficient).toBe(0);
  });
});

describe('Invariant de conservation comptable (50 niveaux de 1 à 6 SMIC)', () => {
  const levels = Array.from({ length: 50 }, (_, i) => {
    const multiple = 1.0 + (5.0 * i) / 49;
    return multiple * PARAMS_2026.smicAnnuelActuel;
  });

  const reforms: Array<{ label: string; config: ReformConfig }> = [
    {
      label: 'SMIC +10 % RGDU alignée (tassement)',
      config: {
        ...NEUTRAL_REFORM,
        newSmicMensuel: PARAMS_2026.smicMensuelActuel * 1.1,
        rgduIndexationMode: 'aligned',
        spilloverMode: 'none',
      },
    },
    {
      label: 'SMIC +10 % RGDU proportionnelle (tassement)',
      config: {
        ...NEUTRAL_REFORM,
        newSmicMensuel: PARAMS_2026.smicMensuelActuel * 1.1,
        rgduIndexationMode: 'proportional',
        spilloverMode: 'none',
      },
    },
    {
      label: 'SMIC +10 % RGDU gelée (tassement)',
      config: {
        ...NEUTRAL_REFORM,
        newSmicMensuel: PARAMS_2026.smicMensuelActuel * 1.1,
        rgduIndexationMode: 'frozen',
        spilloverMode: 'none',
      },
    },
    {
      label: 'SMIC +10 % + diffusion linéaire jusqu’à 1,8 SMIC',
      config: {
        ...NEUTRAL_REFORM,
        newSmicMensuel: PARAMS_2026.smicMensuelActuel * 1.1,
        rgduIndexationMode: 'proportional',
        spilloverMode: 'linear_decay',
        spilloverCapSmic: 1.8,
        spilloverTransmissionRate: 1.0,
      },
    },
    {
      label: 'Recentrage RGDU à 1,6 SMIC',
      config: {
        ...NEUTRAL_REFORM,
        rgduOverride: { seuilMultiple: 1.6 },
      },
    },
    {
      label: 'Suppression complète de la RGDU + indexation générale +5 %',
      config: {
        ...NEUTRAL_REFORM,
        newSmicMensuel: PARAMS_2026.smicMensuelActuel * 1.05,
        spilloverMode: 'proportional',
        rgduOverride: { enabled: false },
      },
    },
  ];

  const companySizes: CompanySize[] = ['under50', 'over50'];
  const householdTypes: HouseholdType[] = [
    'single',
    'single_parent_1',
    'couple_dual',
    'couple_2_children',
  ];

  for (const { label, config } of reforms) {
    it(`Vérifie superbrut = netDisponible + soldeApuDirect et différentiel exact (${label})`, () => {
      for (const companySize of companySizes) {
        for (const householdType of householdTypes) {
          for (const includeApl of [false, true]) {
            const household = createHouseholdPreset(householdType, { includeApl });

            for (const brut of levels) {
              const res = simulateReformComparison(brut, companySize, household, config, PARAMS_2026);

              expect(
                Math.abs(
                  res.baseline.superbrut -
                    (res.baseline.netDisponible + res.baseline.soldeApuDirect),
                ),
              ).toBeLessThan(0.01);

              expect(
                Math.abs(
                  res.reform.superbrut - (res.reform.netDisponible + res.reform.soldeApuDirect),
                ),
              ).toBeLessThan(0.01);

              expect(
                Math.abs(
                  res.delta.superbrut - (res.delta.netDisponible + res.delta.soldeApuDirect),
                ),
              ).toBeLessThan(0.01);

              expect(
                Math.abs(
                  res.delta.superbrut -
                    (res.delta.effetHausseSalarialeDirecte + res.delta.effetVariationRgdu),
                ),
              ).toBeLessThan(0.01);
            }
          }
        }
      }
    });
  }
});

describe('Modules unitaires : spillover, IR 2026, prestations & effets induits', () => {
  it('Spillover : tassement, diffusion linéaire et indexation proportionnelle', () => {
    const smic = PARAMS_2026.smicAnnuelActuel;
    const newSmicMensuel = PARAMS_2026.smicMensuelActuel * 1.1;

    expect(
      computeReformedGross(smic, smic, {
        newSmicMensuel,
        spilloverMode: 'none',
        spilloverCapSmic: 2.0,
        spilloverTransmissionRate: 1.0,
      }),
    ).toBeCloseTo(smic * 1.1, 2);

    expect(
      computeReformedGross(smic * 1.5, smic, {
        newSmicMensuel,
        spilloverMode: 'linear_decay',
        spilloverCapSmic: 2.0,
        spilloverTransmissionRate: 1.0,
      }),
    ).toBeCloseTo(smic * 1.5 * 1.05, 2);

    expect(
      computeReformedGross(smic * 3.0, smic, {
        newSmicMensuel,
        spilloverMode: 'proportional',
        spilloverCapSmic: 2.0,
        spilloverTransmissionRate: 1.0,
      }),
    ).toBeCloseTo(smic * 3.3, 2);
  });

  it('Impôt sur le revenu 2026 : nul à 1 SMIC célibataire grâce à la décote, plafonnement QF vérifié', () => {
    const single = createHouseholdPreset('single');
    const s1 = evaluateIndividualState(PARAMS_2026.smicAnnuelActuel, 'under50', single, PARAMS_2026);
    const s15 = evaluateIndividualState(
      PARAMS_2026.smicAnnuelActuel * 1.5,
      'under50',
      single,
      PARAMS_2026,
    );

    expect(s1.incomeTax.impotNet).toBe(0);
    expect(s15.incomeTax.impotNet).toBeGreaterThan(0);

    const highSingle = computeIncomeTax([120000], single, PARAMS_2026);
    const highSingleParent = computeIncomeTax(
      [120000],
      createHouseholdPreset('single_parent_1'),
      PARAMS_2026,
    );
    expect(highSingle.impotBrut - highSingleParent.impotBrut).toBeCloseTo(
      PARAMS_2026.incomeTax.plafondPremierePartParentIsole,
      2,
    );
  });

  it('Prime d’activité 2026 : bonification individuelle, dégressivité et seuil de 15 €', () => {
    expect(computeBonificationIndividuelle(700, PARAMS_2026)).toBe(0);
    expect(computeBonificationIndividuelle(1500, PARAMS_2026)).toBe(175);

    const single = createHouseholdPreset('single');
    const b1 = computeBenefits([18000], single, PARAMS_2026);
    const bHigh = computeBenefits([30000], single, PARAMS_2026);

    expect(b1.primeActiviteMensuelle).toBeGreaterThan(150);
    expect(bHigh.primeActiviteMensuelle).toBe(0);
  });

  it('Effets induits TVA et IS : signes cohérents sur hausse SMIC vs aubaine RGDU', () => {
    const single = createHouseholdPreset('single');
    const reform: ReformConfig = {
      ...NEUTRAL_REFORM,
      newSmicMensuel: PARAMS_2026.smicMensuelActuel * 1.1,
      rgduIndexationMode: 'aligned',
      spilloverMode: 'none',
      includeVatFeedback: true,
      includeCitFeedback: true,
    };

    const at1 = simulateReformComparison(
      PARAMS_2026.smicAnnuelActuel,
      'under50',
      single,
      reform,
      PARAMS_2026,
    );
    expect(at1.delta.retourTva).toBeGreaterThan(0);
    expect(at1.delta.effetIs).toBeLessThan(0);

    const at2 = simulateReformComparison(
      PARAMS_2026.smicAnnuelActuel * 2.0,
      'over50',
      single,
      reform,
      PARAMS_2026,
    );
    expect(at2.delta.retourTva).toBe(0);
    expect(at2.delta.effetIs).toBeGreaterThan(0);
  });
});
