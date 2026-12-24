import {
  computeNationalDistributionStats,
  NATIONAL_DISTRIBUTION_EQTP,
  type CompanyArchetype,
} from '../data/distributions';
import {
  aggregateCompany,
  aggregateNationalMacro,
  type MacroHouseholdMode,
} from '../engine/aggregate';
import { generateCurveDataset } from '../engine/curves';
import { createHouseholdPreset, PARAMS_2026 } from '../engine/params2026';
import { simulateReformComparison } from '../engine/simulator';
import type { CompanySize, HouseholdType, ReformConfig } from '../engine/types';
import type { SimulatorTabId } from './urlState';

export interface ActiveTabExportContext {
  tab: SimulatorTabId;
  reform: ReformConfig;
  companySize: CompanySize;
  householdType: HouseholdType;
  includeApl: boolean;
  macroHouseholdMode: MacroHouseholdMode;
  companies: CompanyArchetype[];
}

export interface ExportPayload {
  filenameBase: string;
  csv: string;
  json: string;
}

function csvCell(value: string | number | boolean): string {
  const str = typeof value === 'number' ? value.toFixed(4).replace(/\.?0+$/, '') : String(value);
  if (str.includes(';') || str.includes('"') || str.includes('\n')) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

function buildCsv(headers: string[], rows: Array<Array<string | number | boolean>>): string {
  const lines = [headers.map(csvCell).join(';'), ...rows.map((r) => r.map(csvCell).join(';'))];
  // BOM UTF-8 pour ouverture directe dans Excel (accents français préservés)
  return `\uFEFF${lines.join('\n')}\n`;
}

function round2(v: number): number {
  return Math.round(v * 100) / 100;
}

function round4(v: number): number {
  return Math.round(v * 10000) / 10000;
}

/**
 * Construit les contenus CSV et JSON prêts au téléchargement pour l'onglet actif.
 */
export function buildActiveTabExport(ctx: ActiveTabExportContext): ExportPayload {
  const dateTag = new Date().toISOString().slice(0, 10);
  const metadata = {
    generatedAt: new Date().toISOString(),
    tab: ctx.tab,
    legislation: 'France 2026',
    reform: ctx.reform,
  };

  switch (ctx.tab) {
    case 'individual': {
      const hh = createHouseholdPreset(ctx.householdType, { includeApl: ctx.includeApl });
      const ds = generateCurveDataset({
        minMultiple: 1.0,
        maxMultiple: 5.0,
        stepMultiple: 0.05,
        companySize: ctx.companySize,
        household: hh,
        reform: ctx.reform,
        params: PARAMS_2026,
      });

      const headers = [
        'multiple_smic',
        'brut_initial_mensuel_eur',
        'delta_brut_mensuel_eur',
        'delta_superbrut_mensuel_eur',
        'delta_effet_hausse_directe_mensuel_eur',
        'delta_effet_rgdu_mensuel_eur',
        'delta_net_disponible_mensuel_eur',
        'delta_solde_apu_direct_mensuel_eur',
        'delta_solde_apu_total_mensuel_eur',
        'tmer_baseline',
        'tmer_reforme',
        'cout_100_net_baseline_eur',
        'cout_100_net_reforme_eur',
      ];

      const rows = ds.points.map((p) => [
        round4(p.multipleSmicInitial),
        round2(p.brutInitialAnnuel / 12),
        round2(p.delta.brut / 12),
        round2(p.delta.superbrut / 12),
        round2(p.delta.effetHausseSalarialeDirecte / 12),
        round2(p.delta.effetVariationRgdu / 12),
        round2(p.delta.netDisponible / 12),
        round2(p.delta.soldeApuDirect / 12),
        round2(p.delta.soldeApuTotal / 12),
        round4(p.marginalBaseline.tmerSuperbrut),
        round4(p.marginalReform.tmerSuperbrut),
        Number.isFinite(p.marginalBaseline.coutMarginalPour100Net)
          ? round2(p.marginalBaseline.coutMarginalPour100Net)
          : 'Inf',
        Number.isFinite(p.marginalReform.coutMarginalPour100Net)
          ? round2(p.marginalReform.coutMarginalPour100Net)
          : 'Inf',
      ]);

      return {
        filenameBase: `simulateur-smic-rgdu-courbes-${dateTag}`,
        csv: buildCsv(headers, rows),
        json: JSON.stringify(
          {
            ...metadata,
            context: {
              companySize: ctx.companySize,
              householdType: ctx.householdType,
              includeApl: ctx.includeApl,
            },
            discontinuityMarkers: ds.markers,
            points: ds.points.map((p) => ({
              multipleSmic: round4(p.multipleSmicInitial),
              brutInitialMensuel: round2(p.brutInitialAnnuel / 12),
              deltaMensuel: {
                brut: round2(p.delta.brut / 12),
                superbrut: round2(p.delta.superbrut / 12),
                effetHausseDirecte: round2(p.delta.effetHausseSalarialeDirecte / 12),
                effetRgdu: round2(p.delta.effetVariationRgdu / 12),
                netDisponible: round2(p.delta.netDisponible / 12),
                soldeApuDirect: round2(p.delta.soldeApuDirect / 12),
                soldeApuTotal: round2(p.delta.soldeApuTotal / 12),
              },
              tmerBaseline: round4(p.marginalBaseline.tmerSuperbrut),
              tmerReform: round4(p.marginalReform.tmerSuperbrut),
            })),
          },
          null,
          2,
        ),
      };
    }

    case 'rgdu': {
      const single = createHouseholdPreset('single');
      const items = [];
      for (let step = 10; step <= 35; step++) {
        const mult = step / 10;
        const brut = mult * PARAMS_2026.smicAnnuelActuel;
        const cmp = simulateReformComparison(brut, ctx.companySize, single, ctx.reform, PARAMS_2026);
        const deltaBrutM = cmp.delta.brut / 12;
        const deltaSuperM = cmp.delta.superbrut / 12;
        items.push({
          multipleSmic: mult,
          brutMensuel: round2(brut / 12),
          coeffBase: cmp.baseline.payroll.rgdu.coefficient,
          coeffReform: cmp.reform.payroll.rgdu.coefficient,
          deltaBrutMensuel: round2(deltaBrutM),
          deltaRgduMensuel: round2(cmp.delta.rgdu / 12),
          deltaCotisPatNettesMensuel: round2(cmp.delta.cotisationsPatronalesNettes / 12),
          deltaSuperbrutMensuel: round2(deltaSuperM),
          aubainePure: Math.abs(deltaBrutM) < 0.01 && deltaSuperM < -0.01,
        });
      }

      const headers = [
        'multiple_smic',
        'brut_mensuel_eur',
        'coeff_rgdu_baseline',
        'coeff_rgdu_reforme',
        'delta_brut_mensuel_eur',
        'delta_rgdu_mensuel_eur',
        'delta_cotis_patronales_nettes_mensuel_eur',
        'delta_superbrut_mensuel_eur',
        'zone_aubaine_pure',
      ];
      const rows = items.map((it) => [
        it.multipleSmic,
        it.brutMensuel,
        it.coeffBase,
        it.coeffReform,
        it.deltaBrutMensuel,
        it.deltaRgduMensuel,
        it.deltaCotisPatNettesMensuel,
        it.deltaSuperbrutMensuel,
        it.aubainePure ? 'oui' : 'non',
      ]);

      return {
        filenameBase: `simulateur-smic-rgdu-focus-rgdu-${dateTag}`,
        csv: buildCsv(headers, rows),
        json: JSON.stringify(
          {
            ...metadata,
            context: { companySize: ctx.companySize },
            levels: items,
          },
          null,
          2,
        ),
      };
    }

    case 'companies': {
      const aggregated = ctx.companies.map((c) => aggregateCompany(c, ctx.reform, PARAMS_2026));
      const headers = [
        'entreprise',
        'taille',
        'categorie_poste',
        'multiple_smic',
        'effectif',
        'coeff_rgdu_baseline',
        'coeff_rgdu_reforme',
        'delta_effet_hausse_directe_eur',
        'delta_effet_rgdu_eur',
        'delta_surcotisation_eur',
        'delta_superbrut_annuel_eur',
      ];
      const rows: Array<Array<string | number>> = [];
      for (const comp of aggregated) {
        for (const r of comp.rows) {
          rows.push([
            comp.name,
            comp.companySize === 'under50' ? '< 50 sal.' : '>= 50 sal.',
            r.row.roleLabel,
            r.row.smicMultiple,
            r.row.headcount,
            r.coeffRgduBaseline,
            r.coeffRgduReform,
            round2(r.deltaEffetHausseBrut),
            round2(r.deltaEffetRgdu),
            round2(r.deltaSurcotisation),
            round2(r.deltaSuperbrutTotal),
          ]);
        }
        rows.push([
          comp.name,
          comp.companySize === 'under50' ? '< 50 sal.' : '>= 50 sal.',
          'TOTAL',
          '',
          comp.totalHeadcount,
          '',
          '',
          round2(comp.deltaEffetHausseBrut),
          round2(comp.deltaEffetRgdu),
          round2(comp.deltaSurcotisation),
          round2(comp.deltaSuperbrut),
        ]);
      }

      return {
        filenameBase: `simulateur-smic-rgdu-entreprises-${dateTag}`,
        csv: buildCsv(headers, rows),
        json: JSON.stringify({ ...metadata, companies: aggregated }, null, 2),
      };
    }

    case 'macro': {
      const macro = aggregateNationalMacro(ctx.reform, PARAMS_2026, {
        householdMode: ctx.macroHouseholdMode,
        includeApl: ctx.includeApl,
      });

      const headers = [
        'tranche_id',
        'tranche_label',
        'midpoint_smic',
        'eqtp',
        'part_under50',
        'delta_hausse_directe_md',
        'delta_effet_rgdu_md',
        'delta_surcotisation_md',
        'delta_superbrut_md',
        'delta_net_disponible_md',
        'delta_solde_apu_direct_md',
        'delta_solde_apu_total_md',
      ];
      const rows: Array<Array<string | number>> = macro.brackets.map((b) => [
        b.bracket.id,
        b.bracket.label,
        b.bracket.midpointSmic,
        b.bracket.eqtp,
        b.bracket.shareUnder50,
        round4(b.deltaEffetHausseBrutMd),
        round4(b.deltaEffetRgduMd),
        round4(b.deltaSurcotisationMd),
        round4(b.deltaSuperbrutMd),
        round4(b.deltaNetDisponibleMd),
        round4(b.deltaSoldeApuDirectMd),
        round4(b.deltaSoldeApuTotalMd),
      ]);
      rows.push([
        'TOTAL',
        'Total secteur privé (17 M EQTP)',
        '',
        macro.totalEqtp,
        '',
        round4(macro.deltaEffetHausseBrutMd),
        round4(macro.deltaEffetRgduMd),
        round4(macro.deltaSurcotisationMd),
        round4(macro.deltaSuperbrutMd),
        round4(macro.deltaNetDisponibleMd),
        round4(macro.deltaSoldeApuDirectMd),
        round4(macro.deltaSoldeApuTotalMd),
      ]);

      return {
        filenameBase: `simulateur-smic-rgdu-macro-${dateTag}`,
        csv: buildCsv(headers, rows),
        json: JSON.stringify({ ...metadata, macro }, null, 2),
      };
    }

    case 'methodology': {
      const stats = computeNationalDistributionStats(NATIONAL_DISTRIBUTION_EQTP);
      const p = PARAMS_2026;
      const headers = ['categorie', 'parametre', 'valeur', 'unite_ou_precision'];
      const rows: Array<Array<string | number>> = [
        ['SMIC', 'smicHoraireJan2026', p.smicHoraireJan2026, 'EUR/h (ancre RGDU)'],
        ['SMIC', 'smicMensuelJan2026', p.smicMensuelJan2026, 'EUR/mois (ancre RGDU)'],
        ['SMIC', 'smicAnnuelRefRgdu', p.smicAnnuelRefRgdu, 'EUR/an (ancre RGDU)'],
        ['SMIC', 'smicHoraireActuel', p.smicHoraireActuel, 'EUR/h (dec 2026)'],
        ['SMIC', 'smicMensuelActuel', p.smicMensuelActuel, 'EUR/mois (dec 2026)'],
        ['SMIC', 'smicAnnuelActuel', p.smicAnnuelActuel, 'EUR/an (dec 2026)'],
        ['PASS', 'pass', p.pass, 'EUR/an'],
        ['PASS', 'pmss', p.pmss, 'EUR/mois'],
        ['RGDU', 'seuilMultiple', p.rgdu.seuilMultiple, 'x SMIC janv 2026'],
        ['RGDU', 'exponentP', p.rgdu.exponentP, 'exposant'],
        ['RGDU', 'tMin', p.rgdu.tMin, 'taux plancher'],
        ['RGDU', 'tDeltaUnder50', p.rgdu.tDeltaUnder50, 'taux < 50 sal'],
        ['RGDU', 'tDeltaOver50', p.rgdu.tDeltaOver50, 'taux >= 50 sal'],
        ['Population', 'totalEqtp', stats.totalEqtp, 'EQTP prive'],
        ['Population', 'shareUnder50', round4(stats.shareUnder50), 'part < 50 sal'],
        ['Population', 'd1Smic', round4(stats.d1Smic), 'x SMIC actif'],
        ['Population', 'medianSmic', round4(stats.medianSmic), 'x SMIC actif'],
        ['Population', 'meanSmic', round4(stats.meanSmic), 'x SMIC actif'],
        ['Population', 'd9Smic', round4(stats.d9Smic), 'x SMIC actif'],
        ['Population', 'shareUnder3Smic', round4(stats.shareUnder3Smic), 'part < 3 SMIC'],
      ];

      return {
        filenameBase: `simulateur-smic-rgdu-methodologie-${dateTag}`,
        csv: buildCsv(headers, rows),
        json: JSON.stringify(
          {
            ...metadata,
            params2026: PARAMS_2026,
            distributionStats: stats,
          },
          null,
          2,
        ),
      };
    }
  }
}

/**
 * Déclenche un téléchargement navigateur d'un fichier texte (CSV ou JSON).
 */
export function triggerFileDownload(filename: string, content: string, mimeType: string): void {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}
