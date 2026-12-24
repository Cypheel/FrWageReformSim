import { REFORM_PRESETS } from '../data/presets';
import type { MacroHouseholdMode } from '../engine/aggregate';
import { NEUTRAL_REFORM, PARAMS_2026 } from '../engine/params2026';
import type {
  CompanySize,
  HouseholdType,
  ReformConfig,
  RgduIndexationMode,
  RgduOverride,
  SpilloverMode,
} from '../engine/types';

export type SimulatorTabId = 'individual' | 'rgdu' | 'companies' | 'macro' | 'methodology';

export interface ShareableSimulatorState {
  tab: SimulatorTabId;
  reform: ReformConfig;
  companySize: CompanySize;
  householdType: HouseholdType;
  includeApl: boolean;
  macroHouseholdMode: MacroHouseholdMode;
  selectedMultiple: number;
}

const VALID_TABS = new Set<SimulatorTabId>([
  'individual',
  'rgdu',
  'companies',
  'macro',
  'methodology',
]);
const VALID_INDEXATION = new Set<RgduIndexationMode>(['frozen', 'proportional', 'aligned']);
const VALID_SPILLOVER = new Set<SpilloverMode>(['none', 'linear_decay', 'proportional']);
const VALID_COMPANY_SIZE = new Set<CompanySize>(['under50', 'over50']);
const VALID_HOUSEHOLD = new Set<HouseholdType>([
  'single',
  'couple_dual',
  'single_parent_1',
  'couple_2_children',
]);
const VALID_MACRO_HH = new Set<MacroHouseholdMode>([
  'weighted',
  'single',
  'couple_biactive',
  'single_parent_1child',
  'couple_2children',
]);

function clamp(val: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, val));
}

function parseFinite(raw: string | null): number | null {
  if (raw === null || raw.trim() === '') return null;
  const n = Number(raw);
  return Number.isFinite(n) ? n : null;
}

function cleanRgduOverride(ov?: RgduOverride): RgduOverride | undefined {
  if (!ov) return undefined;
  const base = PARAMS_2026.rgdu;
  const cleaned: RgduOverride = {};

  if (ov.enabled !== undefined && ov.enabled !== base.enabled) {
    cleaned.enabled = ov.enabled;
  }
  if (ov.seuilMultiple !== undefined && Math.abs(ov.seuilMultiple - base.seuilMultiple) > 1e-4) {
    cleaned.seuilMultiple = Math.round(ov.seuilMultiple * 100) / 100;
  }
  if (ov.exponentP !== undefined && Math.abs(ov.exponentP - base.exponentP) > 1e-4) {
    cleaned.exponentP = Math.round(ov.exponentP * 100) / 100;
  }
  if (ov.tMin !== undefined && Math.abs(ov.tMin - base.tMin) > 1e-5) {
    cleaned.tMin = Math.round(ov.tMin * 10000) / 10000;
  }
  if (ov.tDeltaUnder50 !== undefined && Math.abs(ov.tDeltaUnder50 - base.tDeltaUnder50) > 1e-5) {
    cleaned.tDeltaUnder50 = Math.round(ov.tDeltaUnder50 * 10000) / 10000;
  }
  if (ov.tDeltaOver50 !== undefined && Math.abs(ov.tDeltaOver50 - base.tDeltaOver50) > 1e-5) {
    cleaned.tDeltaOver50 = Math.round(ov.tDeltaOver50 * 10000) / 10000;
  }

  return Object.keys(cleaned).length > 0 ? cleaned : undefined;
}

/**
 * Retourne l'identifiant du preset correspondant exactement à une ReformConfig, ou null.
 */
