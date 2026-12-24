import { useState } from 'react';
import { REFORM_PRESETS } from '../data/presets';
import { NEUTRAL_REFORM, PARAMS_2026 } from '../engine/params2026';
import { resolveRgduParams } from '../engine/payroll';
import { resolveReformRgduSmicRef } from '../engine/simulator';
import type { ReformConfig, RgduIndexationMode, SpilloverMode } from '../engine/types';
import { formatEur, formatSignedPct } from '../utils/format';
import { GlossaryTerm } from './GlossaryTerm';

interface SidebarProps {
  reform: ReformConfig;
  activePresetId: string | null;
  onChangeReform: (next: ReformConfig) => void;
  onSelectPreset: (presetId: string, config: ReformConfig) => void;
  onReset: () => void;
  onOpenGlossary: () => void;
}

const INDEXATION_MODES: Array<{
  value: RgduIndexationMode;
  label: string;
  hint: string;
}> = [
  { value: 'frozen', label: 'Gelée', hint: 'Ancre figée janv. 2026' },
  { value: 'proportional', label: 'Prop.', hint: '× variation % SMIC' },
  { value: 'aligned', label: 'Alignée', hint: 'Rattrapage gel inclus' },
];

const SPILLOVER_MODES: Array<{ value: SpilloverMode; label: string }> = [
  { value: 'none', label: 'Tassement' },
  { value: 'linear_decay', label: 'Dégressive' },
  { value: 'proportional', label: 'Indexation' },
];

