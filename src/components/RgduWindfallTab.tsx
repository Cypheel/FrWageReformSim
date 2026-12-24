import { useMemo } from 'react';
import { generateCurveDataset } from '../engine/curves';
import { createHouseholdPreset, PARAMS_2026 } from '../engine/params2026';
import { resolveRgduParams } from '../engine/payroll';
import { resolveReformRgduSmicRef, simulateReformComparison } from '../engine/simulator';
import type { CompanySize, ReformComparisonResult, ReformConfig } from '../engine/types';
import { formatCoeff, formatEur, formatSignedEur, formatSmic } from '../utils/format';
import { InteractiveBarChart, type WindfallBarItem } from './charts/InteractiveBarChart';
import { InteractiveLineChart, type LineSeries } from './charts/InteractiveLineChart';
import { GlossaryTerm } from './GlossaryTerm';

interface RgduWindfallTabProps {
  reform: ReformConfig;
  companySize: CompanySize;
  onChangeCompanySize: (size: CompanySize) => void;
}

export function RgduWindfallTab({
  reform,
  companySize,
  onChangeCompanySize,
}: RgduWindfallTabProps) {
  const single = useMemo(() => createHouseholdPreset('single'), []);

  // Grille fine 1.0 à 3.5 SMIC avec points de discontinuité explicites avant/après les seuils RGDU
  const coeffDataset = useMemo(
    () =>
      generateCurveDataset({
        minMultiple: 1.0,
        maxMultiple: 3.5,
        stepMultiple: 0.025,
        companySize,
        household: single,
        reform,
        params: PARAMS_2026,
      }),
    [companySize, single, reform],
  );

  // Barres discrètes de 1.0 à 3.5 SMIC par pas de 0.1 SMIC
  const barItems: WindfallBarItem[] = useMemo(() => {
    const items: WindfallBarItem[] = [];
    for (let step = 10; step <= 35; step++) {
      const mult = step / 10;
      const brut = mult * PARAMS_2026.smicAnnuelActuel;
      const res = simulateReformComparison(brut, companySize, single, reform, PARAMS_2026);
      const deltaBrutMensuel = res.delta.brut / 12;
      const deltaRgduMensuel = res.delta.rgdu / 12;
      const deltaCotisPatNettesMensuel = res.delta.cotisationsPatronalesNettes / 12;
      const deltaSuperbrutMensuel = res.delta.superbrut / 12;
      const isPureWindfall = Math.abs(deltaBrutMensuel) < 0.01 && deltaSuperbrutMensuel < -0.01;

      items.push({
        multipleSmic: mult,
        brutMensuel: brut / 12,
        deltaBrutMensuel,
        deltaRgduMensuel,
        deltaCotisPatNettesMensuel,
        deltaSuperbrutMensuel,
        isPureWindfall,
      });
    }
    return items;
  }, [companySize, single, reform]);

  // Synthèse KPI de la zone d'aubaine
  const summary = useMemo(() => {
    const baseAnchor = PARAMS_2026.smicAnnuelRefRgdu;
    const refAnchor = resolveReformRgduSmicRef(reform, PARAMS_2026);
    const baseExitBrut = PARAMS_2026.rgdu.seuilMultiple * baseAnchor;
    const refRgdu = resolveRgduParams(PARAMS_2026.rgdu, reform.rgduOverride);
    const refExitBrut = refRgdu.enabled ? refRgdu.seuilMultiple * refAnchor : 0;

    const pureWindfallPoints = coeffDataset.points.filter(
      (p) => Math.abs(p.delta.brut) < 0.01 && p.delta.superbrut < -0.01,
    );

    let peakSavingsMonthly = 0;
    let peakMultiple: number | null = null;
    for (const p of pureWindfallPoints) {
      const savings = -p.delta.superbrut / 12;
      if (savings > peakSavingsMonthly) {
        peakSavingsMonthly = savings;
        peakMultiple = p.multipleSmicInitial;
      }
    }

    const minZone =
      pureWindfallPoints.length > 0 ? pureWindfallPoints[0]!.multipleSmicInitial : null;
    const maxZone =
      pureWindfallPoints.length > 0
        ? pureWindfallPoints[pureWindfallPoints.length - 1]!.multipleSmicInitial
        : null;

    return {
      baseAnchor,
      refAnchor,
      baseExitMult: baseExitBrut / PARAMS_2026.smicAnnuelActuel,
      refExitMult: refExitBrut / PARAMS_2026.smicAnnuelActuel,
      refEnabled: refRgdu.enabled,
      peakSavingsMonthly,
      peakMultiple,
      minZone,
      maxZone,
    };
  }, [coeffDataset.points, reform]);

  const coeffSeries: LineSeries<ReformComparisonResult>[] = useMemo(
    () => [
      {
        id: 'rgduBase',
        label: 'Coefficient RGDU Baseline 2026',
        color: '#64748b',
        dashed: true,
        getValue: (p) => p.baseline.payroll.rgdu.coefficient * 100,
        formatValue: (v) => formatCoeff(v / 100),
      },
      {
        id: 'rgduReform',
        label: 'Coefficient RGDU Réforme',
        color: '#059669',
        getValue: (p) => p.reform.payroll.rgdu.coefficient * 100,
        formatValue: (v) => formatCoeff(v / 100),
      },
    ],
    [],
  );

  return (
    <div className="space-y-6">
      {/* En-tête taille d'entreprise + KPIs */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-base font-semibold text-slate-900">
            Focus « <GlossaryTerm id="effet_aubaine">Effet d’aubaine</GlossaryTerm>{' '}
            <GlossaryTerm id="rgdu">RGDU</GlossaryTerm> »
          </h2>
          <p className="text-xs text-slate-500">
            Visualisation du déplacement de la courbe RGDU, de la marche{' '}
            <GlossaryTerm id="t_min">T_min (2 %)</GlossaryTerm> et des économies patronales sans
            hausse de salaire.
          </p>
        </div>

        <div className="flex items-center rounded-lg bg-slate-200/70 p-0.5 text-xs">
          <button
            type="button"
            onClick={() => onChangeCompanySize('under50')}
            className={`rounded-md px-3 py-1.5 font-medium transition ${
              companySize === 'under50'
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            &lt; 50 salariés (max 39,81 %)
          </button>
          <button
            type="button"
            onClick={() => onChangeCompanySize('over50')}
            className={`rounded-md px-3 py-1.5 font-medium transition ${
              companySize === 'over50'
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            ≥ 50 salariés (max 40,21 %)
          </button>
        </div>
      </div>

      {/* Bandeau KPI synthétique */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
          <div className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
            <GlossaryTerm id="ancre_rgdu">Ancre</GlossaryTerm> &amp; seuil de sortie RGDU
          </div>
          <div className="mt-1.5 font-mono text-lg font-bold tabular-nums text-slate-900">
            {summary.refEnabled ? `${formatSmic(summary.refExitMult)}` : 'Supprimée'}
          </div>
          <div className="mt-1 text-xs text-slate-500">
            Baseline : {formatSmic(summary.baseExitMult)} (ancre{' '}
            {formatEur(summary.baseAnchor, 0)} → {formatEur(summary.refAnchor, 0)}/an)
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
          <div className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
            Pic d’aubaine pure employeur
          </div>
          <div
            className={`mt-1.5 font-mono text-lg font-bold tabular-nums ${
              summary.peakSavingsMonthly > 0.01 ? 'text-emerald-700' : 'text-slate-400'
            }`}
          >
            {summary.peakSavingsMonthly > 0.01
              ? `${formatSignedEur(-summary.peakSavingsMonthly, 2)}/m`
              : '0,00 €/m'}
          </div>
          <div className="mt-1 text-xs text-slate-500">
            {summary.peakMultiple !== null
              ? `Atteint à ${formatSmic(summary.peakMultiple)} (${formatSignedEur(-summary.peakSavingsMonthly * 12, 0)}/an par salarié)`
              : 'Aucune économie sans hausse salariale'}
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
          <div className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
            Plage d’aubaine pure (ΔBrut = 0)
          </div>
          <div className="mt-1.5 font-mono text-lg font-bold tabular-nums text-slate-900">
            {summary.minZone !== null && summary.maxZone !== null
              ? `${summary.minZone.toFixed(2).replace('.', ',')} → ${summary.maxZone.toFixed(2).replace('.', ',')} SMIC`
              : 'Aucune'}
          </div>
          <div className="mt-1 text-xs text-slate-500">
            {summary.minZone !== null
              ? 'Salaires non augmentés dont les cotisations patronales baissent'
              : 'RGDU gelée ou recentrée : pas d’effet d’aubaine'}
          </div>
        </div>
      </div>

      {/* Graphique 1 : Courbe du coefficient RGDU (Baseline vs Réforme) */}
      <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
        <div className="mb-4">
          <h3 className="text-sm font-semibold text-slate-900">
            Coefficient RGDU (% du salaire brut) — 1,0 à 3,5 SMIC
          </h3>
          <p className="mt-0.5 text-xs text-slate-500">
            Les points juste avant et après chaque seuil de sortie sont injectés explicitement pour
            afficher la chute verticale de 2 points (T_min) au seuil de sortie.
          </p>
        </div>

        <InteractiveLineChart
          data={coeffDataset.points}
          getX={(p) => p.multipleSmicInitial}
          xDomain={[1.0, 3.5]}
          xTicks={[1.0, 1.5, 2.0, 2.5, 3.0, 3.5]}
          formatXTick={(x) => `${x.toFixed(1)}x`}
          formatXTooltip={(p) =>
            `${formatSmic(p.multipleSmicInitial)} · ${formatEur(p.brutInitialAnnuel / 12, 0)} brut/m`
          }
          yDomain={[0, 44]}
          formatYTick={(y) => `${Math.round(y)} %`}
          series={coeffSeries}
          markers={coeffDataset.markers}
          height={325}
        />
      </section>

      {/* Graphique 2 : Barres de gain/perte net de cotisations patronales */}
      <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
        <div className="mb-4">
          <h3 className="text-sm font-semibold text-slate-900">
            Variation nette de cotisations patronales par salarié (€/mois)
          </h3>
          <p className="mt-0.5 text-xs text-slate-500">
            Une barre négative verte indique une baisse directe de cotisations patronales pour
            l’employeur alors même que le salaire brut du salarié ne bouge pas.
          </p>
        </div>

        <InteractiveBarChart items={barItems} height={300} />
      </section>
    </div>
  );
}
