import {
  createHouseholdPreset,
  NEUTRAL_REFORM,
  PARAMS_2026,
  simulateReformComparison,
  type ReformConfig,
} from '../src/engine';

const MULTIPLES = [1.0, 1.2, 1.5, 2.0, 3.0] as const;

function eurMonth(annual: number): string {
  return `${(annual / 12).toFixed(2)} €`;
}

function signedEurMonth(annual: number): string {
  const val = annual / 12;
  const sign = val > 0.004 ? '+' : '';
  return `${sign}${val.toFixed(2)} €`;
}

function pct(rate: number): string {
  return `${(rate * 100).toFixed(2)} %`;
}

const household = createHouseholdPreset('single', { includeApl: false });
const companySize = 'under50' as const;

console.log('================================================================================');
console.log('MOTEUR FRANCE 2026 — SORTIES BASELINE (Célibataire, < 50 sal., sans APL, €/mois)');
console.log(
  `SMIC actif déc. 2026 : ${PARAMS_2026.smicMensuelActuel.toFixed(2)} €/mois (${PARAMS_2026.smicAnnuelActuel.toFixed(2)} €/an) | Ancre RGDU janv. 2026 : ${PARAMS_2026.smicAnnuelRefRgdu.toFixed(2)} €/an`,
);
console.log('================================================================================');

const baselineRows = MULTIPLES.map((mult) => {
  const brut = mult * PARAMS_2026.smicAnnuelActuel;
  const res = simulateReformComparison(brut, companySize, household, NEUTRAL_REFORM, PARAMS_2026);
  const b = res.baseline;
  const invariantErr = Math.abs(b.superbrut - (b.netDisponible + b.soldeApuDirect));

  return {
    'Niveau SMIC': `${mult.toFixed(1)}x`,
    'Brut/m': eurMonth(b.brutTotal),
    'Coeff RGDU': b.payroll.rgdu.coefficient.toFixed(4),
    'RGDU/m': eurMonth(b.payroll.rgdu.montant),
    'Superbrut/m': eurMonth(b.superbrut),
    'Net av. IR/m': eurMonth(b.netAvantIR),
    'IR/m': eurMonth(b.incomeTax.impotNet),
    'Prime Act./m': eurMonth(b.benefits.primeActiviteAnnuelle),
    'Net Dispo/m': eurMonth(b.netDisponible),
    'Solde APU/m': eurMonth(b.soldeApuDirect),
    'TMER (superbrut)': pct(res.marginalBaseline.tmerSuperbrut),
    'Écart inv.': `${invariantErr.toExponential(1)}`,
  };
});

console.table(baselineRows);

// Comparaison Réforme A : SMIC +10 % avec RGDU alignée (rattrapage du gel inclus)
const reformIndexed: ReformConfig = {
  ...NEUTRAL_REFORM,
  newSmicMensuel: PARAMS_2026.smicMensuelActuel * 1.1,
  rgduIndexationMode: 'aligned',
  spilloverMode: 'none',
};

console.log('\n================================================================================');
console.log('SCÉNARIO A — SMIC +10 % | RGDU ALIGNÉE | Spillover = none (Effet d’aubaine, €/mois)');
console.log('================================================================================');

const indexedRows = MULTIPLES.map((mult) => {
  const brut = mult * PARAMS_2026.smicAnnuelActuel;
  const res = simulateReformComparison(brut, companySize, household, reformIndexed, PARAMS_2026);
  const d = res.delta;
  const diffErr = Math.abs(d.superbrut - (d.netDisponible + d.soldeApuDirect));

  return {
    'Niveau SMIC': `${mult.toFixed(1)}x`,
    'Δ Brut/m': signedEurMonth(d.brut),
    'RGDU base -> réf.': `${res.baseline.payroll.rgdu.coefficient.toFixed(4)} -> ${res.reform.payroll.rgdu.coefficient.toFixed(4)}`,
    'Δ RGDU/m': signedEurMonth(d.rgdu),
    'Δ Superbrut/m': signedEurMonth(d.superbrut),
    'Δ IR/m': signedEurMonth(d.impotRevenu),
    'Δ Prime Act./m': signedEurMonth(d.primeActivite),
    'Δ Net Dispo/m': signedEurMonth(d.netDisponible),
    'Δ Solde APU/m': signedEurMonth(d.soldeApuDirect),
    'Écart inv. Δ': `${diffErr.toExponential(1)}`,
  };
});

console.table(indexedRows);

// Comparaison Réforme B : SMIC +10 % avec RGDU gelée (règle 2026)
const reformFrozen: ReformConfig = {
  ...NEUTRAL_REFORM,
  newSmicMensuel: PARAMS_2026.smicMensuelActuel * 1.1,
  rgduIndexationMode: 'frozen',
  spilloverMode: 'none',
};

console.log('\n================================================================================');
console.log('SCÉNARIO B — SMIC +10 % | RGDU GELÉE (règle 2026) | Spillover = none (€/mois)');
console.log('================================================================================');

const frozenRows = MULTIPLES.map((mult) => {
  const brut = mult * PARAMS_2026.smicAnnuelActuel;
  const res = simulateReformComparison(brut, companySize, household, reformFrozen, PARAMS_2026);
  const d = res.delta;
  const diffErr = Math.abs(d.superbrut - (d.netDisponible + d.soldeApuDirect));

  return {
    'Niveau SMIC': `${mult.toFixed(1)}x`,
    'Δ Brut/m': signedEurMonth(d.brut),
    'RGDU base -> réf.': `${res.baseline.payroll.rgdu.coefficient.toFixed(4)} -> ${res.reform.payroll.rgdu.coefficient.toFixed(4)}`,
    'Δ RGDU/m': signedEurMonth(d.rgdu),
    'Δ Superbrut/m': signedEurMonth(d.superbrut),
    'Δ IR/m': signedEurMonth(d.impotRevenu),
    'Δ Prime Act./m': signedEurMonth(d.primeActivite),
    'Δ Net Dispo/m': signedEurMonth(d.netDisponible),
    'Δ Solde APU/m': signedEurMonth(d.soldeApuDirect),
    'Écart inv. Δ': `${diffErr.toExponential(1)}`,
  };
});

console.table(frozenRows);
