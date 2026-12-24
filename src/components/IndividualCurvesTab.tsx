import { useMemo, useState } from 'react';
import { generateCurveDataset } from '../engine/curves';
import { createHouseholdPreset, PARAMS_2026 } from '../engine/params2026';
import { simulateReformComparison } from '../engine/simulator';
import type { CompanySize, HouseholdType, ReformComparisonResult, ReformConfig } from '../engine/types';
import { formatEur, formatPct, formatSignedEur, formatSmic } from '../utils/format';
import { InteractiveLineChart, type LineSeries } from './charts/InteractiveLineChart';
import { GlossaryTerm } from './GlossaryTerm';
import { PayslipComparator } from './PayslipComparator';

interface IndividualCurvesTabProps {
  reform: ReformConfig;
  companySize: CompanySize;
  onChangeCompanySize: (size: CompanySize) => void;
  householdType: HouseholdType;
  onChangeHouseholdType: (type: HouseholdType) => void;
  includeApl: boolean;
  onChangeIncludeApl: (include: boolean) => void;
  selectedMultiple: number;
  onChangeSelectedMultiple: (multiple: number) => void;
}

const HOUSEHOLD_OPTIONS: Array<{ value: HouseholdType; label: string }> = [
  { value: 'single', label: 'Célibataire' },
  { value: 'couple_dual', label: 'Couple bi-actif' },
  { value: 'single_parent_1', label: 'Parent isolé (1 enf.)' },
  { value: 'couple_2_children', label: 'Couple (2 enf.)' },
];