export function findMatchingPresetId(reform: ReformConfig): string | null {
  const ov = cleanRgduOverride(reform.rgduOverride);
  for (const preset of REFORM_PRESETS) {
    const pc = preset.config;
    const pOv = cleanRgduOverride(pc.rgduOverride);
    const sameBasic =
      Math.abs(reform.newSmicMensuel - pc.newSmicMensuel) < 0.02 &&
      reform.rgduIndexationMode === pc.rgduIndexationMode &&
      reform.spilloverMode === pc.spilloverMode &&
      reform.includeVatFeedback === pc.includeVatFeedback &&
      reform.includeCitFeedback === pc.includeCitFeedback &&
      reform.highWageSurchargeEnabled === pc.highWageSurchargeEnabled;

    if (!sameBasic) continue;

    if (
      reform.highWageSurchargeEnabled &&
      (Math.abs(reform.highWageSurchargeThresholdSmic - pc.highWageSurchargeThresholdSmic) > 1e-3 ||
        Math.abs(reform.highWageSurchargeRate - pc.highWageSurchargeRate) > 1e-4)
    ) {
      continue;
    }

    if (
      reform.spilloverMode === 'linear_decay' &&
      (Math.abs(reform.spilloverCapSmic - pc.spilloverCapSmic) > 1e-3 ||
        Math.abs(reform.spilloverTransmissionRate - pc.spilloverTransmissionRate) > 1e-3)
    ) {
      continue;
    }

    if (JSON.stringify(ov ?? {}) === JSON.stringify(pOv ?? {})) {
      return preset.id;
    }
  }
  return null;
}

/**
 * Sérialise l'état complet du simulateur en chaîne de query params compacte et lisible.
 */
export function serializeStateToQuery(state: ShareableSimulatorState): string {
  const params = new URLSearchParams();
  const r = state.reform;

  params.set('tab', state.tab);
  params.set('smic', r.newSmicMensuel.toFixed(2));
  params.set('idx', r.rgduIndexationMode);
  params.set('sp', r.spilloverMode);

  if (r.spilloverMode === 'linear_decay') {
    params.set('spCap', r.spilloverCapSmic.toFixed(2));
    params.set('spRate', r.spilloverTransmissionRate.toFixed(2));
  }

  const ov = cleanRgduOverride(r.rgduOverride);
  if (ov) {
    if (ov.enabled === false) params.set('rgEn', '0');
    if (ov.seuilMultiple !== undefined) params.set('rgSeuil', ov.seuilMultiple.toFixed(2));
    if (ov.exponentP !== undefined) params.set('rgP', ov.exponentP.toFixed(2));
    if (ov.tMin !== undefined) params.set('rgTmin', ov.tMin.toFixed(4));
  }

  if (r.highWageSurchargeEnabled) {
    params.set('hsEn', '1');
    params.set('hsSeuil', r.highWageSurchargeThresholdSmic.toFixed(1));
    params.set('hsRate', r.highWageSurchargeRate.toFixed(4));
  }

  if (r.includeVatFeedback) params.set('vat', '1');
  if (r.includeCitFeedback) params.set('cit', '1');

  if (state.companySize !== 'under50') params.set('size', state.companySize);
  if (state.householdType !== 'single') params.set('hh', state.householdType);
  if (state.includeApl) params.set('apl', '1');
  if (state.macroHouseholdMode !== 'weighted') params.set('mhh', state.macroHouseholdMode);
  if (Math.abs(state.selectedMultiple - 1.5) > 0.005) {
    params.set('sel', state.selectedMultiple.toFixed(2));
  }

  return params.toString();
}

/**
 * Parse une query string (`?smic=...` ou `smic=...`) en état validé.
 * Si aucun paramètre de réforme n'est présent, retourne `defaultState`.
 */
