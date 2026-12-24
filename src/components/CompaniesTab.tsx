import { useMemo, useState } from 'react';
import {
  COMPANY_ARCHETYPES,
  type CompanyArchetype,
  type CompanyWageRow,
} from '../data/distributions';
import { aggregateCompany } from '../engine/aggregate';
import { PARAMS_2026 } from '../engine/params2026';
import type { CompanySize, ReformConfig } from '../engine/types';
import { formatCoeff, formatEur, formatSignedEur, formatSignedPct } from '../utils/format';
import { GlossaryTerm } from './GlossaryTerm';

interface CompaniesTabProps {
  reform: ReformConfig;
  companies: CompanyArchetype[];
  onChangeCompanies: (updater: (prev: CompanyArchetype[]) => CompanyArchetype[]) => void;
  onResetAllCompanies: () => void;
}

export function CompaniesTab({
  reform,
  companies,
  onChangeCompanies,
  onResetAllCompanies,
}: CompaniesTabProps) {
  const [selectedId, setSelectedId] = useState<CompanyArchetype['id']>('pme_commerce');

  const aggregated = useMemo(
    () => companies.map((c) => aggregateCompany(c, reform, PARAMS_2026)),
    [companies, reform],
  );

  const selectedCompany = companies.find((c) => c.id === selectedId) ?? companies[0]!;
  const selectedAgg = aggregated.find((a) => a.id === selectedCompany.id) ?? aggregated[0]!;

  const surchargeActive =
    (reform.highWageSurchargeEnabled && reform.highWageSurchargeRate > 0) ||
    aggregated.some((a) => Math.abs(a.deltaSurcotisation) > 0.01);
  const thresholdLabel = reform.highWageSurchargeThresholdSmic.toFixed(1).replace('.', ',');

  const maxAbsComponent = useMemo(() => {
    let maxVal = 1;
    for (const a of aggregated) {
      const n = Math.max(1, a.totalHeadcount);
      maxVal = Math.max(
        maxVal,
        Math.abs(a.deltaEffetHausseBrut / n),
        Math.abs(a.deltaEffetRgdu / n),
        Math.abs(a.deltaSurcotisation / n),
      );
    }
    return maxVal;
  }, [aggregated]);

  const updateSelectedCompany = (updater: (c: CompanyArchetype) => CompanyArchetype) => {
    onChangeCompanies((prev) => prev.map((c) => (c.id === selectedCompany.id ? updater(c) : c)));
  };

  const updateRow = (rowId: string, patch: Partial<CompanyWageRow>) => {
    updateSelectedCompany((c) => {
      const nextRows = c.rows.map((r) => (r.id === rowId ? { ...r, ...patch } : r));
      const totalHeadcount = nextRows.reduce((s, r) => s + Math.max(0, r.headcount), 0);
      return { ...c, rows: nextRows, totalHeadcount };
    });
  };

  const addRow = () => {
    updateSelectedCompany((c) => {
      const nextRows: CompanyWageRow[] = [
        ...c.rows,
        {
          id: `custom-${Date.now()}`,
          roleLabel: 'Nouvelle catégorie',
          smicMultiple: 1.5,
          headcount: 5,
        },
      ];
      return {
        ...c,
        rows: nextRows,
        totalHeadcount: nextRows.reduce((s, r) => s + Math.max(0, r.headcount), 0),
      };
    });
  };

  const removeRow = (rowId: string) => {
    updateSelectedCompany((c) => {
      if (c.rows.length <= 1) return c;
      const nextRows = c.rows.filter((r) => r.id !== rowId);
      return {
        ...c,
        rows: nextRows,
        totalHeadcount: nextRows.reduce((s, r) => s + Math.max(0, r.headcount), 0),
      };
    });
  };

  const resetSelected = () => {
    const orig = COMPANY_ARCHETYPES.find((a) => a.id === selectedCompany.id);
    if (!orig) return;
    updateSelectedCompany(() => ({
      ...orig,
      rows: orig.rows.map((r) => ({ ...r })),
    }));
  };

  const invariantOk =
    Math.abs(
      selectedAgg.deltaSuperbrut -
        (selectedAgg.deltaEffetHausseBrut +
          selectedAgg.deltaEffetRgdu +
          selectedAgg.deltaSurcotisation),
    ) < 1e-4;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <div>
          <h2 className="text-base font-semibold text-slate-900">
            Comparateur d’entreprises — PME vs ETI vs Grand Groupe
          </h2>
          <p className="mt-0.5 text-xs text-slate-500">
            Décomposition exacte du <GlossaryTerm id="superbrut">superbrut</GlossaryTerm> annuel
            entre hausse directe, variation d’allègements <GlossaryTerm id="rgdu">RGDU</GlossaryTerm>
            {surchargeActive && (
              <>
                {' '}
                et{' '}
                <GlossaryTerm id="surcotisation_marginale">
                  surcotisation &gt; {thresholdLabel} SMIC
                </GlossaryTerm>
              </>
            )}
            .
          </p>
        </div>
        <button
          type="button"
          onClick={onResetAllCompanies}
          className="rounded-md border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-50 hover:text-slate-900"
        >
          Réinitialiser les 3 pyramides
        </button>
      </div>

      {/* 3 cartes comparatives côte à côte */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        {aggregated.map((agg) => {
          const isSelected = agg.id === selectedCompany.id;
          const isGain = agg.deltaSuperbrut < -0.5;
          const isCost = agg.deltaSuperbrut > 0.5;
          const headcount = Math.max(1, agg.totalHeadcount);
          const directPerSal = agg.deltaEffetHausseBrut / headcount;
          const rgduPerSal = agg.deltaEffetRgdu / headcount;
          const surcotPerSal = agg.deltaSurcotisation / headcount;

          const directWidthPct = Math.min(100, (Math.abs(directPerSal) / maxAbsComponent) * 100);
          const rgduWidthPct = Math.min(100, (Math.abs(rgduPerSal) / maxAbsComponent) * 100);
          const surcotWidthPct = Math.min(100, (Math.abs(surcotPerSal) / maxAbsComponent) * 100);

          return (
            <div
              key={agg.id}
              onClick={() => setSelectedId(agg.id as CompanyArchetype['id'])}
              className={`cursor-pointer rounded-xl border bg-white p-5 transition ${
                isSelected
                  ? 'border-blue-600 ring-1 ring-blue-600/20 shadow-sm'
                  : 'border-slate-200 hover:border-slate-300 shadow-xs'
              }`}
            >
              <div className="flex items-start justify-between gap-2">
                <div>
                  <h3 className="text-sm font-bold text-slate-900">{agg.shortName}</h3>
                  <p className="mt-0.5 text-[11px] text-slate-500">
                    {agg.totalHeadcount.toLocaleString('fr-FR')} salariés ·{' '}
                    {agg.companySize === 'under50' ? '< 50 sal.' : '≥ 50 sal.'}
                  </p>
                </div>
                <span
                  className={`rounded-md px-2 py-0.5 font-mono text-xs font-semibold tabular-nums ${
                    isGain
                      ? 'bg-emerald-50 text-emerald-700'
                      : isCost
                        ? 'bg-amber-50 text-amber-800'
                        : 'bg-slate-100 text-slate-600'
                  }`}
                >
                  {formatSignedPct(agg.deltaSuperbrutPct, 2)}
                </span>
              </div>

              <div className="mt-4">
                <div className="text-[11px] font-medium uppercase tracking-wide text-slate-500">
                  Δ Coût employeur annuel
                </div>
                <div
                  className={`mt-0.5 font-mono text-xl font-bold tabular-nums ${
                    isGain
                      ? 'text-emerald-700'
                      : isCost
                        ? 'text-slate-900'
                        : 'text-slate-500'
                  }`}
                >
                  {formatSignedEur(agg.deltaSuperbrut, 0)}
                </div>
                <div className="mt-0.5 text-xs text-slate-500 tabular-nums">
                  {formatSignedEur(agg.deltaSuperbrutParSal, 0)} / salarié / an · masse base{' '}
                  {formatEur(agg.superbrutBaseline, 0)}
                </div>
              </div>

              {/* Décomposition visuelle (2 ou 3 composantes) */}
              <div className="mt-4 space-y-2.5 border-t border-slate-100 pt-3.5 text-xs">
                <div>
                  <div className="flex justify-between">
                    <span className="text-slate-600">Effet hausse salariale directe</span>
                    <span className="font-mono font-semibold tabular-nums text-amber-700">
                      {formatSignedEur(agg.deltaEffetHausseBrut, 0)}
                    </span>
                  </div>
                  <div className="mt-1 h-1.5 w-full overflow-hidden rounded-full bg-slate-100">
                    <div
                      className="h-full rounded-full bg-amber-500"
                      style={{ width: `${directWidthPct}%` }}
                    />
                  </div>
                </div>

                <div>
                  <div className="flex justify-between">
                    <span className="text-slate-600">Effet variation RGDU</span>
                    <span
                      className={`font-mono font-semibold tabular-nums ${
                        agg.deltaEffetRgdu < -0.5
                          ? 'text-emerald-700'
                          : agg.deltaEffetRgdu > 0.5
                            ? 'text-rose-700'
                            : 'text-slate-500'
                      }`}
                    >
                      {formatSignedEur(agg.deltaEffetRgdu, 0)}
                    </span>
                  </div>
                  <div className="mt-1 h-1.5 w-full overflow-hidden rounded-full bg-slate-100">
                    <div
                      className={`h-full rounded-full ${
                        agg.deltaEffetRgdu < -0.5 ? 'bg-emerald-600' : 'bg-rose-500'
                      }`}
                      style={{ width: `${rgduWidthPct}%` }}
                    />
                  </div>
                </div>

                {surchargeActive && (
                  <div>
                    <div className="flex justify-between">
                      <span className="text-slate-600">
                        Surcotisation &gt; {thresholdLabel} SMIC
                      </span>
                      <span
                        className={`font-mono font-semibold tabular-nums ${
                          agg.deltaSurcotisation > 0.5 ? 'text-blue-800' : 'text-slate-400'
                        }`}
                      >
                        {formatSignedEur(agg.deltaSurcotisation, 0)}
                      </span>
                    </div>
                    <div className="mt-1 h-1.5 w-full overflow-hidden rounded-full bg-slate-100">
                      <div
                        className="h-full rounded-full bg-blue-700"
                        style={{ width: `${surcotWidthPct}%` }}
                      />
                    </div>
                  </div>
                )}
              </div>

              <p className="mt-3 text-[11px] leading-relaxed text-slate-500">
                {agg.description}
              </p>
            </div>
          );
        })}
      </div>

      {/* Éditeur interactif de pyramide salariale */}
      <section className="rounded-xl border border-slate-200 bg-white shadow-xs">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 px-5 py-4">
          <div>
            <h3 className="text-sm font-semibold text-slate-900">
              Pyramide salariale éditable — {selectedCompany.name}
            </h3>
            <p className="mt-0.5 text-xs text-slate-500">
              Ajustez les effectifs ou niveaux de SMIC pour tester votre propre structure de masse
              salariale. Décomposition exacte :{' '}
              <span className={invariantOk ? 'font-medium text-emerald-700' : 'text-rose-700'}>
                {invariantOk ? 'zéro résidu' : 'écart détecté'}
              </span>
              .
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="flex rounded-lg bg-slate-100 p-0.5 text-xs">
              {(['under50', 'over50'] as CompanySize[]).map((sz) => (
                <button
                  key={sz}
                  type="button"
                  onClick={() => updateSelectedCompany((c) => ({ ...c, companySize: sz }))}
                  className={`rounded-md px-2.5 py-1 font-medium transition ${
                    selectedCompany.companySize === sz
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {sz === 'under50' ? '< 50 sal.' : '≥ 50 sal.'}
                </button>
              ))}
            </div>
            <button
              type="button"
              onClick={addRow}
              className="rounded-md bg-slate-900 px-2.5 py-1.5 text-xs font-medium text-white hover:bg-slate-800"
            >
              + Tranche
            </button>
            <button
              type="button"
              onClick={resetSelected}
              className="rounded-md border border-slate-200 px-2.5 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-50"
            >
              Réinit.
            </button>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50/80 text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                <th className="w-[34%] min-w-[270px] px-4 py-2.5">Catégorie / Poste</th>
                <th className="whitespace-nowrap px-3 py-2.5 text-right">Niveau SMIC</th>
                <th className="whitespace-nowrap px-3 py-2.5 text-right">Effectif</th>
                <th className="whitespace-nowrap px-3 py-2.5 text-right">Coeff. RGDU</th>
                <th className="whitespace-nowrap px-3 py-2.5 text-right">Hausse directe</th>
                <th className="whitespace-nowrap px-3 py-2.5 text-right">Effet RGDU</th>
                {surchargeActive && (
                  <th className="whitespace-nowrap px-3 py-2.5 text-right">
                    Surcot. &gt; {thresholdLabel}x
                  </th>
                )}
                <th className="whitespace-nowrap px-4 py-2.5 text-right">Δ Superbrut/an</th>
                <th className="px-2 py-2.5" />
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {selectedAgg.rows.map((r) => (
                <tr key={r.row.id} className="hover:bg-slate-50/60">
                  <td className="px-4 py-2">
                    <input
                      type="text"
                      value={r.row.roleLabel}
                      onChange={(e) => updateRow(r.row.id, { roleLabel: e.target.value })}
                      className="w-full min-w-[250px] rounded border border-transparent bg-transparent px-1.5 py-1 text-xs font-medium text-slate-800 hover:border-slate-200 focus:border-blue-600 focus:bg-white focus:outline-none"
                    />
                  </td>
                  <td className="px-3 py-2 text-right">
                    <input
                      type="number"
                      min={1.0}
                      max={10.0}
                      step={0.05}
                      value={r.row.smicMultiple}
                      onChange={(e) =>
                        updateRow(r.row.id, {
                          smicMultiple: Math.max(1.0, Number(e.target.value) || 1.0),
                        })
                      }
                      className="w-20 rounded border border-slate-200 bg-white px-2 py-1 text-right font-mono text-xs tabular-nums focus:border-blue-600 focus:outline-none"
                    />
                  </td>
                  <td className="px-3 py-2 text-right">
                    <input
                      type="number"
                      min={0}
                      max={100000}
                      step={1}
                      value={r.row.headcount}
                      onChange={(e) =>
                        updateRow(r.row.id, {
                          headcount: Math.max(0, Math.round(Number(e.target.value) || 0)),
                        })
                      }
                      className="w-20 rounded border border-slate-200 bg-white px-2 py-1 text-right font-mono text-xs tabular-nums focus:border-blue-600 focus:outline-none"
                    />
                  </td>
                  <td className="whitespace-nowrap px-3 py-2 text-right font-mono text-[11px] tabular-nums text-slate-600">
                    {formatCoeff(r.coeffRgduBaseline)} → {formatCoeff(r.coeffRgduReform)}
                  </td>
                  <td className="whitespace-nowrap px-3 py-2 text-right font-mono tabular-nums text-amber-700">
                    {formatSignedEur(r.deltaEffetHausseBrut, 0)}
                  </td>
                  <td
                    className={`whitespace-nowrap px-3 py-2 text-right font-mono tabular-nums ${
                      r.deltaEffetRgdu < -0.5
                        ? 'text-emerald-700'
                        : r.deltaEffetRgdu > 0.5
                          ? 'text-rose-700'
                          : 'text-slate-400'
                    }`}
                  >
                    {formatSignedEur(r.deltaEffetRgdu, 0)}
                  </td>
                  {surchargeActive && (
                    <td
                      className={`whitespace-nowrap px-3 py-2 text-right font-mono tabular-nums ${
                        r.deltaSurcotisation > 0.5 ? 'text-blue-800' : 'text-slate-400'
                      }`}
                    >
                      {formatSignedEur(r.deltaSurcotisation, 0)}
                    </td>
                  )}
                  <td
                    className={`whitespace-nowrap px-4 py-2 text-right font-mono font-semibold tabular-nums ${
                      r.deltaSuperbrutTotal < -0.5
                        ? 'text-emerald-700'
                        : r.deltaSuperbrutTotal > 0.5
                          ? 'text-slate-900'
                          : 'text-slate-400'
                    }`}
                  >
                    {formatSignedEur(r.deltaSuperbrutTotal, 0)}
                  </td>
                  <td className="px-2 py-2 text-center">
                    <button
                      type="button"
                      onClick={() => removeRow(r.row.id)}
                      disabled={selectedCompany.rows.length <= 1}
                      className="rounded px-1.5 py-0.5 text-slate-400 hover:bg-slate-100 hover:text-rose-600 disabled:opacity-30"
                      title="Supprimer cette ligne"
                    >
                      ×
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
            <tfoot>
              <tr className="border-t border-slate-200 bg-slate-50 font-semibold text-slate-900">
                <td className="px-4 py-3">Total {selectedCompany.shortName}</td>
                <td className="px-3 py-3 text-right font-mono text-slate-500">—</td>
                <td className="px-3 py-3 text-right font-mono tabular-nums">
                  {selectedAgg.totalHeadcount.toLocaleString('fr-FR')}
                </td>
                <td className="px-3 py-3 text-right font-mono text-slate-500">
                  {formatSignedPct(selectedAgg.deltaSuperbrutPct, 2)}
                </td>
                <td className="whitespace-nowrap px-3 py-3 text-right font-mono tabular-nums text-amber-700">
                  {formatSignedEur(selectedAgg.deltaEffetHausseBrut, 0)}
                </td>
                <td
                  className={`whitespace-nowrap px-3 py-3 text-right font-mono tabular-nums ${
                    selectedAgg.deltaEffetRgdu < -0.5
                      ? 'text-emerald-700'
                      : selectedAgg.deltaEffetRgdu > 0.5
                        ? 'text-rose-700'
                        : 'text-slate-500'
                  }`}
                >
                  {formatSignedEur(selectedAgg.deltaEffetRgdu, 0)}
                </td>
                {surchargeActive && (
                  <td
                    className={`whitespace-nowrap px-3 py-3 text-right font-mono tabular-nums ${
                      selectedAgg.deltaSurcotisation > 0.5 ? 'text-blue-800' : 'text-slate-400'
                    }`}
                  >
                    {formatSignedEur(selectedAgg.deltaSurcotisation, 0)}
                  </td>
                )}
                <td
                  className={`whitespace-nowrap px-4 py-3 text-right font-mono tabular-nums ${
                    selectedAgg.deltaSuperbrut < -0.5 ? 'text-emerald-700' : 'text-slate-900'
                  }`}
                >
                  {formatSignedEur(selectedAgg.deltaSuperbrut, 0)}
                </td>
                <td />
              </tr>
            </tfoot>
          </table>
        </div>
      </section>
    </div>
  );
}