export function IndividualCurvesTab({
  reform,
  companySize,
  onChangeCompanySize,
  householdType,
  onChangeHouseholdType,
  includeApl,
  onChangeIncludeApl,
  selectedMultiple,
  onChangeSelectedMultiple,
}: IndividualCurvesTabProps) {
  const [unit, setUnit] = useState<'monthly' | 'annual'>('monthly');
  const [marginalMetric, setMarginalMetric] = useState<'tmer' | 'cost100'>('tmer');

  const household = useMemo(
    () => createHouseholdPreset(householdType, { includeApl }),
    [householdType, includeApl],
  );

  const dataset = useMemo(
    () =>
      generateCurveDataset({
        minMultiple: 1.0,
        maxMultiple: 5.0,
        stepMultiple: 0.05,
        companySize,
        household,
        reform,
        params: PARAMS_2026,
      }),
    [companySize, household, reform],
  );

  const inspectedComparison = useMemo(
    () =>
      simulateReformComparison(
        selectedMultiple * PARAMS_2026.smicAnnuelActuel,
        companySize,
        household,
        reform,
        PARAMS_2026,
      ),
    [selectedMultiple, companySize, household, reform],
  );

  const div = unit === 'monthly' ? 12 : 1;
  const unitSuffix = unit === 'monthly' ? '/mois' : '/an';
  const showTotalApu = reform.includeVatFeedback || reform.includeCitFeedback;

  const deltaSeries: LineSeries<ReformComparisonResult>[] = useMemo(
    () => [
      {
        id: 'netDispo',
        label: 'Δ Net disponible ménage',
        color: '#059669',
        getValue: (p) => p.delta.netDisponible / div,
        formatValue: (v) => formatSignedEur(v, 2),
      },
      {
        id: 'superbrut',
        label: 'Δ Coût employeur (Superbrut)',
        color: '#d97706',
        getValue: (p) => p.delta.superbrut / div,
        formatValue: (v) => formatSignedEur(v, 2),
      },
      {
        id: 'apu',
        label: showTotalApu ? 'Δ Solde APU (effets induits inclus)' : 'Δ Solde APU direct',
        color: '#1d4ed8',
        getValue: (p) => (showTotalApu ? p.delta.soldeApuTotal : p.delta.soldeApuDirect) / div,
        formatValue: (v) => formatSignedEur(v, 2),
      },
    ],
    [div, showTotalApu],
  );

  const marginalSeries: LineSeries<ReformComparisonResult>[] = useMemo(() => {
    if (marginalMetric === 'tmer') {
      return [
        {
          id: 'tmerBase',
          label: 'TMER Baseline (% superbrut)',
          color: '#64748b',
          dashed: true,
          getValue: (p) => p.marginalBaseline.tmerSuperbrut * 100,
          formatValue: (v) => formatPct(v / 100, 1),
        },
        {
          id: 'tmerReform',
          label: 'TMER Réforme (% superbrut)',
          color: '#1d4ed8',
          getValue: (p) => p.marginalReform.tmerSuperbrut * 100,
          formatValue: (v) => formatPct(v / 100, 1),
        },
      ];
    }
    return [
      {
        id: 'costBase',
        label: 'Coût employeur pour +100 € net (Baseline)',
        color: '#64748b',
        dashed: true,
        getValue: (p) => Math.min(800, p.marginalBaseline.coutMarginalPour100Net),
        formatValue: (v) => formatEur(v, 0),
      },
      {
        id: 'costReform',
        label: 'Coût employeur pour +100 € net (Réforme)',
        color: '#d97706',
        getValue: (p) => Math.min(800, p.marginalReform.coutMarginalPour100Net),
        formatValue: (v) => formatEur(v, 0),
      },
    ];
  }, [marginalMetric]);

  return (
    <div className="space-y-6">
      {/* Barre de contexte foyer & entreprise */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white px-4 py-3 shadow-xs">
        <div className="flex flex-wrap items-center gap-3">
          <div className="flex items-center gap-2">
            <label htmlFor="household-select" className="text-xs font-medium text-slate-600">
              Foyer type
            </label>
            <select
              id="household-select"
              value={householdType}
              onChange={(e) => onChangeHouseholdType(e.target.value as HouseholdType)}
              className="rounded-md border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-800 focus:border-blue-600 focus:outline-none"
            >
              {HOUSEHOLD_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
          </div>

          <div className="flex items-center rounded-lg bg-slate-100 p-0.5 text-xs">
            <button
              type="button"
              onClick={() => onChangeCompanySize('under50')}
              className={`rounded-md px-2.5 py-1 font-medium transition ${
                companySize === 'under50'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              &lt; 50 sal.
            </button>
            <button
              type="button"
              onClick={() => onChangeCompanySize('over50')}
              className={`rounded-md px-2.5 py-1 font-medium transition ${
                companySize === 'over50'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              ≥ 50 sal.
            </button>
          </div>

          <label className="flex cursor-pointer items-center gap-2 text-xs font-medium text-slate-700">
            <input
              type="checkbox"
              checked={includeApl}
              onChange={(e) => onChangeIncludeApl(e.target.checked)}
              className="h-3.5 w-3.5 rounded accent-blue-700"
            />
            <span>Inclure APL (locataire)</span>
          </label>
        </div>

        <div className="flex items-center rounded-lg bg-slate-100 p-0.5 text-xs">
          <button
            type="button"
            onClick={() => setUnit('monthly')}
            className={`rounded-md px-2.5 py-1 font-medium transition ${
              unit === 'monthly'
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            €/mois
          </button>
          <button
            type="button"
            onClick={() => setUnit('annual')}
            className={`rounded-md px-2.5 py-1 font-medium transition ${
              unit === 'annual'
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            €/an
          </button>
        </div>
      </div>

      {/* Graphique 1 : Variations de revenus, coût employeur et solde APU */}
      <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
        <div className="mb-4">
          <h2 className="text-sm font-semibold text-slate-900">
            Impact net par niveau de salaire brut initial (1 à 5 SMIC)
          </h2>
          <p className="mt-0.5 text-xs text-slate-500">
            Écarts Réforme − Baseline en {unitSuffix} (<GlossaryTerm id="net_disponible">net disponible</GlossaryTerm>,{' '}
            <GlossaryTerm id="superbrut">superbrut</GlossaryTerm> et <GlossaryTerm id="apu">APU</GlossaryTerm>). Les
            verticales pointillées matérialisent le seuil <GlossaryTerm id="t_min">RGDU (marche T_min)</GlossaryTerm>.
          </p>
        </div>

        <InteractiveLineChart
          data={dataset.points}
          getX={(p) => p.multipleSmicInitial}
          xDomain={[1.0, 5.0]}
          xTicks={[1.0, 1.5, 2.0, 2.5, 3.0, 3.5, 4.0, 4.5, 5.0]}
          formatXTick={(x) => `${x.toFixed(1)}x`}
          formatXTooltip={(p) =>
            `${formatSmic(p.multipleSmicInitial)} · ${formatEur(p.brutInitialAnnuel / 12, 0)} brut/m`
          }
          formatYTick={(y) => formatSignedEur(y, 0)}
          series={deltaSeries}
          markers={dataset.markers}
          selectedX={selectedMultiple}
          onSelectPoint={(p) => onChangeSelectedMultiple(p.multipleSmicInitial)}
          height={330}
        />
      </section>

      {/* Graphique 2 : TMER et Coût marginal pour +100 € de net disponible */}
      <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-sm font-semibold text-slate-900">
              {marginalMetric === 'tmer' ? (
                <>
                  Taux marginal effectif de prélèvement (<GlossaryTerm id="tmer">TMER</GlossaryTerm>)
                </>
              ) : (
                'Coût marginal employeur pour +100 € de net disponible'
              )}
            </h2>
            <p className="mt-0.5 text-xs text-slate-500">
              {marginalMetric === 'tmer'
                ? 'Part captée par les prélèvements (cotisations, fin de RGDU, IR, surcotisation, perte de Prime d’activité/APL) sur +1 € de coût employeur.'
                : 'Montant de superbrut supplémentaire nécessaire pour verser +100 € de revenu net disponible au ménage (plafonné à 800 € sur le graphe).'}
            </p>
          </div>
          <div className="flex items-center rounded-lg bg-slate-100 p-0.5 text-xs">
            <button
              type="button"
              onClick={() => setMarginalMetric('tmer')}
              className={`rounded-md px-2.5 py-1 font-medium transition ${
                marginalMetric === 'tmer'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              TMER (%)
            </button>
            <button
              type="button"
              onClick={() => setMarginalMetric('cost100')}
              className={`rounded-md px-2.5 py-1 font-medium transition ${
                marginalMetric === 'cost100'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Coût +100 € net
            </button>
          </div>
        </div>

        <InteractiveLineChart
          data={dataset.points}
          getX={(p) => p.multipleSmicInitial}
          xDomain={[1.0, 5.0]}
          xTicks={[1.0, 1.5, 2.0, 2.5, 3.0, 3.5, 4.0, 4.5, 5.0]}
          formatXTick={(x) => `${x.toFixed(1)}x`}
          formatXTooltip={(p) =>
            `${formatSmic(p.multipleSmicInitial)} · ${formatEur(p.brutInitialAnnuel / 12, 0)} brut/m`
          }
          yDomain={marginalMetric === 'tmer' ? [40, 100] : [100, 800]}
          formatYTick={(y) =>
            marginalMetric === 'tmer' ? `${Math.round(y)} %` : `${Math.round(y)} €`
          }
          series={marginalSeries}
          markers={dataset.markers}
          selectedX={selectedMultiple}
          onSelectPoint={(p) => onChangeSelectedMultiple(p.multipleSmicInitial)}
          height={285}
        />
      </section>

      {/* Inspection détaillée fiche de paie */}
      <PayslipComparator
        comparison={inspectedComparison}
        reform={reform}
        unit={unit}
        onQuickSelectMultiple={onChangeSelectedMultiple}
      />
    </div>
  );
}
