import { useEffect, useMemo, useState } from 'react';
import { CompaniesTab } from './components/CompaniesTab';
import { GlossaryModal } from './components/GlossaryModal';
import { IndividualCurvesTab } from './components/IndividualCurvesTab';
import { MacroWaterfallTab } from './components/MacroWaterfallTab';
import { MethodologyTab } from './components/MethodologyTab';
import { RgduWindfallTab } from './components/RgduWindfallTab';
import { Sidebar } from './components/Sidebar';
import { COMPANY_ARCHETYPES, type CompanyArchetype } from './data/distributions';
import { REFORM_PRESETS } from './data/presets';
import type { MacroHouseholdMode } from './engine/aggregate';
import { NEUTRAL_REFORM } from './engine/params2026';
import type { CompanySize, HouseholdType, ReformConfig } from './engine/types';
import { buildActiveTabExport, triggerFileDownload } from './utils/exportData';
import {
  findMatchingPresetId,
  parseQueryToState,
  serializeStateToQuery,
  type ShareableSimulatorState,
  type SimulatorTabId,
} from './utils/urlState';

const TABS: Array<{ id: SimulatorTabId; label: string; shortLabel: string }> = [
  { id: 'individual', label: '1. Courbes individuelles', shortLabel: '1. Courbes' },
  { id: 'rgdu', label: '2. Focus RGDU', shortLabel: '2. RGDU' },
  { id: 'companies', label: '3. Entreprises', shortLabel: '3. Entreprises' },
  { id: 'macro', label: '4. Bilan Macro (APU)', shortLabel: '4. Macro' },
  { id: 'methodology', label: '5. Méthodologie', shortLabel: '5. Méthodo' },
];

const DEFAULT_SHAREABLE_STATE: ShareableSimulatorState = {
  tab: 'individual',
  reform: structuredClone(REFORM_PRESETS[0]!.config),
  companySize: 'under50',
  householdType: 'single',
  includeApl: false,
  macroHouseholdMode: 'weighted',
  selectedMultiple: 1.5,
};

function cloneCompanyArchetypes(): CompanyArchetype[] {
  return COMPANY_ARCHETYPES.map((a) => ({
    ...a,
    rows: a.rows.map((r) => ({ ...r })),
  }));
}

function getInitialStateFromUrl(): ShareableSimulatorState {
  if (typeof window === 'undefined') {
    return structuredClone(DEFAULT_SHAREABLE_STATE);
  }
  return parseQueryToState(window.location.search, DEFAULT_SHAREABLE_STATE);
}

