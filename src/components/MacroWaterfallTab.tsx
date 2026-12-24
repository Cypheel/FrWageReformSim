import { useMemo } from 'react';
import { MACRO_HOUSEHOLD_WEIGHTS } from '../data/distributions';
import { aggregateNationalMacro, type MacroHouseholdMode } from '../engine/aggregate';
import { PARAMS_2026 } from '../engine/params2026';
import type { ReformConfig } from '../engine/types';
import { formatSignedEur, formatSignedMd } from '../utils/format';
import { WaterfallChart } from './charts/WaterfallChart';
import { GlossaryTerm } from './GlossaryTerm';

interface MacroWaterfallTabProps {
  reform: ReformConfig;
  householdMode: MacroHouseholdMode;
  onChangeHouseholdMode: (mode: MacroHouseholdMode) => void;
  includeApl: boolean;
  onChangeIncludeApl: (include: boolean) => void;
  onOpenMethodology?: () => void;
}

interface BandSummary {
  label: string;
  eqtpMillions: number;
  deltaNetDispoMd: number;
  deltaEffetHausseBrutMd: number;
  deltaEffetRgduMd: number;
  deltaSurcotisationMd: number;
  deltaSuperbrutMd: number;
  deltaApuDirectMd: number;
}

const BAND_DEFS: Array<{ label: string; min: number; max: number }> = [
  { label: '1,00 – 1,25 SMIC (Bas salaires)', min: 1.0, max: 1.25 },
  { label: '1,25 – 1,65 SMIC (Salaires intermédiaires bas)', min: 1.25, max: 1.65 },
  { label: '1,65 – 2,30 SMIC (Classes moyennes)', min: 1.65, max: 2.3 },
  { label: '2,30 – 3,00 SMIC (Sous falaise RGDU)', min: 2.3, max: 3.0 },
  { label: '3,00 – 3,65 SMIC (Zone falaise & entrée RGDU)', min: 3.0, max: 3.65 },
  { label: '3,65 SMIC et plus (Hauts salaires)', min: 3.65, max: Infinity },
];

