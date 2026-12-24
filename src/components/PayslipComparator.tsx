import type { ReactNode } from 'react';
import type { ReformComparisonResult, ReformConfig } from '../engine/types';
import { formatCoeff, formatEur, formatPct, formatSignedEur, formatSmic } from '../utils/format';
import { GlossaryTerm } from './GlossaryTerm';

interface PayslipComparatorProps {
  comparison: ReformComparisonResult;
  reform: ReformConfig;
  unit: 'monthly' | 'annual';
  onQuickSelectMultiple: (multiple: number) => void;
}

const QUICK_MULTIPLES = [1.0, 1.2, 1.5, 2.0, 2.5, 3.0];

export function PayslipComparator({
  comparison,
  reform,
  unit,
  onQuickSelectMultiple,
}: PayslipComparatorProps) {
  const div = unit === 'monthly' ? 12 : 1;
  const unitLabel = unit === 'monthly' ? '€/mois' : '€/an';

  const b = comparison.baseline;
  const r = comparison.reform;
  const d = comparison.delta;

  const baseCotisPatBrutes =
    b.payroll.employer.totalBrut + (b.partnerPayroll?.employer.totalBrut ?? 0);
  const refCotisPatBrutes =
    r.payroll.employer.totalBrut + (r.partnerPayroll?.employer.totalBrut ?? 0);

  const baseRgdu = b.payroll.rgdu.montant + (b.partnerPayroll?.rgdu.montant ?? 0);
  const refRgdu = r.payroll.rgdu.montant + (r.partnerPayroll?.rgdu.montant ?? 0);

  const baseSurcot =
    b.payroll.surcotisationHautsSalaires + (b.partnerPayroll?.surcotisationHautsSalaires ?? 0);
  const refSurcot =
    r.payroll.surcotisationHautsSalaires + (r.partnerPayroll?.surcotisationHautsSalaires ?? 0);
  const showSurcot = refSurcot > 0.005 || Math.abs(d.surcotisationHautsSalaires) > 0.005;

  const baseCotisPatNettes =
    b.payroll.cotisationsPatronalesNettes +
    (b.partnerPayroll?.cotisationsPatronalesNettes ?? 0);
  const refCotisPatNettes =
    r.payroll.cotisationsPatronalesNettes +
    (r.partnerPayroll?.cotisationsPatronalesNettes ?? 0);

  const baseCotisSal = b.payroll.employee.total + (b.partnerPayroll?.employee.total ?? 0);
  const refCotisSal = r.payroll.employee.total + (r.partnerPayroll?.employee.total ?? 0);

  const invariantOk =
    Math.abs(d.superbrut - (d.netDisponible + d.soldeApuDirect)) < 0.01;
  const thresholdLabel = reform.highWageSurchargeThresholdSmic.toFixed(1).replace('.', ',');

  const rows: Array<{
    id: string;
    label: ReactNode;
    sublabel?: string;
    base: number;
    ref: number;
    delta: number;
    highlight?: 'primary' | 'subtle';
    invertDeltaColor?: boolean;
  }> = [
    {
      id: 'brut',
      label: 'Salaire brut',
      base: b.brutTotal,
      ref: r.brutTotal,
      delta: d.brut,
    },
    {
      id: 'cotis_pat_brutes',
      label: 'Cotisations patronales brutes',
      base: baseCotisPatBrutes,
      ref: refCotisPatBrutes,
      delta: d.cotisationsPatronalesBrutes,
      invertDeltaColor: true,
    },
    {
      id: 'rgdu',
      label: (
        <>
          Allègement <GlossaryTerm id="rgdu">RGDU</GlossaryTerm>
        </>
      ),
      sublabel: `Coeff. ${formatCoeff(b.payroll.rgdu.coefficient)} → ${formatCoeff(r.payroll.rgdu.coefficient)}`,
      base: -baseRgdu,
      ref: -refRgdu,
      delta: -d.rgdu,
      invertDeltaColor: true,
    },
    ...(showSurcot
      ? [
          {
            id: 'surcotisation',
            label: (
              <>
                <GlossaryTerm id="surcotisation_marginale">
                  Surcotisation hauts salaires
                </GlossaryTerm>{' '}
                (&gt; {thresholdLabel} SMIC)
              </>
            ),
            sublabel: `Taux marginal ${(reform.highWageSurchargeRate * 100).toFixed(1).replace('.', ',')} % hors champ RGDU`,
            base: baseSurcot,
            ref: refSurcot,
            delta: d.surcotisationHautsSalaires,
            invertDeltaColor: true,
          },
        ]
      : []),
    {
      id: 'cotis_pat_nettes',
      label: 'Cotisations patronales nettes',
      base: baseCotisPatNettes,
      ref: refCotisPatNettes,
      delta: d.cotisationsPatronalesNettes,
      invertDeltaColor: true,
    },
    {
      id: 'superbrut',
      label: (
        <>
          Coût total employeur (<GlossaryTerm id="superbrut">Superbrut</GlossaryTerm>)
        </>
      ),
      sublabel: `Hausse directe ${formatSignedEur(d.effetHausseSalarialeDirecte / div, 2)} · RGDU ${formatSignedEur(d.effetVariationRgdu / div, 2)}${showSurcot ? ` · Surcot. ${formatSignedEur(d.surcotisationHautsSalaires / div, 2)}` : ''}`,
      base: b.superbrut,
      ref: r.superbrut,
      delta: d.superbrut,
      highlight: 'primary',
      invertDeltaColor: true,
    },
    {
      id: 'cotis_sal',
      label: 'Cotisations salariales & CSG/CRDS',
      base: -baseCotisSal,
      ref: -refCotisSal,
      delta: -d.cotisationsSalarialesEtCsg,
    },
    {
      id: 'net_avant_ir',
      label: 'Salaire net avant IR',
      base: b.netAvantIR,
      ref: r.netAvantIR,
      delta: d.netAvantIR,
      highlight: 'subtle',
    },
    {
      id: 'ir',
      label: (
        <>
          Impôt sur le revenu (<GlossaryTerm id="decote_ir">décote IR</GlossaryTerm> incluse)
        </>
      ),
      base: -b.incomeTax.impotNet,
      ref: -r.incomeTax.impotNet,
      delta: -d.impotRevenu,
    },
    {
      id: 'prime_activite',
      label: <GlossaryTerm id="prime_activite">Prime d’activité</GlossaryTerm>,
      sublabel:
        b.benefits.forfaitLogementMensuel > 0 || r.benefits.forfaitLogementMensuel > 0
          ? `Forfait logement : ${formatEur(b.benefits.forfaitLogementMensuel, 2)} → ${formatEur(r.benefits.forfaitLogementMensuel, 2)}/m`
          : undefined,
      base: b.benefits.primeActiviteAnnuelle,
      ref: r.benefits.primeActiviteAnnuelle,
      delta: d.primeActivite,
    },
    {
      id: 'apl',
      label: 'APL (module simplifié Zone 2)',
      base: b.benefits.aplAnnuelle,
      ref: r.benefits.aplAnnuelle,
      delta: d.apl,
    },
    {
      id: 'net_disponible',
      label: (
        <>
          Revenu <GlossaryTerm id="net_disponible">net disponible</GlossaryTerm> du foyer
        </>
      ),
      base: b.netDisponible,
      ref: r.netDisponible,
      delta: d.netDisponible,
      highlight: 'primary',
    },
    {
      id: 'solde_apu',
      label: (
        <>
          Solde <GlossaryTerm id="apu">APU</GlossaryTerm> direct (État + Sécu + Unédic)
        </>
      ),
      sublabel:
        Math.abs(d.retourTva) > 0.01 || Math.abs(d.effetIs) > 0.01
          ? `Avec effets induits (TVA ${formatSignedEur(d.retourTva / div, 2)}, IS ${formatSignedEur(d.effetIs / div, 2)}) : ${formatSignedEur(d.soldeApuTotal / div, 2)}`
          : undefined,
      base: b.soldeApuDirect,
      ref: r.soldeApuDirect,
      delta: d.soldeApuDirect,
      highlight: 'primary',
    },
  ];

  return (
    <section className="rounded-xl border border-slate-200 bg-white shadow-xs">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 px-5 py-3.5">
        <div>
          <h3 className="text-sm font-semibold text-slate-900">
            Fiche de paie comparée — {formatSmic(comparison.multipleSmicInitial)} (
            {formatEur(comparison.brutInitialAnnuel / 12, 2)} brut/m)
          </h3>
          <p className="mt-0.5 text-xs text-slate-500">
            <GlossaryTerm id="tmer">TMER</GlossaryTerm> (superbrut) :{' '}
            {formatPct(comparison.marginalBaseline.tmerSuperbrut)} →{' '}
            {formatPct(comparison.marginalReform.tmerSuperbrut)} · Invariant comptable :{' '}
            <span className={invariantOk ? 'font-medium text-emerald-700' : 'text-rose-700'}>
              {invariantOk ? 'vérifié (ΔSuperbrut = ΔNet + ΔAPU)' : 'écart détecté'}
            </span>
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {QUICK_MULTIPLES.map((m) => {
            const active = Math.abs(comparison.multipleSmicInitial - m) < 0.015;
            return (
              <button
                key={m}
                type="button"
                onClick={() => onQuickSelectMultiple(m)}
                className={`rounded-md border px-2 py-1 text-xs font-mono tabular-nums transition ${
                  active
                    ? 'border-slate-900 bg-slate-900 text-white'
                    : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                }`}
              >
                {m.toFixed(1)}x
              </button>
            );
          })}
        </div>
      </div>

      <div className="overflow-x-auto">
        <table className="w-full text-left text-xs">
          <thead>
            <tr className="border-b border-slate-200 bg-slate-50/80 text-[11px] font-semibold uppercase tracking-wide text-slate-500">
              <th className="px-5 py-2.5">Poste ({unitLabel})</th>
              <th className="px-4 py-2.5 text-right">Baseline 2026</th>
              <th className="px-4 py-2.5 text-right">Réforme</th>
              <th className="px-5 py-2.5 text-right">Écart (Δ)</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {rows.map((row) => {
              const deltaVal = row.delta / div;
              const deltaColor =
                Math.abs(deltaVal) < 0.005
                  ? 'text-slate-400'
                  : (row.invertDeltaColor ? deltaVal < 0 : deltaVal > 0)
                    ? 'text-emerald-700'
                    : 'text-rose-700';

              return (
                <tr
                  key={row.id}
                  className={
                    row.highlight === 'primary'
                      ? 'bg-slate-50/70 font-semibold text-slate-900'
                      : row.highlight === 'subtle'
                        ? 'bg-slate-50/30 font-medium text-slate-800'
                        : 'text-slate-700'
                  }
                >
                  <td className="px-5 py-2.5">
                    <div>{row.label}</div>
                    {row.sublabel && (
                      <div className="mt-0.5 text-[11px] font-normal text-slate-500">
                        {row.sublabel}
                      </div>
                    )}
                  </td>
                  <td className="px-4 py-2.5 text-right font-mono tabular-nums">
                    {formatEur(row.base / div, 2)}
                  </td>
                  <td className="px-4 py-2.5 text-right font-mono tabular-nums">
                    {formatEur(row.ref / div, 2)}
                  </td>
                  <td className={`px-5 py-2.5 text-right font-mono font-semibold tabular-nums ${deltaColor}`}>
                    {formatSignedEur(deltaVal, 2)}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </section>
  );
}
