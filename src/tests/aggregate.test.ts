import { describe, expect, it } from 'vitest';
import {
  COMPANY_ARCHETYPES,
  computeNationalDistributionStats,
  MACRO_HOUSEHOLD_WEIGHTS,
  NATIONAL_DISTRIBUTION_EQTP,
  TOTAL_NATIONAL_EQTP,
} from '../data/distributions';
import { REFORM_PRESETS } from '../data/presets';
import {
  aggregateCompany,
  aggregateNationalMacro,
  interpolateMarginalPropensityToConsume,
  type MacroHouseholdMode,
} from '../engine/aggregate';
import { createHouseholdPreset, NEUTRAL_REFORM, PARAMS_2026 } from '../engine/params2026';
import { simulateReformComparison } from '../engine/simulator';
import type { ReformConfig } from '../engine/types';

describe('Intégrité des distributions calibrées (distributions.ts)', () => {
  it('Somme de NATIONAL_DISTRIBUTION_EQTP === 17 000 000 EQTP', () => {
    const total = NATIONAL_DISTRIBUTION_EQTP.reduce((s, b) => s + b.eqtp, 0);
    expect(total).toBe(TOTAL_NATIONAL_EQTP);
    expect(total).toBe(17_000_000);
  });

  it('Somme de MACRO_HOUSEHOLD_WEIGHTS === 1.0', () => {
    const sumWeights = MACRO_HOUSEHOLD_WEIGHTS.reduce((s, w) => s + w.weight, 0);
    expect(Math.abs(sumWeights - 1.0)).toBeLessThan(1e-12);
  });

  it('Pour chaque archétype de COMPANY_ARCHETYPES, somme des headcount === totalHeadcount', () => {
    for (const arch of COMPANY_ARCHETYPES) {
      const sum = arch.rows.reduce((s, r) => s + r.headcount, 0);
      expect(sum).toBe(arch.totalHeadcount);
    }
  });

  it('Interpolation MPC correspond exactement aux points clés calibrés', () => {
    expect(interpolateMarginalPropensityToConsume(1.0)).toBeCloseTo(0.95, 6);
    expect(interpolateMarginalPropensityToConsume(1.5)).toBeCloseTo(0.88, 6);
    expect(interpolateMarginalPropensityToConsume(2.0)).toBeCloseTo(0.78, 6);
    expect(interpolateMarginalPropensityToConsume(3.0)).toBeCloseTo(0.65, 6);
    expect(interpolateMarginalPropensityToConsume(5.0)).toBeCloseTo(0.5, 6);
    expect(interpolateMarginalPropensityToConsume(7.5)).toBeCloseTo(0.5, 6);
  });

  it('Calcule dynamiquement les indicateurs INSEE de la distribution (D1, médiane, moyenne, D9, <3 SMIC)', () => {
    const stats = computeNationalDistributionStats(NATIONAL_DISTRIBUTION_EQTP);
    expect(stats.totalEqtp).toBe(17_000_000);
    expect(stats.bracketCount).toBe(26);
    expect(stats.shareUnder50).toBeCloseTo(0.444, 2);
    expect(stats.shareUnder50 + stats.shareOver50).toBeCloseTo(1.0, 12);
    expect(stats.d1Smic).toBeCloseTo(1.022, 3);
    expect(stats.medianSmic).toBeCloseTo(1.527, 3);
    expect(stats.meanSmic).toBeCloseTo(1.864, 3);
    expect(stats.d9Smic).toBeCloseTo(3.083, 3);
    expect(stats.eqtpUnder3Smic).toBe(15_150_000);
    expect(stats.shareUnder3Smic).toBeCloseTo(15_150_000 / 17_000_000, 6);
  });
});

