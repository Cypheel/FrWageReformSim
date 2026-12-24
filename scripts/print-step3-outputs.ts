import { COMPANY_ARCHETYPES } from '../src/data/distributions';
import { REFORM_PRESETS } from '../src/data/presets';
import { aggregateCompany, aggregateNationalMacro } from '../src/engine/aggregate';
import { NEUTRAL_REFORM, PARAMS_2026 } from '../src/engine/params2026';
import type { ReformConfig } from '../src/engine/types';

function eur0(v: number): string {
  const s = v > 0.5 ? '+' : v < -0.5 ? '-' : '';
  return `${s}${Math.round(Math.abs(v)).toLocaleString('fr-FR')} €`;
}

function md(v: number): string {
  const s = v > 0.0005 ? '+' : v < -0.0005 ? '-' : '';
  return `${s}${Math.abs(v).toFixed(2)} Md€`;
}

function pct(v: number): string {
  const s = v > 0.00005 ? '+' : v < -0.00005 ? '-' : '';
  return `${s}${(Math.abs(v) * 100).toFixed(2)} %`;
}

const scenarios: Array<{ title: string; config: ReformConfig }> = [
  {
    title: '1. SMIC +10 % · RGDU alignée (rattrapage gel) · spillover=none',
    config: REFORM_PRESETS[0]!.config,
  },
  {
    title: '1b. SMIC +10 % · RGDU proportionnelle (sans rattrapage gel) · spillover=none',
    config: {
      ...NEUTRAL_REFORM,
      newSmicMensuel: REFORM_PRESETS[0]!.config.newSmicMensuel,
      rgduIndexationMode: 'proportional',
      spilloverMode: 'none',
    },
  },
  {
    title: '2. SMIC +10 % · RGDU gelée (règle 2026) · spillover=none',
    config: REFORM_PRESETS[1]!.config,
  },
  {
    title: '3. SMIC +10 % · Diffusion 1,8 SMIC · RGDU proportionnelle',
    config: REFORM_PRESETS[2]!.config,
  },
  {
    title: '4. Recentrage RGDU à 1,6 SMIC (SMIC inchangé)',
    config: REFORM_PRESETS[3]!.config,
  },
];

for (const sc of scenarios) {
  console.log('\n================================================================================');
  console.log(sc.title);
  console.log('================================================================================');

  const compRows = COMPANY_ARCHETYPES.map((arch) => {
    const r = aggregateCompany(arch, sc.config, PARAMS_2026);
    const err = Math.abs(r.deltaSuperbrut - (r.deltaEffetHausseBrut + r.deltaEffetRgdu));
    return {
      Entreprise: r.shortName,
      Effectif: r.totalHeadcount,
      'Superbrut base': `${Math.round(r.superbrutBaseline).toLocaleString('fr-FR')} €`,
      'Effet hausse brut': eur0(r.deltaEffetHausseBrut),
      'Effet RGDU': eur0(r.deltaEffetRgdu),
      'Δ Superbrut/an': eur0(r.deltaSuperbrut),
      'Δ %': pct(r.deltaSuperbrutPct),
      'Δ / salarié': eur0(r.deltaSuperbrutParSal),
      'Résidu': err.toExponential(1),
    };
  });
  console.table(compRows);

  const configWithFeedback: ReformConfig = {
    ...sc.config,
    includeVatFeedback: true,
    includeCitFeedback: true,
  };
  const m = aggregateNationalMacro(configWithFeedback, PARAMS_2026, {
    householdMode: 'weighted',
    includeApl: false,
  });
  const invErr = Math.abs(m.deltaSuperbrutMd - (m.deltaNetDisponibleMd + m.deltaSoldeApuDirectMd));

  console.log(
    `MACRO (17M EQTP, pondéré) : Δ Pouvoir d'achat = ${md(m.deltaNetDisponibleMd)} | Δ Superbrut = ${md(m.deltaSuperbrutMd)} (<50: ${md(m.deltaSuperbrutUnder50Md)}, ≥50: ${md(m.deltaSuperbrutOver50Md)}) | Δ APU direct = ${md(m.deltaSoldeApuDirectMd)} | Δ APU + TVA/IS = ${md(m.deltaSoldeApuTotalMd)} | Écart inv. = ${invErr.toExponential(1)}`,
  );
  console.table(
    m.waterfall.map((w) => ({
      'Flux APU': w.label,
      Type: w.kind,
      'Impact APU (Md€/an)': md(w.impactApuMd),
    })),
  );
}