export function MacroWaterfallTab({
  reform,
  householdMode,
  onChangeHouseholdMode,
  includeApl,
  onChangeIncludeApl,
  onOpenMethodology,
}: MacroWaterfallTabProps) {
  const macro = useMemo(
    () =>
      aggregateNationalMacro(reform, PARAMS_2026, {
        householdMode,
        includeApl,
      }),
    [reform, householdMode, includeApl],
  );

  const includeInduced = reform.includeVatFeedback || reform.includeCitFeedback;
  const surchargeActive = macro.deltaSurcotisationMd > 1e-4;
  const thresholdLabel = reform.highWageSurchargeThresholdSmic.toFixed(1).replace('.', ',');
  const invariantOk =
    Math.abs(
      macro.deltaSuperbrutMd - (macro.deltaNetDisponibleMd + macro.deltaSoldeApuDirectMd),
    ) < 1e-6;

  const bands: BandSummary[] = useMemo(() => {
    return BAND_DEFS.map((def) => {
      const matching = macro.brackets.filter(
        (b) => b.bracket.minSmic >= def.min - 1e-6 && b.bracket.minSmic < def.max - 1e-6,
      );
      return {
        label: def.label,
        eqtpMillions: matching.reduce((s, b) => s + b.bracket.eqtp, 0) / 1e6,
        deltaNetDispoMd: matching.reduce((s, b) => s + b.deltaNetDisponibleMd, 0),
        deltaEffetHausseBrutMd: matching.reduce((s, b) => s + b.deltaEffetHausseBrutMd, 0),
        deltaEffetRgduMd: matching.reduce((s, b) => s + b.deltaEffetRgduMd, 0),
        deltaSurcotisationMd: matching.reduce((s, b) => s + b.deltaSurcotisationMd, 0),
        deltaSuperbrutMd: matching.reduce((s, b) => s + b.deltaSuperbrutMd, 0),
        deltaApuDirectMd: matching.reduce((s, b) => s + b.deltaSoldeApuDirectMd, 0),
      };
    });
  }, [macro.brackets]);

  const netDispoPerEqtp = (macro.deltaNetDisponibleMd * 1e9) / macro.totalEqtp;
  const superbrutPerEqtp = (macro.deltaSuperbrutMd * 1e9) / macro.totalEqtp;

  return (
    <div className="space-y-6">
      {/* Barre de contexte macro */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white px-4 py-3 shadow-xs">
        <div className="flex flex-wrap items-center gap-3">
          <div className="flex items-center gap-2">
            <label htmlFor="macro-household-select" className="text-xs font-medium text-slate-600">
              Hypothèse foyer
            </label>
            <select
              id="macro-household-select"
              value={householdMode}
              onChange={(e) => onChangeHouseholdMode(e.target.value as MacroHouseholdMode)}
              className="rounded-md border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-800 focus:border-blue-600 focus:outline-none"
            >
              <option value="weighted">Population pondérée INSEE (4 profils)</option>
              {MACRO_HOUSEHOLD_WEIGHTS.map((w) => (
                <option key={w.profile} value={w.profile}>
                  100 % {w.label}
                </option>
              ))}
            </select>
          </div>

          <label className="flex cursor-pointer items-center gap-2 text-xs font-medium text-slate-700">
            <input
              type="checkbox"
              checked={includeApl}
              onChange={(e) => onChangeIncludeApl(e.target.checked)}
              className="h-3.5 w-3.5 rounded accent-blue-700"
            />
            <span>Inclure APL (locataires)</span>
          </label>
        </div>

        <div className="text-xs text-slate-500">
          Champ : <strong className="text-slate-800">17,0 M</strong>{' '}
          <GlossaryTerm id="eqtp">EQTP</GlossaryTerm> privé · Invariant direct :{' '}
          <span className={invariantOk ? 'font-medium text-emerald-700' : 'text-rose-700'}>
            {invariantOk ? 'vérifié' : 'écart'}
          </span>
        </div>
      </div>

      {/* 3 KPI majeurs en Md€/an */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
          <div className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
            Δ Pouvoir d’achat ménages
          </div>
          <div
            className={`mt-1.5 font-mono text-2xl font-bold tabular-nums ${
              macro.deltaNetDisponibleMd > 0.005
                ? 'text-emerald-700'
                : macro.deltaNetDisponibleMd < -0.005
                  ? 'text-rose-700'
                  : 'text-slate-700'
            }`}
          >
            {formatSignedMd(macro.deltaNetDisponibleMd, 2)}
            <span className="ml-1 text-xs font-normal text-slate-400">/an</span>
          </div>
          <p className="mt-1.5 text-xs text-slate-500 tabular-nums">
            Moyenne : {formatSignedEur(netDispoPerEqtp, 0)}/an par EQTP (net après IR et prestations)
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
          <div className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
            Δ Masse salariale <GlossaryTerm id="superbrut">superbrut</GlossaryTerm>
          </div>
          <div
            className={`mt-1.5 font-mono text-2xl font-bold tabular-nums ${
              macro.deltaSuperbrutMd < -0.005
                ? 'text-emerald-700'
                : macro.deltaSuperbrutMd > 0.005
                  ? 'text-amber-700'
                  : 'text-slate-700'
            }`}
          >
            {formatSignedMd(macro.deltaSuperbrutMd, 2)}
            <span className="ml-1 text-xs font-normal text-slate-400">/an</span>
          </div>
          <div className="mt-1.5 space-y-0.5 text-xs text-slate-500 tabular-nums">
            <div>
              &lt; 50 sal. :{' '}
              <strong className="font-mono text-slate-800">
                {formatSignedMd(macro.deltaSuperbrutUnder50Md, 2)}
              </strong>{' '}
              · ≥ 50 sal. :{' '}
              <strong className="font-mono text-slate-800">
                {formatSignedMd(macro.deltaSuperbrutOver50Md, 2)}
              </strong>
            </div>
            <div>
              Hausse dir. {formatSignedMd(macro.deltaEffetHausseBrutMd, 2)} · RGDU{' '}
              {formatSignedMd(macro.deltaEffetRgduMd, 2)}
              {surchargeActive && ` · Surcot. ${formatSignedMd(macro.deltaSurcotisationMd, 2)}`} (
              {formatSignedEur(superbrutPerEqtp, 0)}/EQTP)
            </div>
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
          <div className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
            Δ Solde <GlossaryTerm id="apu">Administrations Publiques</GlossaryTerm>
          </div>
          <div
            className={`mt-1.5 font-mono text-2xl font-bold tabular-nums ${
              (includeInduced ? macro.deltaSoldeApuTotalMd : macro.deltaSoldeApuDirectMd) > 0.005
                ? 'text-emerald-700'
                : (includeInduced ? macro.deltaSoldeApuTotalMd : macro.deltaSoldeApuDirectMd) <
                    -0.005
                  ? 'text-rose-700'
                  : 'text-slate-700'
            }`}
          >
            {formatSignedMd(
              includeInduced ? macro.deltaSoldeApuTotalMd : macro.deltaSoldeApuDirectMd,
              2,
            )}
            <span className="ml-1 text-xs font-normal text-slate-400">/an</span>
          </div>
          <div className="mt-1.5 space-y-0.5 text-xs text-slate-500 tabular-nums">
            <div>
              Solde direct :{' '}
              <strong className="font-mono text-slate-800">
                {formatSignedMd(macro.deltaSoldeApuDirectMd, 2)}
              </strong>
            </div>
            <div>
              {includeInduced
                ? `Effets induits : TVA ${formatSignedMd(macro.retourTvaMd, 2)} · IS ${formatSignedMd(macro.effetIsMd, 2)}`
                : 'Activez TVA / IS dans la barre latérale pour voir les effets induits'}
            </div>
          </div>
        </div>
      </div>

      {/* Graphique en cascade (Waterfall) */}
      <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
        <div className="mb-4">
          <h2 className="text-sm font-semibold text-slate-900">
            Cascade budgétaire des Administrations Publiques (Md€/an)
          </h2>
          <p className="mt-0.5 text-xs text-slate-500">
            Décomposition exacte de l’impact sur les finances publiques (État + Sécurité sociale +
            Unédic), des allègements RGDU
            {surchargeActive && (
              <>
                {' '}
                et de la{' '}
                <GlossaryTerm id="surcotisation_marginale">
                  surcotisation &gt; {thresholdLabel} SMIC
                </GlossaryTerm>
              </>
            )}{' '}
            jusqu’aux retours fiscaux induits.
          </p>
        </div>

        <WaterfallChart
          items={macro.waterfall}
          directTotalMd={macro.deltaSoldeApuDirectMd}
          netTotalMd={macro.deltaSoldeApuTotalMd}
          includeInduced={includeInduced}
          height={335}
        />
      </section>

      {/* Ventilation par grande tranche de salaire */}
      <section className="rounded-xl border border-slate-200 bg-white shadow-xs">
        <div className="border-b border-slate-200 px-5 py-3.5">
          <h3 className="text-sm font-semibold text-slate-900">
            Répartition macroéconomique par tranche de salaire (Md€/an)
          </h3>
          <p className="mt-0.5 text-xs text-slate-500">
            Permet d’identifier où se concentrent les gains de pouvoir d’achat, les effets d’aubaine
            RGDU et la contribution des hauts salaires (26 tranches agrégées en 6 bandes).
          </p>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50/80 text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                <th className="px-5 py-2.5">Tranche de salaire initial</th>
                <th className="whitespace-nowrap px-3 py-2.5 text-right">EQTP (M)</th>
                <th className="whitespace-nowrap px-3 py-2.5 text-right">
                  <span
                    title="Δ Brut + Δ Cotisations patronales avant RGDU"
                    className="cursor-help underline decoration-dotted decoration-slate-400 underline-offset-2"
                  >
                    Hausse directe
                  </span>
                </th>
                <th className="whitespace-nowrap px-3 py-2.5 text-right">Effet RGDU</th>
                {surchargeActive && (
                  <th className="whitespace-nowrap px-3 py-2.5 text-right">
                    Surcot. &gt; {thresholdLabel}x
                  </th>
                )}
                <th className="whitespace-nowrap px-3 py-2.5 text-right">Δ Superbrut</th>
                <th className="whitespace-nowrap px-3 py-2.5 text-right">Δ Net dispo</th>
                <th className="whitespace-nowrap px-5 py-2.5 text-right">Δ APU direct</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {bands.map((b) => (
                <tr key={b.label} className="hover:bg-slate-50/60">
                  <td className="px-5 py-2.5 font-medium text-slate-800">{b.label}</td>
                  <td className="whitespace-nowrap px-3 py-2.5 text-right font-mono tabular-nums text-slate-600">
                    {b.eqtpMillions.toFixed(2).replace('.', ',')} M
                  </td>
                  <td className="whitespace-nowrap px-3 py-2.5 text-right font-mono tabular-nums text-amber-700">
                    {formatSignedMd(b.deltaEffetHausseBrutMd, 2)}
                  </td>
                  <td
                    className={`whitespace-nowrap px-3 py-2.5 text-right font-mono tabular-nums ${
                      b.deltaEffetRgduMd < -0.005
                        ? 'text-emerald-700'
                        : b.deltaEffetRgduMd > 0.005
                          ? 'text-rose-700'
                          : 'text-slate-400'
                    }`}
                  >
                    {formatSignedMd(b.deltaEffetRgduMd, 2)}
                  </td>
                  {surchargeActive && (
                    <td
                      className={`whitespace-nowrap px-3 py-2.5 text-right font-mono tabular-nums ${
                        b.deltaSurcotisationMd > 0.005 ? 'text-blue-800' : 'text-slate-400'
                      }`}
                    >
                      {formatSignedMd(b.deltaSurcotisationMd, 2)}
                    </td>
                  )}
                  <td className="whitespace-nowrap px-3 py-2.5 text-right font-mono font-semibold tabular-nums text-slate-900">
                    {formatSignedMd(b.deltaSuperbrutMd, 2)}
                  </td>
                  <td className="whitespace-nowrap px-3 py-2.5 text-right font-mono tabular-nums text-emerald-700">
                    {formatSignedMd(b.deltaNetDispoMd, 2)}
                  </td>
                  <td
                    className={`whitespace-nowrap px-5 py-2.5 text-right font-mono font-semibold tabular-nums ${
                      b.deltaApuDirectMd > 0.005
                        ? 'text-emerald-700'
                        : b.deltaApuDirectMd < -0.005
                          ? 'text-rose-700'
                          : 'text-slate-400'
                    }`}
                  >
                    {formatSignedMd(b.deltaApuDirectMd, 2)}
                  </td>
                </tr>
              ))}
            </tbody>
            <tfoot>
              <tr className="border-t border-slate-200 bg-slate-50 font-semibold text-slate-900">
                <td className="px-5 py-3">Total secteur privé</td>
                <td className="whitespace-nowrap px-3 py-3 text-right font-mono tabular-nums">
                  17,00 M
                </td>
                <td className="whitespace-nowrap px-3 py-3 text-right font-mono tabular-nums text-amber-700">
                  {formatSignedMd(macro.deltaEffetHausseBrutMd, 2)}
                </td>
                <td
                  className={`whitespace-nowrap px-3 py-3 text-right font-mono tabular-nums ${
                    macro.deltaEffetRgduMd < -0.005
                      ? 'text-emerald-700'
                      : macro.deltaEffetRgduMd > 0.005
                        ? 'text-rose-700'
                        : 'text-slate-500'
                  }`}
                >
                  {formatSignedMd(macro.deltaEffetRgduMd, 2)}
                </td>
                {surchargeActive && (
                  <td className="whitespace-nowrap px-3 py-3 text-right font-mono tabular-nums text-blue-800">
                    {formatSignedMd(macro.deltaSurcotisationMd, 2)}
                  </td>
                )}
                <td className="whitespace-nowrap px-3 py-3 text-right font-mono tabular-nums">
                  {formatSignedMd(macro.deltaSuperbrutMd, 2)}
                </td>
                <td className="whitespace-nowrap px-3 py-3 text-right font-mono tabular-nums text-emerald-700">
                  {formatSignedMd(macro.deltaNetDisponibleMd, 2)}
                </td>
                <td
                  className={`whitespace-nowrap px-5 py-3 text-right font-mono tabular-nums ${
                    macro.deltaSoldeApuDirectMd > 0.005
                      ? 'text-emerald-700'
                      : macro.deltaSoldeApuDirectMd < -0.005
                        ? 'text-rose-700'
                        : 'text-slate-600'
                  }`}
                >
                  {formatSignedMd(macro.deltaSoldeApuDirectMd, 2)}
                </td>
              </tr>
            </tfoot>
          </table>
        </div>
      </section>

      {/* Bandeau discret de méthodologie en pied de page */}
      <footer className="flex flex-wrap items-center justify-between gap-x-6 gap-y-2 rounded-lg border border-slate-200/80 bg-slate-50/70 px-4 py-2.5 text-[11px] leading-relaxed text-slate-500">
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
          <span className="font-semibold uppercase tracking-wide text-slate-600">
            Méthodologie
          </span>
          <span>• Champ : 17 M EQTP privé (déciles INSEE)</span>
          <span>• Barèmes : France 2026 (SMIC déc. 1 897,35 €, ancre RGDU janv. 21 876,40 €)</span>
          <span>• Modèle statique à emploi constant hors inflation</span>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <span className="font-mono text-[10.5px] text-slate-400">
            Symétrie bi-actifs · ΔSuperbrut = ΔNetDispo + ΔAPU_direct
          </span>
          {onOpenMethodology && (
            <button
              type="button"
              onClick={onOpenMethodology}
              className="whitespace-nowrap rounded-md border border-blue-200 bg-white px-2.5 py-1 text-[11px] font-semibold text-blue-700 transition hover:bg-blue-50 hover:text-blue-800"
            >
              Consulter la méthodologie complète et les sources →
            </button>
          )}
        </div>
      </footer>
    </div>
  );
}
