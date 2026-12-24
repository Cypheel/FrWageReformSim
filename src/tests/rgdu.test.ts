import { describe, expect, it } from 'vitest';
import { PARAMS_2026 } from '../engine/params2026';
import { computePayroll } from '../engine/payroll';

describe('Validation RGDU officielle 2026 (Service-Public F24542 / URSSAF)', () => {
  it('R = 21 876,40 € (1 SMIC janv. 2026), < 50 salariés -> C = 0.3981 et réduction ≈ 8 708,99 €', () => {
    const res = computePayroll(21876.4, 'under50', PARAMS_2026, {
      smicRefRgdu: PARAMS_2026.smicAnnuelRefRgdu,
    });
    expect(res.rgdu.coefficient).toBe(0.3981);
    expect(res.rgdu.montant).toBeCloseTo(8708.99, 2);
  });

  it('R = 21 876,40 € (1 SMIC janv. 2026), >= 50 salariés -> C = 0.4021 et réduction ≈ 8 796,50 €', () => {
    const res = computePayroll(21876.4, 'over50', PARAMS_2026, {
      smicRefRgdu: PARAMS_2026.smicAnnuelRefRgdu,
    });
    expect(res.rgdu.coefficient).toBe(0.4021);
    expect(res.rgdu.montant).toBeCloseTo(8796.5, 2);
  });

  it('R = 42 000 € (3 500 €/mois), < 50 salariés -> C = 0.0611 (arrondi légal au 1/10000e, fiche Service-Public F24542)', () => {
    // 0.0200 + 0.3781 * (0.5 * (3 * 21876.40 / 42000 - 1))^1.75 = 0.061082... -> arrondi légal 0.0611
    const res = computePayroll(42000, 'under50', PARAMS_2026, {
      smicRefRgdu: PARAMS_2026.smicAnnuelRefRgdu,
    });
    expect(res.rgdu.coefficientBrut).toBeCloseTo(0.061082, 5);
    expect(res.rgdu.coefficient).toBe(0.0611);
    expect(res.rgdu.montant).toBeCloseTo(42000 * 0.0611, 2);
  });

  it('R = 65 629,20 € (3 SMIC janv. 2026) -> C = 0 et montant = 0', () => {
    const resUnder = computePayroll(65629.2, 'under50', PARAMS_2026, {
      smicRefRgdu: PARAMS_2026.smicAnnuelRefRgdu,
    });
    const resOver = computePayroll(65629.2, 'over50', PARAMS_2026, {
      smicRefRgdu: PARAMS_2026.smicAnnuelRefRgdu,
    });
    expect(resUnder.rgdu.coefficient).toBe(0);
    expect(resUnder.rgdu.montant).toBe(0);
    expect(resOver.rgdu.coefficient).toBe(0);
    expect(resOver.rgdu.montant).toBe(0);
  });

  it('Plafonne la RGDU au taux maximal pour R < SMIC de référence', () => {
    const res = computePayroll(18000, 'under50', PARAMS_2026, {
      smicRefRgdu: PARAMS_2026.smicAnnuelRefRgdu,
    });
    expect(res.rgdu.coefficient).toBe(0.3981);
    expect(res.rgdu.montant).toBeLessThanOrEqual(res.employer.totalEligibleRgdu + 1e-9);
  });

  it('Permet de supprimer complètement la RGDU ou de recentrer le seuil à 1,6 SMIC', () => {
    const disabled = computePayroll(21876.4, 'under50', PARAMS_2026, {
      rgduOverride: { enabled: false },
    });
    expect(disabled.rgdu.coefficient).toBe(0);
    expect(disabled.rgdu.montant).toBe(0);

    const recentered = computePayroll(21876.4 * 1.6, 'under50', PARAMS_2026, {
      smicRefRgdu: PARAMS_2026.smicAnnuelRefRgdu,
      rgduOverride: { seuilMultiple: 1.6 },
    });
    expect(recentered.rgdu.coefficient).toBe(0);
    expect(recentered.rgdu.montant).toBe(0);
  });
});
