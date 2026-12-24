const eurFormatter = new Intl.NumberFormat('fr-FR', {
  minimumFractionDigits: 0,
  maximumFractionDigits: 0,
});

const eurPreciseFormatter = new Intl.NumberFormat('fr-FR', {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

export function formatEur(value: number, decimals: 0 | 2 = 0): string {
  const safe = Math.abs(value) < 0.005 ? 0 : value;
  const formatted =
    decimals === 2 ? eurPreciseFormatter.format(safe) : eurFormatter.format(safe);
  return `${formatted} €`;
}

export function formatSignedEur(value: number, decimals: 0 | 2 = 0): string {
  if (Math.abs(value) < 0.005) {
    return decimals === 2 ? '0,00 €' : '0 €';
  }
  const sign = value > 0 ? '+' : '−';
  const absFormatted =
    decimals === 2
      ? eurPreciseFormatter.format(Math.abs(value))
      : eurFormatter.format(Math.abs(value));
  return `${sign}${absFormatted} €`;
}

export function formatPct(rate: number, decimals = 1): string {
  const safe = Math.abs(rate) < 1e-6 ? 0 : rate * 100;
  return `${safe.toFixed(decimals).replace('.', ',')} %`;
}

export function formatSignedPct(rate: number, decimals = 1): string {
  if (Math.abs(rate) < 1e-6) {
    return `0,${'0'.repeat(decimals)} %`;
  }
  const sign = rate > 0 ? '+' : '−';
  return `${sign}${(Math.abs(rate) * 100).toFixed(decimals).replace('.', ',')} %`;
}

export function formatCoeff(coeff: number): string {
  return (coeff * 100).toFixed(2).replace('.', ',') + ' %';
}

export function formatSmic(multiple: number): string {
  return `${multiple.toFixed(2).replace('.', ',')} SMIC`;
}

export function formatMd(value: number, decimals = 2): string {
  const safe = Math.abs(value) < 0.0005 ? 0 : value;
  return `${safe.toFixed(decimals).replace('.', ',')} Md€`;
}

export function formatSignedMd(value: number, decimals = 2): string {
  if (Math.abs(value) < 0.0005) {
    return `0,${'0'.repeat(decimals)} Md€`;
  }
  const sign = value > 0 ? '+' : '−';
  return `${sign}${Math.abs(value).toFixed(decimals).replace('.', ',')} Md€`;
}