describe('Agrégation Entreprises — Décomposition exacte & thèse PME vs Grand Groupe', () => {
  const smicPlus10 = PARAMS_2026.smicMensuelActuel * 1.1;

  const reformAligned: ReformConfig = {
    ...NEUTRAL_REFORM,
    newSmicMensuel: smicPlus10,
    rgduIndexationMode: 'aligned',
    spilloverMode: 'none',
  };

  const reformProportional: ReformConfig = {
    ...NEUTRAL_REFORM,
    newSmicMensuel: smicPlus10,
    rgduIndexationMode: 'proportional',
    spilloverMode: 'none',
  };

  const reformFrozen: ReformConfig = {
    ...NEUTRAL_REFORM,
    newSmicMensuel: smicPlus10,
    rgduIndexationMode: 'frozen',
    spilloverMode: 'none',
  };

  const reformSpillover: ReformConfig = {
    ...NEUTRAL_REFORM,
    newSmicMensuel: smicPlus10,
    rgduIndexationMode: 'proportional',
    spilloverMode: 'linear_decay',
    spilloverCapSmic: 1.8,
    spilloverTransmissionRate: 1.0,
  };

  it('Décomposition zéro résidu (|deltaSuperbrut - (deltaEffetHausseBrut + deltaEffetRgdu)| < 1e-6) sur toutes lignes et réformes', () => {
    for (const reform of [reformAligned, reformProportional, reformFrozen, reformSpillover]) {
      for (const arch of COMPANY_ARCHETYPES) {
        const res = aggregateCompany(arch, reform, PARAMS_2026);
        expect(
          Math.abs(res.deltaSuperbrut - (res.deltaEffetHausseBrut + res.deltaEffetRgdu)),
        ).toBeLessThan(1e-6);

        for (const r of res.rows) {
          expect(
            Math.abs(r.deltaSuperbrutTotal - (r.deltaEffetHausseBrut + r.deltaEffetRgdu)),
          ).toBeLessThan(1e-6);
        }
      }
    }
  });

  it('SMIC +10 % / RGDU indexée (aligned et proportional) / spillover=none : ge_services obtient deltaSuperbrut < 0 (gain net), et contraste PME vs Grand Groupe vérifié', () => {
    const pme = COMPANY_ARCHETYPES.find((c) => c.id === 'pme_commerce')!;
    const eti = COMPANY_ARCHETYPES.find((c) => c.id === 'eti_industrie')!;
    const ge = COMPANY_ARCHETYPES.find((c) => c.id === 'ge_services')!;

    for (const reform of [reformAligned, reformProportional]) {
      const geRes = aggregateCompany(ge, reform, PARAMS_2026);
      expect(geRes.deltaSuperbrut).toBeLessThan(0);
      expect(geRes.deltaEffetRgdu).toBeLessThan(0);
    }

    // Avec diffusion salariale jusqu'à 1,8 SMIC + RGDU proportionnelle : PME et ETI paient plus, le Grand Groupe gagne encore
    const pmeSpill = aggregateCompany(pme, reformSpillover, PARAMS_2026);
    const etiSpill = aggregateCompany(eti, reformSpillover, PARAMS_2026);
    const geSpill = aggregateCompany(ge, reformSpillover, PARAMS_2026);
    expect(pmeSpill.deltaSuperbrut).toBeGreaterThan(0);
    expect(etiSpill.deltaSuperbrut).toBeGreaterThan(0);
    expect(geSpill.deltaSuperbrut).toBeLessThan(0);

    // Avec RGDU gelée : tous paient plus et l'impact relatif est bien plus lourd pour la PME que pour le Grand Groupe
    const pmeFrozen = aggregateCompany(pme, reformFrozen, PARAMS_2026);
    const geFrozen = aggregateCompany(ge, reformFrozen, PARAMS_2026);
    expect(pmeFrozen.deltaSuperbrut).toBeGreaterThan(0);
    expect(geFrozen.deltaSuperbrut).toBeGreaterThan(0);
    expect(pmeFrozen.deltaSuperbrutPct).toBeGreaterThan(geFrozen.deltaSuperbrutPct * 5);
  });
});

