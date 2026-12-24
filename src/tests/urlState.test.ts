import { describe, expect, it } from 'vitest';
import { COMPANY_ARCHETYPES } from '../data/distributions';
import { REFORM_PRESETS } from '../data/presets';
import { PARAMS_2026 } from '../engine/params2026';
import { buildActiveTabExport } from '../utils/exportData';
import {
  findMatchingPresetId,
  parseQueryToState,
  serializeStateToQuery,
  type ShareableSimulatorState,
  type SimulatorTabId,
} from '../utils/urlState';

describe('Synchronisation URL bidirectionnelle (urlState.ts)', () => {
  const defaultState: ShareableSimulatorState = {
    tab: 'individual',
    reform: structuredClone(REFORM_PRESETS[0]!.config),
    companySize: 'under50',
    householdType: 'single',
    includeApl: false,
    macroHouseholdMode: 'weighted',
    selectedMultiple: 1.5,
  };

  it('Round-trip exact pour les 5 presets préconfigurés et détection automatique du preset', () => {
    for (const preset of REFORM_PRESETS) {
      const state: ShareableSimulatorState = {
        ...defaultState,
        tab: 'macro',
        reform: structuredClone(preset.config),
      };
      const query = serializeStateToQuery(state);
      const parsed = parseQueryToState(`?${query}`, defaultState);

      expect(parsed.tab).toBe('macro');
      expect(parsed.reform.newSmicMensuel).toBeCloseTo(preset.config.newSmicMensuel, 2);
      expect(parsed.reform.rgduIndexationMode).toBe(preset.config.rgduIndexationMode);
      expect(parsed.reform.spilloverMode).toBe(preset.config.spilloverMode);
      expect(findMatchingPresetId(parsed.reform)).toBe(preset.id);
    }
  });

  it('Sérialise et restaure les paramètres avancés RGDU, effets induits TVA/IS, APL et contexte foyer', () => {
    const custom: ShareableSimulatorState = {
      tab: 'rgdu',
      reform: {
        newSmicMensuel: 2050.5,
        rgduIndexationMode: 'proportional',
        rgduOverride: {
          enabled: true,
          seuilMultiple: 2.2,
          exponentP: 2.1,
          tMin: 0.015,
        },
        spilloverMode: 'linear_decay',
        spilloverCapSmic: 2.4,
        spilloverTransmissionRate: 0.75,
        includeVatFeedback: true,
        includeCitFeedback: true,
        highWageSurchargeEnabled: true,
        highWageSurchargeThresholdSmic: 2.7,
        highWageSurchargeRate: 0.125,
      },
      companySize: 'over50',
      householdType: 'couple_2_children',
      includeApl: true,
      macroHouseholdMode: 'couple_biactive',
      selectedMultiple: 2.88,
    };

    const query = serializeStateToQuery(custom);
    const parsed = parseQueryToState(query, defaultState);

    expect(parsed.tab).toBe('rgdu');
    expect(parsed.reform.newSmicMensuel).toBe(2050.5);
    expect(parsed.reform.rgduIndexationMode).toBe('proportional');
    expect(parsed.reform.spilloverMode).toBe('linear_decay');
    expect(parsed.reform.spilloverCapSmic).toBe(2.4);
    expect(parsed.reform.spilloverTransmissionRate).toBe(0.75);
    expect(parsed.reform.rgduOverride?.seuilMultiple).toBe(2.2);
    expect(parsed.reform.rgduOverride?.exponentP).toBe(2.1);
    expect(parsed.reform.rgduOverride?.tMin).toBe(0.015);
    expect(parsed.reform.includeVatFeedback).toBe(true);
    expect(parsed.reform.includeCitFeedback).toBe(true);
    expect(parsed.reform.highWageSurchargeEnabled).toBe(true);
    expect(parsed.reform.highWageSurchargeThresholdSmic).toBe(2.7);
    expect(parsed.reform.highWageSurchargeRate).toBe(0.125);
    expect(parsed.companySize).toBe('over50');
    expect(parsed.householdType).toBe('couple_2_children');
    expect(parsed.includeApl).toBe(true);
    expect(parsed.macroHouseholdMode).toBe('couple_biactive');
    expect(parsed.selectedMultiple).toBe(2.88);
    expect(findMatchingPresetId(parsed.reform)).toBe(null);
  });

  it('Gère la suppression complète de la RGDU et borne les valeurs hors limites ou invalides', () => {
    const parsed = parseQueryToState(
      '?tab=invalid&smic=99999&idx=bogus&rgEn=0&rgSeuil=0.2&sel=99',
      defaultState,
    );
    expect(parsed.tab).toBe(defaultState.tab);
    expect(parsed.reform.newSmicMensuel).toBeCloseTo(PARAMS_2026.smicMensuelActuel * 1.3, 1);
    expect(parsed.reform.rgduOverride?.enabled).toBe(false);
    expect(parsed.reform.rgduOverride?.seuilMultiple).toBe(1.4);
    expect(parsed.selectedMultiple).toBe(5.0);
  });

  it('Restaure correctement l’onglet 5 Méthodologie via URL', () => {
    const state: ShareableSimulatorState = {
      ...defaultState,
      tab: 'methodology',
    };
    const query = serializeStateToQuery(state);
    const parsed = parseQueryToState(`?${query}`, defaultState);
    expect(parsed.tab).toBe('methodology');
  });

  it('Retourne l’état par défaut quand la query string est vide', () => {
    const parsed = parseQueryToState('', defaultState);
    expect(parsed).toEqual(defaultState);
  });
});

describe('Export CSV et JSON de l’onglet actif (exportData.ts)', () => {
  const tabs: SimulatorTabId[] = ['individual', 'rgdu', 'companies', 'macro', 'methodology'];

  for (const tab of tabs) {
    it(`Génère un export CSV (UTF-8 BOM, séparateur ;) et JSON valide pour l’onglet "${tab}"`, () => {
      const payload = buildActiveTabExport({
        tab,
        reform: REFORM_PRESETS[0]!.config,
        companySize: 'under50',
        householdType: 'single',
        includeApl: false,
        macroHouseholdMode: 'weighted',
        companies: COMPANY_ARCHETYPES.map((c) => ({ ...c, rows: c.rows.map((r) => ({ ...r })) })),
      });

      expect(payload.csv.startsWith('\uFEFF')).toBe(true);
      const lines = payload.csv.trim().split('\n');
      expect(lines.length).toBeGreaterThan(5);
      expect(lines[0]!.includes(';')).toBe(true);

      const parsedJson = JSON.parse(payload.json);
      expect(parsedJson.tab).toBe(tab);
      expect(parsedJson.legislation).toBe('France 2026');
    });
  }
});