export function Sidebar({
  reform,
  activePresetId,
  onChangeReform,
  onSelectPreset,
  onReset,
  onOpenGlossary,
}: SidebarProps) {
  const [showAdvancedRgdu, setShowAdvancedRgdu] = useState(false);
  const [showHighWageSurcharge, setShowHighWageSurcharge] = useState(
    () => reform.highWageSurchargeEnabled,
  );

  const baseSmicMensuel = PARAMS_2026.smicMensuelActuel;
  const smicVarPct = (reform.newSmicMensuel - baseSmicMensuel) / baseSmicMensuel;
  const resolvedRgdu = resolveRgduParams(PARAMS_2026.rgdu, reform.rgduOverride);
  const reformRgduAnchor = resolveReformRgduSmicRef(reform, PARAMS_2026);
  const surchargeThresholdMensuel = reform.highWageSurchargeThresholdSmic * baseSmicMensuel;

  const updateRgduOverride = (patch: NonNullable<ReformConfig['rgduOverride']>) => {
    onChangeReform({
      ...reform,
      rgduOverride: {
        ...reform.rgduOverride,
        ...patch,
      },
    });
  };

  return (
    <aside className="flex h-full flex-col border-r border-slate-200 bg-white">
      <div className="border-b border-slate-200 px-5 py-4">
        <div className="flex items-start justify-between gap-2">
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
              France · Législation 2026
            </p>
            <h1 className="mt-0.5 text-base font-bold tracking-tight text-slate-900">
              Simulateur SMIC &amp; RGDU
            </h1>
          </div>
          <div className="flex shrink-0 items-center gap-1.5">
            <button
              type="button"
              onClick={onOpenGlossary}
              className="whitespace-nowrap rounded-md border border-slate-200 px-2 py-1 text-xs font-medium text-slate-600 transition hover:bg-slate-50 hover:text-slate-900"
              title="Ouvrir le glossaire des notions économiques et fiscales"
            >
              ? Glossaire
            </button>
            <button
              type="button"
              onClick={onReset}
              className="whitespace-nowrap rounded-md border border-slate-200 px-2 py-1 text-xs font-medium text-slate-600 transition hover:bg-slate-50 hover:text-slate-900"
              title="Revenir à la législation 2026 sans réforme"
            >
              Réinit.
            </button>
          </div>
        </div>
      </div>

      <div className="flex-1 space-y-6 overflow-y-auto px-5 py-5">
        {/* Presets en 1 clic */}
        <section>
          <h2 className="mb-2.5 text-xs font-semibold uppercase tracking-wider text-slate-500">
            Scénarios préconfigurés
          </h2>
          <div className="grid grid-cols-1 gap-2">
            {REFORM_PRESETS.map((preset) => {
              const isActive = activePresetId === preset.id;
              return (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() => {
                    onSelectPreset(preset.id, structuredClone(preset.config));
                    if (preset.config.highWageSurchargeEnabled) {
                      setShowHighWageSurcharge(true);
                    }
                  }}
                  className={`rounded-lg border px-3 py-2.5 text-left transition ${
                    isActive
                      ? 'border-blue-600 bg-blue-50/70 ring-1 ring-blue-600/20'
                      : 'border-slate-200 bg-white hover:border-slate-300 hover:bg-slate-50'
                  }`}
                >
                  <div
                    className={`text-xs font-semibold ${
                      isActive ? 'text-blue-900' : 'text-slate-800'
                    }`}
                  >
                    {preset.shortLabel}
                  </div>
                  <p className="mt-0.5 text-[11px] leading-snug text-slate-500">
                    {preset.description}
                  </p>
                </button>
              );
            })}
          </div>
        </section>

        {/* Paramètre SMIC */}
        <section className="space-y-2.5 border-t border-slate-100 pt-5">
          <div className="flex items-baseline justify-between gap-2">
            <label htmlFor="smic-slider" className="text-xs font-semibold text-slate-800">
              SMIC mensuel brut cible
            </label>
            <div className="shrink-0 whitespace-nowrap text-right font-mono text-xs tabular-nums">
              <span className="font-semibold text-slate-900">
                {formatEur(reform.newSmicMensuel, 2)}
              </span>
              <span
                className={`ml-1.5 inline-block whitespace-nowrap font-semibold ${
                  smicVarPct > 0.0005
                    ? 'text-blue-700'
                    : smicVarPct < -0.0005
                      ? 'text-rose-700'
                      : 'text-slate-500'
                }`}
              >
                ({formatSignedPct(smicVarPct, 1)})
              </span>
            </div>
          </div>

          <input
            id="smic-slider"
            type="range"
            min={-10}
            max={30}
            step={0.5}
            value={Math.round(smicVarPct * 1000) / 10}
            onChange={(e) => {
              const pct = Number(e.target.value) / 100;
              const nextSmic = Math.round(baseSmicMensuel * (1 + pct) * 100) / 100;
              onChangeReform({ ...reform, newSmicMensuel: nextSmic });
            }}
            className="w-full accent-blue-700"
          />
          <div className="flex justify-between text-[11px] text-slate-400 tabular-nums">
            <span>−10 %</span>
            <span>Actuel : {formatEur(baseSmicMensuel, 2)}</span>
            <span>+30 %</span>
          </div>
        </section>

        {/* Indexation RGDU (3 modes) */}
        <section className="space-y-2.5 border-t border-slate-100 pt-5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-800">
              Indexation de l’<GlossaryTerm id="ancre_rgdu">ancre RGDU</GlossaryTerm>
            </span>
          </div>
          <div className="grid grid-cols-3 gap-1 rounded-lg bg-slate-100 p-1">
            {INDEXATION_MODES.map((mode) => {
              const active = reform.rgduIndexationMode === mode.value;
              return (
                <button
                  key={mode.value}
                  type="button"
                  onClick={() => onChangeReform({ ...reform, rgduIndexationMode: mode.value })}
                  className={`rounded-md px-2 py-1.5 text-center text-xs font-medium transition ${
                    active
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                  title={mode.hint}
                >
                  {mode.label}
                </button>
              );
            })}
          </div>
          <div className="flex items-center justify-between rounded-md bg-slate-50 px-2.5 py-1.5 text-[11px] text-slate-600">
            <span>Ancre RGDU réforme :</span>
            <span className="font-mono font-semibold tabular-nums text-slate-900">
              {formatEur(reformRgduAnchor, 0)}/an ({formatEur(reformRgduAnchor / 12, 0)}/m)
            </span>
          </div>
        </section>

        {/* Diffusion salariale (Spillover) */}
        <section className="space-y-3 border-t border-slate-100 pt-5">
          <span className="block text-xs font-semibold text-slate-800">
            <GlossaryTerm id="spillover">Diffusion salariale (Spillover)</GlossaryTerm>
          </span>
          <div className="grid grid-cols-3 gap-1 rounded-lg bg-slate-100 p-1">
            {SPILLOVER_MODES.map((m) => {
              const active = reform.spilloverMode === m.value;
              return (
                <button
                  key={m.value}
                  type="button"
                  onClick={() => onChangeReform({ ...reform, spilloverMode: m.value })}
                  className={`rounded-md px-2 py-1.5 text-center text-xs font-medium transition ${
                    active
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {m.label}
                </button>
              );
            })}
          </div>

          {reform.spilloverMode === 'linear_decay' && (
            <div className="space-y-3 rounded-lg border border-slate-200/80 bg-slate-50/70 p-3">
              <div>
                <div className="mb-1 flex justify-between text-[11px]">
                  <label htmlFor="spillover-cap" className="font-medium text-slate-700">
                    Plafond de diffusion
                  </label>
                  <span className="font-mono font-semibold tabular-nums text-slate-900">
                    {reform.spilloverCapSmic.toFixed(1).replace('.', ',')} SMIC
                  </span>
                </div>
                <input
                  id="spillover-cap"
                  type="range"
                  min={1.2}
                  max={3.0}
                  step={0.1}
                  value={reform.spilloverCapSmic}
                  onChange={(e) =>
                    onChangeReform({ ...reform, spilloverCapSmic: Number(e.target.value) })
                  }
                  className="w-full accent-blue-700"
                />
              </div>

              <div>
                <div className="mb-1 flex justify-between text-[11px]">
                  <label htmlFor="spillover-rate" className="font-medium text-slate-700">
                    Taux de transmission initial
                  </label>
                  <span className="font-mono font-semibold tabular-nums text-slate-900">
                    {Math.round(reform.spilloverTransmissionRate * 100)} %
                  </span>
                </div>
                <input
                  id="spillover-rate"
                  type="range"
                  min={0}
                  max={100}
                  step={5}
                  value={Math.round(reform.spilloverTransmissionRate * 100)}
                  onChange={(e) =>
                    onChangeReform({
                      ...reform,
                      spilloverTransmissionRate: Number(e.target.value) / 100,
                    })
                  }
                  className="w-full accent-blue-700"
                />
              </div>
            </div>
          )}
        </section>

        {/* Paramètres structurels RGDU */}
        <section className="border-t border-slate-100 pt-5">
          <button
            type="button"
            onClick={() => setShowAdvancedRgdu((v) => !v)}
            className="flex w-full items-center justify-between text-xs font-semibold text-slate-800 hover:text-blue-700"
          >
            <span>
              Paramètres structurels <GlossaryTerm id="rgdu">RGDU</GlossaryTerm>
            </span>
            <span className="font-mono text-slate-400">{showAdvancedRgdu ? '−' : '+'}</span>
          </button>

          {showAdvancedRgdu && (
            <div className="mt-3 space-y-3 rounded-lg border border-slate-200/80 bg-slate-50/70 p-3">
              <label className="flex cursor-pointer items-center justify-between text-xs text-slate-700">
                <span>Maintenir la RGDU active</span>
                <input
                  type="checkbox"
                  checked={resolvedRgdu.enabled}
                  onChange={(e) => updateRgduOverride({ enabled: e.target.checked })}
                  className="h-4 w-4 rounded accent-blue-700"
                />
              </label>

              {resolvedRgdu.enabled && (
                <>
                  <div>
                    <div className="mb-1 flex justify-between text-[11px]">
                      <label htmlFor="rgdu-seuil" className="font-medium text-slate-700">
                        Seuil de sortie (multiple SMIC)
                      </label>
                      <span className="font-mono font-semibold tabular-nums text-slate-900">
                        {resolvedRgdu.seuilMultiple.toFixed(1).replace('.', ',')} SMIC
                      </span>
                    </div>
                    <input
                      id="rgdu-seuil"
                      type="range"
                      min={1.4}
                      max={3.5}
                      step={0.1}
                      value={resolvedRgdu.seuilMultiple}
                      onChange={(e) =>
                        updateRgduOverride({ seuilMultiple: Number(e.target.value) })
                      }
                      className="w-full accent-blue-700"
                    />
                  </div>

                  <div>
                    <div className="mb-1 flex justify-between text-[11px]">
                      <label htmlFor="rgdu-p" className="font-medium text-slate-700">
                        <GlossaryTerm id="exposant_p">Exposant de convexité P</GlossaryTerm>
                      </label>
                      <span className="font-mono font-semibold tabular-nums text-slate-900">
                        {resolvedRgdu.exponentP.toFixed(2).replace('.', ',')}
                      </span>
                    </div>
                    <input
                      id="rgdu-p"
                      type="range"
                      min={0.5}
                      max={3.0}
                      step={0.05}
                      value={resolvedRgdu.exponentP}
                      onChange={(e) => updateRgduOverride({ exponentP: Number(e.target.value) })}
                      className="w-full accent-blue-700"
                    />
                  </div>

                  <div>
                    <div className="mb-1 flex justify-between text-[11px]">
                      <label htmlFor="rgdu-tmin" className="font-medium text-slate-700">
                        <GlossaryTerm id="t_min">Plancher T_min</GlossaryTerm> (marche)
                      </label>
                      <span className="font-mono font-semibold tabular-nums text-slate-900">
                        {(resolvedRgdu.tMin * 100).toFixed(1).replace('.', ',')} %
                      </span>
                    </div>
                    <input
                      id="rgdu-tmin"
                      type="range"
                      min={0}
                      max={5}
                      step={0.5}
                      value={resolvedRgdu.tMin * 100}
                      onChange={(e) =>
                        updateRgduOverride({ tMin: Number(e.target.value) / 100 })
                      }
                      className="w-full accent-blue-700"
                    />
                  </div>
                </>
              )}
            </div>
          )}
        </section>

        {/* Financement hauts salaires (surcotisation marginale) */}
        <section className="border-t border-slate-100 pt-5">
          <button
            type="button"
            onClick={() => setShowHighWageSurcharge((v) => !v)}
            className="flex w-full items-center justify-between text-xs font-semibold text-slate-800 hover:text-blue-700"
          >
            <span className="flex items-center gap-1.5">
              <span>Financement hauts salaires</span>
              {reform.highWageSurchargeEnabled && reform.highWageSurchargeRate > 0 && (
                <span className="rounded bg-blue-50 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-blue-700">
                  +{(reform.highWageSurchargeRate * 100).toFixed(1).replace('.', ',')} %
                </span>
              )}
            </span>
            <span className="font-mono text-slate-400">{showHighWageSurcharge ? '−' : '+'}</span>
          </button>

          {showHighWageSurcharge && (
            <div className="mt-3 space-y-3 rounded-lg border border-slate-200/80 bg-slate-50/70 p-3">
              <label className="flex cursor-pointer items-center justify-between gap-2 text-xs text-slate-700">
                <span>
                  Activer la <GlossaryTerm id="surcotisation_marginale">surcotisation marginale</GlossaryTerm>
                </span>
                <input
                  type="checkbox"
                  checked={reform.highWageSurchargeEnabled}
                  onChange={(e) =>
                    onChangeReform({
                      ...reform,
                      highWageSurchargeEnabled: e.target.checked,
                      highWageSurchargeRate:
                        e.target.checked && reform.highWageSurchargeRate === 0
                          ? 0.1
                          : reform.highWageSurchargeRate,
                    })
                  }
                  className="h-4 w-4 rounded accent-blue-700"
                />
              </label>

              {reform.highWageSurchargeEnabled && (
                <>
                  <div>
                    <div className="mb-1 flex justify-between gap-2 text-[11px]">
                      <label htmlFor="surcharge-seuil" className="font-medium text-slate-700">
                        Seuil de déclenchement
                      </label>
                      <span className="whitespace-nowrap font-mono font-semibold tabular-nums text-slate-900">
                        {reform.highWageSurchargeThresholdSmic.toFixed(1).replace('.', ',')} SMIC (
                        {formatEur(surchargeThresholdMensuel, 0)}/m)
                      </span>
                    </div>
                    <input
                      id="surcharge-seuil"
                      type="range"
                      min={1.5}
                      max={4.0}
                      step={0.1}
                      value={reform.highWageSurchargeThresholdSmic}
                      onChange={(e) =>
                        onChangeReform({
                          ...reform,
                          highWageSurchargeThresholdSmic: Number(e.target.value),
                        })
                      }
                      className="w-full accent-blue-700"
                    />
                  </div>

                  <div>
                    <div className="mb-1 flex justify-between text-[11px]">
                      <label htmlFor="surcharge-rate" className="font-medium text-slate-700">
                        Taux marginal (sur part &gt; seuil)
                      </label>
                      <span className="whitespace-nowrap font-mono font-semibold tabular-nums text-slate-900">
                        {(reform.highWageSurchargeRate * 100).toFixed(1).replace('.', ',')} %
                      </span>
                    </div>
                    <input
                      id="surcharge-rate"
                      type="range"
                      min={0}
                      max={30}
                      step={0.5}
                      value={Math.round(reform.highWageSurchargeRate * 1000) / 10}
                      onChange={(e) =>
                        onChangeReform({
                          ...reform,
                          highWageSurchargeRate: Number(e.target.value) / 100,
                        })
                      }
                      className="w-full accent-blue-700"
                    />
                  </div>
                </>
              )}
            </div>
          )}
        </section>

        {/* Effets induits */}
        <section className="space-y-2 border-t border-slate-100 pt-5">
          <span className="block text-xs font-semibold text-slate-800">
            Effets budgétaires induits (<GlossaryTerm id="apu">APU</GlossaryTerm>)
          </span>
          <label className="flex cursor-pointer items-center justify-between text-xs text-slate-700">
            <span>
              <GlossaryTerm id="retour_tva">Retour TVA (12 % × PMC)</GlossaryTerm>
            </span>
            <input
              type="checkbox"
              checked={reform.includeVatFeedback}
              onChange={(e) =>
                onChangeReform({ ...reform, includeVatFeedback: e.target.checked })
              }
              className="h-4 w-4 rounded accent-blue-700"
            />
          </label>
          <label className="flex cursor-pointer items-center justify-between text-xs text-slate-700">
            <span>
              <GlossaryTerm id="effet_is">Effet IS sur superbrut</GlossaryTerm> (17,5 % eff.)
            </span>
            <input
              type="checkbox"
              checked={reform.includeCitFeedback}
              onChange={(e) =>
                onChangeReform({ ...reform, includeCitFeedback: e.target.checked })
              }
              className="h-4 w-4 rounded accent-blue-700"
            />
          </label>
        </section>
      </div>

      {/* Pied de barre latérale */}
      <div className="border-t border-slate-200 bg-slate-50 px-5 py-3 text-[11px] text-slate-500">
        SMIC janv. 2026 : {formatEur(PARAMS_2026.smicMensuelJan2026, 2)} · déc. 2026 :{' '}
        {formatEur(PARAMS_2026.smicMensuelActuel, 2)}
        {reform === NEUTRAL_REFORM ? ' · Baseline' : ''}
      </div>
    </aside>
  );
}