describe('Agrégation Macro Nationale (17 M EQTP) — Invariants comptables & Waterfall APU', () => {
  const smicPlus10 = PARAMS_2026.smicMensuelActuel * 1.1;

  const macroReforms: Array<{ label: string; config: ReformConfig }> = [
    {
      label: 'SMIC +10 % RGDU alignée (tassement + TVA/IS)',
      config: {
        ...NEUTRAL_REFORM,
        newSmicMensuel: smicPlus10,
        rgduIndexationMode: 'aligned',
        spilloverMode: 'none',
        includeVatFeedback: true,
        includeCitFeedback: true,
      },
    },
    {
      label: 'SMIC +10 % RGDU proportionnelle (tassement)',
      config: {
        ...NEUTRAL_REFORM,
        newSmicMensuel: smicPlus10,
        rgduIndexationMode: 'proportional',
        spilloverMode: 'none',
      },
    },
    {
      label: 'SMIC +10 % RGDU gelée (règle 2026)',
      config: {
        ...NEUTRAL_REFORM,
        newSmicMensuel: smicPlus10,
        rgduIndexationMode: 'frozen',
        spilloverMode: 'none',
      },
    },
    {
      label: 'SMIC +10 % + diffusion 1,8 SMIC + RGDU proportionnelle',
      config: {
        ...NEUTRAL_REFORM,
        newSmicMensuel: smicPlus10,
        rgduIndexationMode: 'proportional',
        spilloverMode: 'linear_decay',
        spilloverCapSmic: 1.8,
        spilloverTransmissionRate: 1.0,
        includeVatFeedback: true,
        includeCitFeedback: true,
      },
    },
    {
      label: 'Recentrage RGDU à 1,6 SMIC',
      config: {
        ...NEUTRAL_REFORM,
        rgduOverride: { seuilMultiple: 1.6 },
      },
    },
  ];

  const householdModes: MacroHouseholdMode[] = [
    'weighted',
    'single',
    'couple_biactive',
    'single_parent_1child',
    'couple_2children',
  ];

  for (const { label, config } of macroReforms) {
    it(`Invariant macro exact (< 1e-6 Md€), décomposition coût employeur et cascade APU (${label})`, () => {
      for (const householdMode of householdModes) {
        for (const includeApl of [false, true]) {
          const macro = aggregateNationalMacro(config, PARAMS_2026, {
            householdMode,
            includeApl,
          });

          // 1. Invariant comptable macro direct exact (règle de symétrie des couples)
          expect(
            Math.abs(
              macro.deltaSuperbrutMd - (macro.deltaNetDisponibleMd + macro.deltaSoldeApuDirectMd),
            ),
          ).toBeLessThan(1e-6);

          // 2. Décomposition exacte du coût employeur global et par tranche
          expect(
            Math.abs(
              macro.deltaSuperbrutMd - (macro.deltaEffetHausseBrutMd + macro.deltaEffetRgduMd),
            ),
          ).toBeLessThan(1e-6);

          expect(
            Math.abs(
              macro.deltaSuperbrutMd -
                (macro.deltaSuperbrutUnder50Md + macro.deltaSuperbrutOver50Md),
            ),
          ).toBeLessThan(1e-6);

          for (const br of macro.brackets) {
            expect(
              Math.abs(br.deltaSuperbrutMd - (br.deltaEffetHausseBrutMd + br.deltaEffetRgduMd)),
            ).toBeLessThan(1e-6);
            expect(
              Math.abs(br.deltaSuperbrutMd - (br.deltaNetDisponibleMd + br.deltaSoldeApuDirectMd)),
            ).toBeLessThan(1e-6);
          }

          // 3. Somme exacte des flux du waterfall direct et total
          const directWaterfallSum = macro.waterfall
            .filter((item) => item.kind === 'direct')
            .reduce((s, item) => s + item.impactApuMd, 0);
          const totalWaterfallSum = macro.waterfall.reduce((s, item) => s + item.impactApuMd, 0);

          expect(Math.abs(directWaterfallSum - macro.deltaSoldeApuDirectMd)).toBeLessThan(1e-6);
          expect(Math.abs(totalWaterfallSum - macro.deltaSoldeApuTotalMd)).toBeLessThan(1e-6);
        }
      }
    });
  }
});