export function parseQueryToState(
  search: string,
  defaultState: ShareableSimulatorState,
): ShareableSimulatorState {
  const params = new URLSearchParams(search.startsWith('?') ? search.slice(1) : search);
  const hasAnyParam = Array.from(params.keys()).length > 0;
  if (!hasAnyParam) {
    return structuredClone(defaultState);
  }

  const hasReformParam =
    params.has('smic') ||
    params.has('idx') ||
    params.has('sp') ||
    params.has('rgEn') ||
    params.has('rgSeuil') ||
    params.has('rgP') ||
    params.has('rgTmin') ||
    params.has('hsEn') ||
    params.has('hsSeuil') ||
    params.has('hsRate') ||
    params.has('vat') ||
    params.has('cit');

  const baseReform: ReformConfig = hasReformParam
    ? structuredClone(NEUTRAL_REFORM)
    : structuredClone(defaultState.reform);

  const minSmic = Math.round(PARAMS_2026.smicMensuelActuel * 0.9 * 100) / 100;
  const maxSmic = Math.round(PARAMS_2026.smicMensuelActuel * 1.3 * 100) / 100;

  const smicNum = parseFinite(params.get('smic'));
  if (smicNum !== null) {
    baseReform.newSmicMensuel = Math.round(clamp(smicNum, minSmic, maxSmic) * 100) / 100;
  }

  const idxRaw = params.get('idx') as RgduIndexationMode | null;
  if (idxRaw && VALID_INDEXATION.has(idxRaw)) {
    baseReform.rgduIndexationMode = idxRaw;
  }

  const spRaw = params.get('sp') as SpilloverMode | null;
  if (spRaw && VALID_SPILLOVER.has(spRaw)) {
    baseReform.spilloverMode = spRaw;
  }

  const spCapNum = parseFinite(params.get('spCap'));
  if (spCapNum !== null) {
    baseReform.spilloverCapSmic = Math.round(clamp(spCapNum, 1.2, 3.0) * 100) / 100;
  }

  const spRateNum = parseFinite(params.get('spRate'));
  if (spRateNum !== null) {
    baseReform.spilloverTransmissionRate = Math.round(clamp(spRateNum, 0, 1) * 100) / 100;
  }

  const ov: RgduOverride = {};
  if (params.get('rgEn') === '0') ov.enabled = false;
  const rgSeuil = parseFinite(params.get('rgSeuil'));
  if (rgSeuil !== null) ov.seuilMultiple = Math.round(clamp(rgSeuil, 1.4, 3.5) * 100) / 100;
  const rgP = parseFinite(params.get('rgP'));
  if (rgP !== null) ov.exponentP = Math.round(clamp(rgP, 0.5, 3.0) * 100) / 100;
  const rgTmin = parseFinite(params.get('rgTmin'));
  if (rgTmin !== null) ov.tMin = Math.round(clamp(rgTmin, 0, 0.05) * 10000) / 10000;

  baseReform.rgduOverride = cleanRgduOverride(ov);

  if (params.has('hsEn')) {
    baseReform.highWageSurchargeEnabled = params.get('hsEn') === '1';
  }
  const hsSeuil = parseFinite(params.get('hsSeuil'));
  if (hsSeuil !== null) {
    baseReform.highWageSurchargeThresholdSmic = Math.round(clamp(hsSeuil, 1.5, 4.0) * 10) / 10;
  }
  const hsRate = parseFinite(params.get('hsRate'));
  if (hsRate !== null) {
    baseReform.highWageSurchargeRate = Math.round(clamp(hsRate, 0, 0.3) * 10000) / 10000;
  }

  if (params.has('vat')) {
    baseReform.includeVatFeedback = params.get('vat') === '1';
  }
  if (params.has('cit')) {
    baseReform.includeCitFeedback = params.get('cit') === '1';
  }

  const tabRaw = params.get('tab') as SimulatorTabId | null;
  const tab = tabRaw && VALID_TABS.has(tabRaw) ? tabRaw : defaultState.tab;

  const sizeRaw = params.get('size') as CompanySize | null;
  const companySize =
    sizeRaw && VALID_COMPANY_SIZE.has(sizeRaw) ? sizeRaw : defaultState.companySize;

  const hhRaw = params.get('hh') as HouseholdType | null;
  const householdType =
    hhRaw && VALID_HOUSEHOLD.has(hhRaw) ? hhRaw : defaultState.householdType;

  const includeApl = params.has('apl') ? params.get('apl') === '1' : defaultState.includeApl;

  const mhhRaw = params.get('mhh') as MacroHouseholdMode | null;
  const macroHouseholdMode =
    mhhRaw && VALID_MACRO_HH.has(mhhRaw) ? mhhRaw : defaultState.macroHouseholdMode;

  const selNum = parseFinite(params.get('sel'));
  const selectedMultiple =
    selNum !== null ? Math.round(clamp(selNum, 1.0, 5.0) * 100) / 100 : defaultState.selectedMultiple;

  return {
    tab,
    reform: baseReform,
    companySize,
    householdType,
    includeApl,
    macroHouseholdMode,
    selectedMultiple,
  };
}