export function App() {
  const initial = useMemo(() => getInitialStateFromUrl(), []);

  const [reform, setReform] = useState<ReformConfig>(() => initial.reform);
  const [activePresetId, setActivePresetId] = useState<string | null>(() =>
    findMatchingPresetId(initial.reform),
  );
  const [activeTab, setActiveTab] = useState<SimulatorTabId>(() => initial.tab);
  const [companySize, setCompanySize] = useState<CompanySize>(() => initial.companySize);
  const [householdType, setHouseholdType] = useState<HouseholdType>(() => initial.householdType);
  const [includeApl, setIncludeApl] = useState<boolean>(() => initial.includeApl);
  const [macroHouseholdMode, setMacroHouseholdMode] = useState<MacroHouseholdMode>(
    () => initial.macroHouseholdMode,
  );
  const [selectedMultiple, setSelectedMultiple] = useState<number>(() => initial.selectedMultiple);
  const [companies, setCompanies] = useState<CompanyArchetype[]>(() => cloneCompanyArchetypes());
  const [mobileMenuOpen, setMobileMenuOpen] = useState<boolean>(false);
  const [glossaryOpen, setGlossaryOpen] = useState<boolean>(false);
  const [copyStatus, setCopyStatus] = useState<'idle' | 'copied' | 'error'>('idle');

  const currentQuery = useMemo(
    () =>
      serializeStateToQuery({
        tab: activeTab,
        reform,
        companySize,
        householdType,
        includeApl,
        macroHouseholdMode,
        selectedMultiple,
      }),
    [
      activeTab,
      reform,
      companySize,
      householdType,
      includeApl,
      macroHouseholdMode,
      selectedMultiple,
    ],
  );

  // Synchronisation État -> URL (replaceState pour ne pas polluer l'historique à chaque mouvement de slider)
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const nextSearch = `?${currentQuery}`;
    if (window.location.search !== nextSearch) {
      const nextUrl = `${window.location.pathname}${nextSearch}${window.location.hash}`;
      try {
        window.history.replaceState(null, '', nextUrl);
      } catch {
        // Ignoré dans les environnements sandboxés (ex: srcdoc/file)
      }
    }
  }, [currentQuery]);

  // Synchronisation URL -> État (navigation navigateur avant/arrière)
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const handlePopState = () => {
      const parsed = parseQueryToState(window.location.search, DEFAULT_SHAREABLE_STATE);
      setActiveTab(parsed.tab);
      setReform(parsed.reform);
      setActivePresetId(findMatchingPresetId(parsed.reform));
      setCompanySize(parsed.companySize);
      setHouseholdType(parsed.householdType);
      setIncludeApl(parsed.includeApl);
      setMacroHouseholdMode(parsed.macroHouseholdMode);
      setSelectedMultiple(parsed.selectedMultiple);
    };
    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, []);

  const handleManualReformChange = (next: ReformConfig) => {
    setReform(next);
    setActivePresetId(findMatchingPresetId(next));
  };

  const handleSelectPreset = (presetId: string, config: ReformConfig) => {
    setReform(config);
    setActivePresetId(presetId);
    setMobileMenuOpen(false);
  };

  const handleReset = () => {
    setReform(structuredClone(NEUTRAL_REFORM));
    setActivePresetId(null);
  };

  const handleCopyScenarioLink = async () => {
    const shareUrl = `${window.location.origin}${window.location.pathname}?${currentQuery}`;
    try {
      if (navigator.clipboard && window.isSecureContext) {
        await navigator.clipboard.writeText(shareUrl);
      } else {
        const input = document.createElement('textarea');
        input.value = shareUrl;
        input.style.position = 'fixed';
        input.style.opacity = '0';
        document.body.appendChild(input);
        input.select();
        document.execCommand('copy');
        document.body.removeChild(input);
      }
      setCopyStatus('copied');
      window.setTimeout(() => setCopyStatus('idle'), 2200);
    } catch {
      setCopyStatus('error');
      window.setTimeout(() => setCopyStatus('idle'), 2500);
    }
  };

  const handleExport = (format: 'csv' | 'json') => {
    const payload = buildActiveTabExport({
      tab: activeTab,
      reform,
      companySize,
      householdType,
      includeApl,
      macroHouseholdMode,
      companies,
    });

    if (format === 'csv') {
      triggerFileDownload(`${payload.filenameBase}.csv`, payload.csv, 'text/csv;charset=utf-8');
    } else {
      triggerFileDownload(
        `${payload.filenameBase}.json`,
        payload.json,
        'application/json;charset=utf-8',
      );
    }
  };

  return (
    <div className="flex min-h-screen bg-slate-50 text-slate-900">
      {/* Barre latérale fixe (desktop) */}
      <div className="hidden w-80 shrink-0 lg:sticky lg:top-0 lg:block lg:h-screen">
        <Sidebar
          reform={reform}
          activePresetId={activePresetId}
          onChangeReform={handleManualReformChange}
          onSelectPreset={handleSelectPreset}
          onReset={handleReset}
          onOpenGlossary={() => setGlossaryOpen(true)}
        />
      </div>

      {/* Tiroir mobile */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-40 flex lg:hidden">
          <div className="w-80 max-w-[88vw] bg-white shadow-xl">
            <Sidebar
              reform={reform}
              activePresetId={activePresetId}
              onChangeReform={handleManualReformChange}
              onSelectPreset={handleSelectPreset}
              onReset={handleReset}
              onOpenGlossary={() => {
                setMobileMenuOpen(false);
                setGlossaryOpen(true);
              }}
            />
          </div>
          <button
            type="button"
            className="flex-1 bg-slate-900/40"
            onClick={() => setMobileMenuOpen(false)}
            aria-label="Fermer les paramètres"
          />
        </div>
      )}

      {/* Zone principale */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* Barre d'onglets + actions Partage / Export */}
        <header className="sticky top-0 z-30 border-b border-slate-200 bg-white/95 backdrop-blur-xs">
          <div className="flex flex-col gap-2 px-3 py-2.5 sm:px-4 lg:px-8 xl:flex-row xl:items-center xl:justify-between">
            {/* Actions (Paramètres sur mobile + Lien / CSV / JSON) : ligne 1 sur mobile, droite sur xl+ */}
            <div className="flex items-center justify-between gap-2 xl:order-2 xl:shrink-0">
              <button
                type="button"
                onClick={() => setMobileMenuOpen(true)}
                className="inline-flex shrink-0 items-center gap-1.5 rounded-lg border border-slate-300 bg-slate-50 px-2.5 py-1.5 text-xs font-semibold text-slate-800 transition hover:bg-slate-100 lg:hidden"
              >
                <span aria-hidden="true">☰</span>
                <span>Paramètres</span>
              </button>

              <div className="ml-auto flex shrink-0 items-center gap-1.5">
                <button
                  type="button"
                  onClick={handleCopyScenarioLink}
                  className={`whitespace-nowrap rounded-lg border px-2.5 py-1.5 text-xs font-medium transition ${
                    copyStatus === 'copied'
                      ? 'border-emerald-600 bg-emerald-50 text-emerald-700'
                      : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50 hover:text-slate-900'
                  }`}
                  title="Copier l’URL contenant tous les paramètres de la réforme active"
                >
                  {copyStatus === 'copied' ? (
                    'Lien copié ✓'
                  ) : copyStatus === 'error' ? (
                    'Échec copie'
                  ) : (
                    <>
                      <span className="sm:hidden">Lien</span>
                      <span className="hidden sm:inline">Copier le lien du scénario</span>
                    </>
                  )}
                </button>

                <div className="flex items-center overflow-hidden rounded-lg border border-slate-200 bg-white text-xs">
                  <button
                    type="button"
                    onClick={() => handleExport('csv')}
                    className="px-2.5 py-1.5 font-medium text-slate-700 transition hover:bg-slate-50 hover:text-slate-900"
                    title="Exporter les résultats de l’onglet actif en CSV (compatible Excel)"
                  >
                    CSV
                  </button>
                  <span className="h-4 w-px bg-slate-200" />
                  <button
                    type="button"
                    onClick={() => handleExport('json')}
                    className="px-2.5 py-1.5 font-medium text-slate-700 transition hover:bg-slate-50 hover:text-slate-900"
                    title="Exporter les résultats de l’onglet actif en JSON"
                  >
                    JSON
                  </button>
                </div>
              </div>
            </div>

            {/* Barre d'onglets : pleine largeur dédiée sur mobile/tablette, alignée à gauche sur xl+ */}
            <nav
              className="flex w-full flex-wrap items-center gap-1.5 border-t border-slate-100 pt-2 sm:flex-nowrap sm:gap-1 sm:overflow-x-auto sm:whitespace-nowrap xl:order-1 xl:w-auto xl:min-w-0 xl:flex-1 xl:border-t-0 xl:pt-0"
              aria-label="Onglets"
            >
              {TABS.map((tab) => {
                const isActive = activeTab === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setActiveTab(tab.id)}
                    className={`shrink-0 rounded-lg px-2.5 py-1.5 text-xs font-semibold transition sm:px-3 sm:py-2 ${
                      isActive
                        ? 'bg-slate-900 text-white'
                        : 'bg-slate-100/80 text-slate-700 hover:bg-slate-100 hover:text-slate-900 sm:bg-transparent sm:text-slate-600'
                    }`}
                  >
                    <span className="sm:hidden">{tab.shortLabel}</span>
                    <span className="hidden sm:inline">{tab.label}</span>
                  </button>
                );
              })}
            </nav>
          </div>
        </header>

        <main className="mx-auto w-full max-w-5xl flex-1 px-4 py-6 lg:px-8">
          {activeTab === 'individual' && (
            <IndividualCurvesTab
              reform={reform}
              companySize={companySize}
              onChangeCompanySize={setCompanySize}
              householdType={householdType}
              onChangeHouseholdType={setHouseholdType}
              includeApl={includeApl}
              onChangeIncludeApl={setIncludeApl}
              selectedMultiple={selectedMultiple}
              onChangeSelectedMultiple={setSelectedMultiple}
            />
          )}

          {activeTab === 'rgdu' && (
            <RgduWindfallTab
              reform={reform}
              companySize={companySize}
              onChangeCompanySize={setCompanySize}
            />
          )}

          {activeTab === 'companies' && (
            <CompaniesTab
              reform={reform}
              companies={companies}
              onChangeCompanies={setCompanies}
              onResetAllCompanies={() => setCompanies(cloneCompanyArchetypes())}
            />
          )}

          {activeTab === 'macro' && (
            <MacroWaterfallTab
              reform={reform}
              householdMode={macroHouseholdMode}
              onChangeHouseholdMode={setMacroHouseholdMode}
              includeApl={includeApl}
              onChangeIncludeApl={setIncludeApl}
              onOpenMethodology={() => {
                setActiveTab('methodology');
                window.scrollTo({ top: 0, behavior: 'smooth' });
              }}
            />
          )}

          {activeTab === 'methodology' && (
            <MethodologyTab
              onNavigateTab={(tab) => {
                setActiveTab(tab);
                window.scrollTo({ top: 0, behavior: 'smooth' });
              }}
              onOpenGlossary={() => setGlossaryOpen(true)}
            />
          )}
        </main>
      </div>

      <GlossaryModal open={glossaryOpen} onClose={() => setGlossaryOpen(false)} />
    </div>
  );
}