describe('Surcotisation marginale hauts salaires & 5e Preset « Neutre État & PME »', () => {
  it('Continuité stricte sans effet de falaise autour du seuil 2,5 SMIC ± 1 € et net salarié inchangé', () => {
    const smic = PARAMS_2026.smicAnnuelActuel;
    const seuilEur = 2.5 * smic;
    const cfg: ReformConfig = {
      ...NEUTRAL_REFORM,
      highWageSurchargeEnabled: true,
      highWageSurchargeThresholdSmic: 2.5,
      highWageSurchargeRate: 0.1,
    };

    const single = createHouseholdPreset('single');
    const below = simulateReformComparison(seuilEur - 1, 'over50', single, cfg, PARAMS_2026);
    const exact = simulateReformComparison(seuilEur, 'over50', single, cfg, PARAMS_2026);
    const above = simulateReformComparison(seuilEur + 1, 'over50', single, cfg, PARAMS_2026);

    // Continuité : 0 € en dessous et au seuil, exactement 0,10 € pour +1 € au-dessus
    expect(below.reform.payroll.surcotisationHautsSalaires).toBe(0);
    expect(exact.reform.payroll.surcotisationHautsSalaires).toBe(0);
    expect(above.reform.payroll.surcotisationHautsSalaires).toBeCloseTo(0.1, 6);

    // Le net salarié n'est pas modifié par la surcotisation patronale
    expect(above.delta.netDisponible).toBe(0);

    // Invariant comptable exact (< 1e-9)
    expect(
      Math.abs(above.reform.superbrut - (above.reform.netDisponible + above.reform.soldeApuDirect)),
    ).toBeLessThan(1e-9);
    expect(
      Math.abs(above.delta.superbrut - (above.delta.netDisponible + above.delta.soldeApuDirect)),
    ).toBeLessThan(1e-9);
  });

  it('Décomposition exacte à 3 termes (Hausse directe + RGDU + Surcotisation = Δ Superbrut) et neutralité du 5e preset', () => {
    const preset5 = REFORM_PRESETS.find((p) => p.id === 'smic_plus_10_neutral_state_pme')!;
    expect(preset5 !== undefined).toBe(true);

    const pme = COMPANY_ARCHETYPES.find((c) => c.id === 'pme_commerce')!;
    const eti = COMPANY_ARCHETYPES.find((c) => c.id === 'eti_industrie')!;
    const ge = COMPANY_ARCHETYPES.find((c) => c.id === 'ge_services')!;

    const pmeRes = aggregateCompany(pme, preset5.config, PARAMS_2026);
    const etiRes = aggregateCompany(eti, preset5.config, PARAMS_2026);
    const geRes = aggregateCompany(ge, preset5.config, PARAMS_2026);

    // Décomposition exacte à 3 termes sur les 3 entreprises et chaque ligne
    for (const comp of [pmeRes, etiRes, geRes]) {
      expect(
        Math.abs(
          comp.deltaSuperbrut -
            (comp.deltaEffetHausseBrut + comp.deltaEffetRgdu + comp.deltaSurcotisation),
        ),
      ).toBeLessThan(1e-6);

      for (const row of comp.rows) {
        expect(
          Math.abs(
            row.deltaSuperbrutTotal -
              (row.deltaEffetHausseBrut + row.deltaEffetRgdu + row.deltaSurcotisation),
          ),
        ).toBeLessThan(1e-6);
      }
    }

    // Neutralité PME Commerce (< 0,5 %) et contribution positive du Grand Groupe Tech
    expect(Math.abs(pmeRes.deltaSuperbrutPct)).toBeLessThan(0.005);
    expect(pmeRes.deltaSurcotisation).toBe(0);
    expect(geRes.deltaSuperbrut).toBeGreaterThan(0);
    expect(geRes.deltaSurcotisation).toBeGreaterThan(0);

    // Bilan macro : neutralité APU direct (< 0,5 Md€), 3 termes exacts, waterfall exact
    const macro = aggregateNationalMacro(preset5.config, PARAMS_2026, {
      householdMode: 'weighted',
      includeApl: false,
    });

    expect(Math.abs(macro.deltaSoldeApuDirectMd)).toBeLessThan(0.5);
    expect(macro.deltaSurcotisationMd).toBeGreaterThan(0);
    expect(
      Math.abs(
        macro.deltaSuperbrutMd -
          (macro.deltaEffetHausseBrutMd + macro.deltaEffetRgduMd + macro.deltaSurcotisationMd),
      ),
    ).toBeLessThan(1e-6);
    expect(
      Math.abs(macro.deltaSuperbrutMd - (macro.deltaNetDisponibleMd + macro.deltaSoldeApuDirectMd)),
    ).toBeLessThan(1e-6);

    const hasSurcotBar = macro.waterfall.some((w) => w.id === 'surcotisation_hauts_salaires');
    expect(hasSurcotBar).toBe(true);
    const directSum = macro.waterfall
      .filter((w) => w.kind === 'direct')
      .reduce((s, w) => s + w.impactApuMd, 0);
    expect(Math.abs(directSum - macro.deltaSoldeApuDirectMd)).toBeLessThan(1e-6);
  });
});
