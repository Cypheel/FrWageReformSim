import { useMemo, useState, type ReactNode } from 'react';
import {
  COMPANY_ARCHETYPES,
  computeNationalDistributionStats,
  MACRO_HOUSEHOLD_WEIGHTS,
  MARGINAL_PROPENSITY_TO_CONSUME,
  NATIONAL_DISTRIBUTION_EQTP,
} from '../data/distributions';
import { PARAMS_2026 } from '../engine/params2026';
import { formatEur, formatPct } from '../utils/format';
import type { SimulatorTabId } from '../utils/urlState';
import { GlossaryTerm } from './GlossaryTerm';

interface MethodologyTabProps {
  onNavigateTab?: (tab: SimulatorTabId) => void;
  onOpenGlossary?: () => void;
}

type SectionId = 'baremes' | 'formules' | 'population' | 'hypotheses' | 'limites';

interface SectionMeta {
  id: SectionId;
  num: number;
  shortLabel: string;
  title: string;
  subtitle: string;
}

const SECTIONS: readonly SectionMeta[] = [
  {
    id: 'baremes',
    num: 1,
    shortLabel: '1. Barèmes & sources',
    title: 'Origine des barèmes et sources réglementaires (France 2026)',
    subtitle: 'Tableau alimenté dynamiquement depuis params2026.ts — zéro constante codée en dur.',
  },
  {
    id: 'formules',
    num: 2,
    shortLabel: '2. Formules & invariant',
    title: 'Chaîne de calcul, formules clés et invariant comptable',
    subtitle: 'Pipeline micro-économique en 5 étapes, RGDU 2026, diffusion, surcotisation et conservation.',
  },
  {
    id: 'population',
    num: 3,
    shortLabel: '3. Population 17 M EQTP',
    title: 'Population synthétique (Macro 17 M EQTP) et profils d’entreprises',
    subtitle: 'Statistiques calculées dynamiquement depuis distributions.ts (calibrage INSEE).',
  },
  {
    id: 'hypotheses',
    num: 4,
    shortLabel: '4. Hypothèses & conventions',
    title: 'Hypothèses chiffrées et conventions simplificatrices',
    subtitle: 'Champ individuel, taux forfaitisés, APL Zone 2, MNS et bouclages TVA / IS.',
  },
  {
    id: 'limites',
    num: 5,
    shortLabel: '5. Limites du modèle',
    title: 'Limites du modèle (Ce qui n’est pas simulé)',
    subtitle: 'Périmètre d’un simulateur micro-macro statique (à l’image de LexImpact).',
  },
];

interface ParameterRow {
  category: string;
  label: ReactNode;
  value: string;
  source: string;
}

function fmtNum(v: number, decimals = 2): string {
  return v.toLocaleString('fr-FR', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  });
}

function fmtInt(v: number): string {
  return Math.round(v).toLocaleString('fr-FR');
}

function formatIncomeTaxBrackets(): string {
  const brackets = PARAMS_2026.incomeTax.brackets;
  const parts: string[] = [];
  let prev = 0;
  for (const b of brackets) {
    const rateStr = formatPct(b.rate, 0);
    if (!Number.isFinite(b.upTo)) {
      parts.push(`> ${fmtInt(prev)} € : ${rateStr}`);
    } else if (prev === 0) {
      parts.push(`0–${fmtInt(b.upTo)} € : ${rateStr}`);
    } else {
      parts.push(`${fmtInt(prev)}–${fmtInt(b.upTo)} € : ${rateStr}`);
    }
    prev = b.upTo;
  }
  return parts.join(' · ');
}

export function MethodologyTab({ onNavigateTab, onOpenGlossary }: MethodologyTabProps) {
  const [openSections, setOpenSections] = useState<Record<SectionId, boolean>>({
    baremes: true,
    formules: true,
    population: true,
    hypotheses: true,
    limites: true,
  });

  const distStats = useMemo(() => computeNationalDistributionStats(NATIONAL_DISTRIBUTION_EQTP), []);

  const companySummaries = useMemo(
    () =>
      COMPANY_ARCHETYPES.map((arch) => {
        const total = arch.rows.reduce((acc, r) => acc + r.headcount, 0);
        const weightedSmic =
          total > 0
            ? arch.rows.reduce((acc, r) => acc + r.headcount * r.smicMultiple, 0) / total
            : 0;
        const under130Share =
          total > 0
            ? arch.rows
                .filter((r) => r.smicMultiple <= 1.3)
                .reduce((acc, r) => acc + r.headcount, 0) / total
            : 0;
        const over250Share =
          total > 0
            ? arch.rows
                .filter((r) => r.smicMultiple > 2.5)
                .reduce((acc, r) => acc + r.headcount, 0) / total
            : 0;
        return {
          arch,
          total,
          weightedSmic,
          under130Share,
          over250Share,
        };
      }),
    [],
  );

  const p = PARAMS_2026;
  const emp = p.employerRates;
  const sal = p.employeeRates;
  const ir = p.incomeTax;
  const pa = p.primeActivite;
  const apl = p.apl;
  const fb = p.feedback;
  const rgduMaxUnder50 = p.rgdu.tMin + p.rgdu.tDeltaUnder50;
  const rgduMaxOver50 = p.rgdu.tMin + p.rgdu.tDeltaOver50;
  const rgduSeuilAnnuel = p.rgdu.seuilMultiple * p.smicAnnuelRefRgdu;
  const mpcMin = MARGINAL_PROPENSITY_TO_CONSUME[MARGINAL_PROPENSITY_TO_CONSUME.length - 1]!;
  const mpcMax = MARGINAL_PROPENSITY_TO_CONSUME[0]!;
  const citEffectiveRate = fb.citRate * fb.profitableFirmsShare;

  const parameterRows: ParameterRow[] = useMemo(
    () => [
      // SMIC & PASS
      {
        category: 'Seuils & SMIC',
        label: (
          <>
            SMIC de référence <GlossaryTerm id="ancre_rgdu">RGDU</GlossaryTerm> (1er janv. 2026)
          </>
        ),
        value: `${formatEur(p.smicHoraireJan2026, 2)}/h · ${formatEur(p.smicMensuelJan2026, 2)}/m · ${formatEur(p.smicAnnuelRefRgdu, 2)}/an`,
        source: 'Décret SMIC janv. 2026 / Code du travail (ancre légale RGDU)',
      },
      {
        category: 'Seuils & SMIC',
        label: 'SMIC actif en vigueur (1er déc. 2026)',
        value: `${formatEur(p.smicHoraireActuel, 2)}/h · ${formatEur(p.smicMensuelActuel, 2)}/m · ${formatEur(p.smicAnnuelActuel, 2)}/an`,
        source: 'Décret revalorisation SMIC déc. 2026 / Code du travail',
      },
      {
        category: 'Seuils & SMIC',
        label: 'Temps plein conventionnel (35 h/sem.)',
        value: `${fmtNum(p.heuresMensuellesTempsPlein, 2)} h/mois · ${fmtInt(p.heuresAnnuellesTempsPlein)} h/an`,
        source: 'Code du travail (durée légale 35 h)',
      },
      {
        category: 'Seuils & SMIC',
        label: 'Plafond Sécurité sociale (PASS / PMSS)',
        value: `${formatEur(p.pass, 0)}/an · ${formatEur(p.pmss, 0)}/mois`,
        source: 'Arrêté PASS 2026 / BOSS',
      },

      // RGDU 2026
      {
        category: 'RGDU 2026',
        label: (
          <>
            Seuil de sortie <GlossaryTerm id="rgdu">RGDU</GlossaryTerm> &amp;{' '}
            <GlossaryTerm id="exposant_p">exposant P</GlossaryTerm>
          </>
        ),
        value: `${fmtNum(p.rgdu.seuilMultiple, 1)} × SMIC janv. 2026 (${formatEur(rgduSeuilAnnuel, 2)}/an) · P = ${fmtNum(p.rgdu.exponentP, 2)}`,
        source: 'Réforme RGDU 2026 / URSSAF / BOSS',
      },
      {
        category: 'RGDU 2026',
        label: (
          <>
            <GlossaryTerm id="t_min">Plancher T_min</GlossaryTerm> &amp; pente T_delta
          </>
        ),
        value: `T_min = ${formatPct(p.rgdu.tMin, 2)} · T_delta = ${formatPct(p.rgdu.tDeltaUnder50, 2)} (< 50, max ${formatPct(rgduMaxUnder50, 2)}) / ${formatPct(p.rgdu.tDeltaOver50, 2)} (≥ 50, max ${formatPct(rgduMaxOver50, 2)})`,
        source: 'Réforme RGDU 2026 / Fiche Service-Public F24542 / URSSAF',
      },

      // Cotisations patronales
      {
        category: 'Cotis. patronales',
        label: 'Maladie · Allocations familiales · CSA',
        value: `Maladie ${formatPct(emp.maladie, 2)} · AF ${formatPct(emp.allocationsFamiliales, 2)} · CSA ${formatPct(emp.csa, 2)} (totalité du brut)`,
        source: 'URSSAF 2026 (taux pleins avant RGDU)',
      },
      {
        category: 'Cotis. patronales',
        label: 'Vieillesse plafonnée & déplafonnée',
        value: `${formatPct(emp.vieillessePlafonnee, 2)} (≤ 1 PASS) · ${formatPct(emp.vieillesseDeplafonnee, 2)} (totalité)`,
        source: 'URSSAF 2026',
      },
      {
        category: 'Cotis. patronales',
        label: 'Assurance chômage & AGS',
        value: `Chômage ${formatPct(emp.chomage, 2)} + AGS ${formatPct(emp.ags, 2)} (≤ 4 PASS)`,
        source: 'Unédic / URSSAF 2026',
      },
      {
        category: 'Cotis. patronales',
        label: 'AT/MP & FNAL',
        value: `AT/MP ${formatPct(emp.atmp, 2)} (éligible RGDU ≤ ${formatPct(emp.atmpPartMutualiseePlafond, 2)}) · FNAL ${formatPct(emp.fnalUnder50, 2)} (< 50, ≤ 1 PASS) / ${formatPct(emp.fnalOver50, 2)} (≥ 50, totalité)`,
        source: 'URSSAF / BOSS 2026',
      },
      {
        category: 'Cotis. patronales',
        label: 'Agirc-Arrco + CEG + CET (part employeur)',
        value: `T1 (≤ 1 PASS) : ${formatPct(emp.agircArrcoT1 + emp.cegT1, 2)} (${formatPct(emp.agircArrcoT1, 2)} + ${formatPct(emp.cegT1, 2)}) · T2 (1–8 PASS) : ${formatPct(emp.agircArrcoT2 + emp.cegT2, 2)} · CET : ${formatPct(emp.cet, 2)} (> 1 PASS)`,
        source: 'Agirc-Arrco 2026',
      },
      {
        category: 'Cotis. patronales',
        label: 'Autres contributions (formation, apprentissage, VM, mutuelle)',
        value: `${formatPct(emp.autresCotisationsUnder50, 2)} (< 50 sal.) · ${formatPct(emp.autresCotisationsOver50, 2)} (≥ 50 sal.)`,
        source: 'Forfait moyen paramétrable (convention moteur)',
      },

      // Cotisations salariales & CSG/CRDS
      {
        category: 'Cotis. salariales',
        label: 'Vieillesse & Agirc-Arrco / CEG / CET (part salariale)',
        value: `Vieillesse ${formatPct(sal.vieillessePlafonnee, 2)} (≤ 1 PASS) + ${formatPct(sal.vieillesseDeplafonnee, 2)} · T1 ${formatPct(sal.agircArrcoT1 + sal.cegT1, 2)} · T2 ${formatPct(sal.agircArrcoT2 + sal.cegT2, 2)} · CET ${formatPct(sal.cet, 2)}`,
        source: 'URSSAF & Agirc-Arrco 2026',
      },
      {
        category: 'Cotis. salariales',
        label: 'CSG déductible, CSG non déductible & CRDS',
        value: `Assiette ${formatPct(sal.csgAssietteAbattementTaux, 2)} (≤ 4 PASS, 100 % au-delà) · CSG déd. ${formatPct(sal.csgDeductible, 2)} · CSG non déd. ${formatPct(sal.csgNonDeductible, 2)} · CRDS ${formatPct(sal.crdsNonDeductible, 2)}`,
        source: 'Code de la Sécurité sociale / URSSAF 2026',
      },

      // Impôt sur le revenu
      {
        category: 'Impôt revenu (IR)',
        label: 'Abattement frais professionnels (10 %)',
        value: `${formatPct(ir.abattementFraisProTaux, 0)} (plancher ${formatEur(ir.abattementFraisProMin, 0)} · plafond ${formatEur(ir.abattementFraisProMax, 0)})`,
        source: 'Loi de finances / DGFiP 2026',
      },
      {
        category: 'Impôt revenu (IR)',
        label: 'Barème progressif par part (quotient familial)',
        value: formatIncomeTaxBrackets(),
        source: 'Loi de finances / DGFiP 2026',
      },
      {
        category: 'Impôt revenu (IR)',
        label: (
          <>
            Plafonnement QF, <GlossaryTerm id="decote_ir">décote IR</GlossaryTerm> &amp; seuil
          </>
        ),
        value: `Plafond QF ${formatEur(ir.plafondDemiPartEnfant, 0)} / demi-part (${formatEur(ir.plafondPremierePartParentIsole, 0)} parent isolé) · Décote ${formatPct(ir.decotePente, 2)} (plafonds ${formatEur(ir.decotePlafondSeul, 0)} / ${formatEur(ir.decotePlafondCouple, 0)}) · Recouvrement ≥ ${formatEur(ir.seuilRecouvrement, 0)}`,
        source: 'Loi de finances / DGFiP 2026',
      },

      // Prestations sociales
      {
        category: 'Prestations',
        label: (
          <>
            <GlossaryTerm id="prime_activite">Prime d’activité</GlossaryTerm> (base, pente &amp; bonification)
          </>
        ),
        value: `Forfaitaire ${formatEur(pa.montantForfaitaireBase, 2)}/m · pente ${formatPct(pa.penteRevenusPro, 2)} · bonification ${formatEur(pa.bonificationSeuilMinMensuel, 2)}→${formatEur(pa.bonificationSeuilMaxMensuel, 0)}/m (max ${formatEur(pa.bonificationMaxMensuel, 0)}/m) · seuil ${formatEur(pa.seuilVersementMensuel, 0)}/m`,
        source: 'CAF / Service-Public 2026 (revalorisation avril 2026)',
      },
      {
        category: 'Prestations',
        label: 'Forfait logement (Prime d’activité si APL active)',
        value: `${formatEur(pa.forfaitLogement1Pers, 2)} (1 pers.) · ${formatEur(pa.forfaitLogement2Pers, 2)} (2 pers.) · ${formatEur(pa.forfaitLogement3PersEtPlus, 2)} (3+ pers.)`,
        source: 'CAF / Code de la Sécurité sociale 2026',
      },
      {
        category: 'Prestations',
        label: 'APL simplifiée Zone 2 (optionnelle)',
        value: `Loyer réf. ${formatEur(apl.loyerReference1Pers, 0)} / ${formatEur(apl.loyerReference2Pers, 0)}/m (+${formatEur(apl.forfaitCharges1Pers, 0)} charges) · P0 ≥ ${formatEur(apl.participationMinAbsolue, 0)} (${formatPct(apl.participationMinTaux, 1)}) · pente ${formatPct(apl.penteRessources, 0)}`,
        source: 'Module paramétrique simplifié Zone 2 (CAF)',
      },
    ],
    [apl, emp, ir, p, pa, rgduMaxOver50, rgduMaxUnder50, rgduSeuilAnnuel, sal],
  );

  const toggleSection = (id: SectionId) => {
    setOpenSections((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  const jumpToSection = (id: SectionId) => {
    setOpenSections((prev) => ({ ...prev, [id]: true }));
    window.requestAnimationFrame(() => {
      const el = document.getElementById(`methodo-${id}`);
      el?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    });
  };

  const allOpen = SECTIONS.every((s) => openSections[s.id]);
  const toggleAll = () => {
    const next = !allOpen;
    setOpenSections({
      baremes: next,
      formules: next,
      population: next,
      hypotheses: next,
      limites: next,
    });
  };

  return (
    <div className="space-y-6">
      {/* En-tête + mini-sommaire cliquable */}
      <header className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-wider text-blue-700">
              Audit, sources &amp; transparence du moteur
            </p>
            <h2 className="mt-0.5 text-lg font-bold text-slate-900">
              Méthodologie complète — Simulateur SMIC &amp; RGDU (France 2026)
            </h2>
            <p className="mt-1 max-w-3xl text-xs leading-relaxed text-slate-600">
              Cette page documente les barèmes réglementaires, les équations du moteur TypeScript, la
              population synthétique de 17 millions d’<GlossaryTerm id="eqtp">EQTP</GlossaryTerm>, les
              conventions retenues et les limites du modèle. Tous les chiffres des tableaux ci-dessous
              sont lus <strong>dynamiquement</strong> depuis{' '}
              <code className="rounded bg-slate-100 px-1 py-0.5 text-[11px] text-slate-700">
                params2026.ts
              </code>{' '}
              et{' '}
              <code className="rounded bg-slate-100 px-1 py-0.5 text-[11px] text-slate-700">
                distributions.ts
              </code>{' '}
              pour rester strictement synchronisés avec les calculs.
            </p>
          </div>

          <div className="flex shrink-0 items-center gap-2">
            {onOpenGlossary && (
              <button
                type="button"
                onClick={onOpenGlossary}
                className="rounded-lg border border-blue-200 bg-blue-50 px-3 py-1.5 text-xs font-medium text-blue-700 transition hover:bg-blue-100"
              >
                ? Ouvrir le glossaire
              </button>
            )}
            <button
              type="button"
              onClick={toggleAll}
              className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-600 transition hover:bg-slate-50 hover:text-slate-900"
            >
              {allOpen ? 'Tout replier' : 'Tout déplier'}
            </button>
          </div>
        </div>

        {/* Mini-sommaire ancré */}
        <nav
          aria-label="Sommaire de la méthodologie"
          className="mt-4 flex flex-wrap items-center gap-1.5 border-t border-slate-100 pt-3"
        >
          <span className="mr-1 text-[11px] font-semibold uppercase tracking-wide text-slate-400">
            Sommaire :
          </span>
          {SECTIONS.map((sec) => (
            <button
              key={sec.id}
              type="button"
              onClick={() => jumpToSection(sec.id)}
              className="rounded-full border border-slate-200 bg-slate-50 px-3 py-1 text-xs font-medium text-slate-700 transition hover:border-blue-300 hover:bg-blue-50 hover:text-blue-700"
            >
              {sec.shortLabel}
            </button>
          ))}
        </nav>
      </header>

      {/* SECTION 1 — Origine des barèmes et sources réglementaires */}
      <SectionCard
        meta={SECTIONS[0]!}
        isOpen={openSections.baremes}
        onToggle={() => toggleSection('baremes')}
      >
        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-left text-xs">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50/90 text-[11px] uppercase tracking-wide text-slate-500">
                <th className="px-4 py-2.5 font-semibold">Bloc</th>
                <th className="px-4 py-2.5 font-semibold">Paramètre</th>
                <th className="px-4 py-2.5 font-semibold">Valeur Baseline 2026</th>
                <th className="px-4 py-2.5 font-semibold">Source / Référence</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {parameterRows.map((row, idx) => (
                <tr key={idx} className="hover:bg-slate-50/70">
                  <td className="whitespace-nowrap px-4 py-2.5 align-top">
                    <span className="inline-block rounded-md bg-slate-100 px-2 py-0.5 text-[10.5px] font-semibold text-slate-600">
                      {row.category}
                    </span>
                  </td>
                  <td className="px-4 py-2.5 align-top font-medium text-slate-800">{row.label}</td>
                  <td className="px-4 py-2.5 align-top font-mono text-[11.5px] leading-relaxed text-slate-900">
                    {row.value}
                  </td>
                  <td className="px-4 py-2.5 align-top text-slate-500">{row.source}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </SectionCard>

      {/* SECTION 2 — Chaîne de calcul, formules clés et invariant comptable */}
      <SectionCard
        meta={SECTIONS[1]!}
        isOpen={openSections.formules}
        onToggle={() => toggleSection('formules')}
      >
        <div className="space-y-5 p-5 text-xs leading-relaxed text-slate-700">
          {/* 1. Pipeline en 5 étapes */}
          <div>
            <h4 className="mb-2.5 text-xs font-bold uppercase tracking-wide text-slate-800">
              1. Pipeline individuel en 5 étapes (calculs internes en euros annuels)
            </h4>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-5">
              {[
                {
                  step: 'Étape 1',
                  title: 'Brut initial',
                  desc: 'Multiple du SMIC actif déc. 2026 (temps plein 1 820 h/an).',
                },
                {
                  step: 'Étape 2',
                  title: 'Spillover',
                  desc: 'Transformation vers le brut réformé selon le mode de diffusion.',
                },
                {
                  step: 'Étape 3',
                  title: 'Superbrut & RGDU',
                  desc: 'Cotisations patronales brutes − RGDU + surcotisation optionnelle.',
                },
                {
                  step: 'Étape 4',
                  title: 'Net & Imposable',
                  desc: 'Déduction des cotisations salariales, CSG déd. et CSG/CRDS non déd.',
                },
                {
                  step: 'Étape 5',
                  title: 'Net disponible',
                  desc: 'Net avant IR − Impôt sur le revenu + Prime d’activité + APL.',
                },
              ].map((item, i) => (
                <div
                  key={item.step}
                  className="relative rounded-lg border border-slate-200 bg-slate-50/70 p-3"
                >
                  <span className="inline-block rounded bg-slate-900 px-1.5 py-0.5 text-[10px] font-semibold text-white">
                    {item.step}
                  </span>
                  <div className="mt-1.5 font-semibold text-slate-900">{item.title}</div>
                  <p className="mt-1 text-[11px] leading-snug text-slate-600">{item.desc}</p>
                  {i < 4 && (
                    <span
                      aria-hidden="true"
                      className="pointer-events-none hidden sm:absolute sm:-right-2.5 sm:top-1/2 sm:z-10 sm:block sm:-translate-y-1/2 sm:text-sm sm:font-bold sm:text-slate-400"
                    >
                      →
                    </span>
                  )}
                </div>
              ))}
            </div>
          </div>

          {/* 2. Formule RGDU 2026 */}
          <div className="rounded-lg border border-slate-200 bg-slate-50/60 p-4">
            <h4 className="text-xs font-bold uppercase tracking-wide text-slate-800">
              2. Formule complète de la <GlossaryTerm id="rgdu">RGDU 2026</GlossaryTerm>
            </h4>
            <div className="mt-2.5 overflow-x-auto rounded-md border border-slate-200 bg-white px-4 py-3 font-mono text-[12px] text-slate-900">
              C = T_min + T_delta × [ (1 / (Seuil − 1)) × ((Seuil × SMIC_ref / R) − 1) ]^P
            </div>
            <ul className="mt-3 space-y-1.5 text-[11.5px] text-slate-600">
              <li>
                • <strong>Plafonnement au SMIC</strong> : si{' '}
                <code className="rounded bg-white px-1 font-mono text-slate-800">R ≤ SMIC_ref</code>,
                alors{' '}
                <code className="rounded bg-white px-1 font-mono text-slate-800">
                  C = T_min + T_delta
                </code>{' '}
                ({formatPct(rgduMaxUnder50, 2)} &lt; 50 sal. ou {formatPct(rgduMaxOver50, 2)} ≥ 50 sal.).
              </li>
              <li>
                • <strong>Arrondi légal &amp; plafond d’éligibilité</strong> : le coefficient{' '}
                <code className="rounded bg-white px-1 font-mono text-slate-800">C</code> est arrondi à
                4 décimales (<code className="font-mono">Math.round(C × 10 000) / 10 000</code>), puis
                le montant annuel{' '}
                <code className="rounded bg-white px-1 font-mono text-slate-800">R × C</code> est
                plafonné aux cotisations patronales éligibles effectivement dues (maladie, vieillesse,
                AF, chômage, CSA, FNAL, AT/MP plafonné à {formatPct(emp.atmpPartMutualiseePlafond, 2)},
                Agirc-Arrco + CEG).
              </li>
              <li>
                • <strong>Marche de sortie (<GlossaryTerm id="t_min">T_min</GlossaryTerm>)</strong> : si{' '}
                <code className="rounded bg-white px-1 font-mono text-slate-800">
                  R ≥ Seuil × SMIC_ref
                </code>
                , alors <code className="font-mono text-slate-800">C = 0</code>. Avec{' '}
                <code className="font-mono">T_min = {formatPct(p.rgdu.tMin, 0)}</code>, le franchissement
                du seuil crée une chute discontinue de l’allègement (~
                {formatEur(rgduSeuilAnnuel * p.rgdu.tMin, 0)}/an en baseline), supprimée si{' '}
                <code className="font-mono">T_min = 0 %</code>.
              </li>
            </ul>
          </div>

          {/* 3. Indexation ancre RGDU & Spillover */}
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            <div className="rounded-lg border border-slate-200 bg-white p-4">
              <h4 className="text-xs font-bold uppercase tracking-wide text-slate-800">
                3a. Trois modes d’<GlossaryTerm id="ancre_rgdu">indexation de l’ancre RGDU</GlossaryTerm>
              </h4>
              <ul className="mt-2.5 space-y-2 text-[11.5px] text-slate-600">
                <li>
                  <strong className="text-slate-900">Gelée (règle 2026)</strong> :{' '}
                  <code className="rounded bg-slate-100 px-1 font-mono text-[11px]">
                    SMIC_ref = {formatEur(p.smicAnnuelRefRgdu, 2)}
                  </code>
                  . Aucun <GlossaryTerm id="effet_aubaine">effet d’aubaine</GlossaryTerm> sur les
                  salaires non augmentés.
                </li>
                <li>
                  <strong className="text-slate-900">Proportionnelle</strong> :{' '}
                  <code className="rounded bg-slate-100 px-1 font-mono text-[11px]">
                    SMIC_ref = SMIC_janv × (SMIC_réf / SMIC_déc)
                  </code>
                  . Revalorise l’ancre du seul % de hausse du SMIC sans rattraper le gel 2026.
                </li>
                <li>
                  <strong className="text-slate-900">Alignée</strong> :{' '}
                  <code className="rounded bg-slate-100 px-1 font-mono text-[11px]">
                    SMIC_ref = SMIC_réf_annuel
                  </code>
                  . Rattrape l’écart janv.–déc. 2026 (+
                  {formatPct(p.smicAnnuelActuel / p.smicAnnuelRefRgdu - 1, 2)}) et maximise l’effet
                  d’aubaine.
                </li>
              </ul>
            </div>

            <div className="rounded-lg border border-slate-200 bg-white p-4">
              <h4 className="text-xs font-bold uppercase tracking-wide text-slate-800">
                3b. Trois modes de <GlossaryTerm id="spillover">diffusion salariale</GlossaryTerm>
              </h4>
              <ul className="mt-2.5 space-y-2 text-[11.5px] text-slate-600">
                <li>
                  <strong className="text-slate-900">Tassement (aucune)</strong> :{' '}
                  <code className="rounded bg-slate-100 px-1 font-mono text-[11px]">
                    Brut_réf = max(Brut_init, SMIC_réf)
                  </code>
                  . Seuls les salaires sous le nouveau SMIC progressent.
                </li>
                <li>
                  <strong className="text-slate-900">Diffusion dégressive</strong> : entre{' '}
                  <code className="font-mono">1 SMIC</code> et le plafond{' '}
                  <code className="font-mono">Cap</code>, hausse en % décroissant linéairement de{' '}
                  <code className="rounded bg-slate-100 px-1 font-mono text-[11px]">
                    ΔSMIC% × taux_trans
                  </code>{' '}
                  jusqu’à <code className="font-mono">0 %</code> au plafond (plancher{' '}
                  <code className="font-mono">SMIC_réf</code> préservé).
                </li>
                <li>
                  <strong className="text-slate-900">Indexation générale</strong> :{' '}
                  <code className="rounded bg-slate-100 px-1 font-mono text-[11px]">
                    Brut_réf = Brut_init × (1 + ΔSMIC%)
                  </code>
                  . Tous les salaires évoluent dans la même proportion.
                </li>
              </ul>
            </div>
          </div>

          {/* 4. Surcotisation marginale hauts salaires */}
          <div className="rounded-lg border border-blue-200/80 bg-blue-50/40 p-4">
            <h4 className="text-xs font-bold uppercase tracking-wide text-blue-950">
              4. <GlossaryTerm id="surcotisation_marginale">Surcotisation patronale marginale</GlossaryTerm>{' '}
              hauts salaires (optionnelle)
            </h4>
            <div className="mt-2 overflow-x-auto rounded-md border border-blue-200 bg-white px-4 py-2.5 font-mono text-[12px] text-blue-950">
              Surcotisation = max(0, Brut_annuel − Seuil_SMIC × SMIC_actif_base) × Taux_marginal
            </div>
            <p className="mt-2 text-[11.5px] text-slate-700">
              Prélevée exclusivement sur la fraction du salaire brut dépassant le seuil (exprimé en
              multiples du SMIC actif de base {formatEur(p.smicAnnuelActuel, 2)}/an), cette
              contribution est <strong>strictement continue au seuil</strong> (zéro effet de falaise),{' '}
              <strong>hors champ RGDU</strong>, s’ajoute au <GlossaryTerm id="superbrut">superbrut</GlossaryTerm>{' '}
              et aux recettes <GlossaryTerm id="apu">APU</GlossaryTerm>, et laisse le{' '}
              <GlossaryTerm id="net_disponible">net disponible</GlossaryTerm> salarié inchangé (hors
              impact sur le <GlossaryTerm id="tmer">TMER</GlossaryTerm> superbrut).
            </p>
          </div>

          {/* 5. Invariant de conservation comptable */}
          <div className="rounded-lg border border-emerald-200 bg-emerald-50/60 p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h4 className="text-xs font-bold uppercase tracking-wide text-emerald-950">
                5. Invariant de conservation comptable (vérifié automatiquement par tests unitaires)
              </h4>
              <span className="rounded-full bg-emerald-100 px-2.5 py-0.5 font-mono text-[10.5px] font-semibold text-emerald-800">
                Résidu &lt; 10⁻⁹ € micro · &lt; 10⁻⁶ Md€ macro
              </span>
            </div>
            <div className="mt-2.5 grid grid-cols-1 gap-2 sm:grid-cols-2">
              <div className="rounded-md border border-emerald-200/80 bg-white px-3.5 py-2.5 font-mono text-[11.5px] text-emerald-950">
                Superbrut = Net disponible + Solde APU direct
              </div>
              <div className="rounded-md border border-emerald-200/80 bg-white px-3.5 py-2.5 font-mono text-[11.5px] text-emerald-950">
                Δ Superbrut = Δ Hausse directe + Δ RGDU + Δ Surcotisation
              </div>
            </div>
            <p className="mt-2.5 text-[11.5px] text-emerald-900/90">
              Avant effets budgétaires induits (TVA et IS), chaque euro de coût employeur se partage
              sans aucune fuite ni résidu entre le pouvoir d’achat net du ménage et les administrations
              publiques (État + Sécurité sociale + Unédic). En différentiel,{' '}
              <code className="rounded bg-white/80 px-1 font-mono">
                Δ Superbrut = Δ Net disponible + Δ Solde APU direct
              </code>{' '}
              est garanti par la suite de tests automatisés sur 50 niveaux de salaire (1 à 6 SMIC), sur
              chaque fiche de paie et sur l’agrégation nationale complète.
            </p>
          </div>
        </div>
      </SectionCard>

      {/* SECTION 3 — Population synthétique (Macro 17 M EQTP) et profils d'entreprises */}
      <SectionCard
        meta={SECTIONS[2]!}
        isOpen={openSections.population}
        onToggle={() => toggleSection('population')}
      >
        <div className="space-y-5 p-5 text-xs leading-relaxed text-slate-700">
          <div>
            <p>
              L’agrégation nationale (onglet 4) repose sur une{' '}
              <strong>
                distribution synthétique de {fmtInt(distStats.totalEqtp)} <GlossaryTerm id="eqtp">EQTP</GlossaryTerm>
              </strong>{' '}
              du secteur privé hors agriculture, découpée en{' '}
              <strong>{distStats.bracketCount} tranches fines</strong> (maillage resserré autour du SMIC
              et de la falaise des 3 SMIC) et calibrée sur les déciles publiés par l’
              <strong>INSEE (Base Tous Salariés)</strong>.
            </p>

            {/* KPIs calculés dynamiquement depuis distributions.ts */}
            <div className="mt-3.5 grid grid-cols-2 gap-2.5 sm:grid-cols-4">
              <StatTile
                label="Effectif total"
                value={`${fmtNum(distStats.totalEqtp / 1e6, 2)} M EQTP`}
                sub={`${distStats.bracketCount} tranches fines`}
              />
              <StatTile
                label="Taille d’entreprise"
                value={`${formatPct(distStats.shareUnder50, 1)} / ${formatPct(distStats.shareOver50, 1)}`}
                sub="< 50 sal. / ≥ 50 sal."
              />
              <StatTile
                label="Zone RGDU (< 3 SMIC)"
                value={formatPct(distStats.shareUnder3Smic, 1)}
                sub={`${fmtNum(distStats.eqtpUnder3Smic / 1e6, 2)} M EQTP éligibles`}
              />
              <StatTile
                label="Rapport D9 / D1"
                value={fmtNum(distStats.d9OverD1, 2)}
                sub={`D1 ${fmtNum(distStats.d1Smic, 3)}x → D9 ${fmtNum(distStats.d9Smic, 3)}x`}
              />
            </div>

            {/* Tableau dynamique des repères de la distribution */}
            <div className="mt-3.5 overflow-x-auto rounded-lg border border-slate-200">
              <table className="w-full border-collapse text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50 text-[11px] uppercase tracking-wide text-slate-500">
                    <th className="px-4 py-2 font-semibold">Indicateur (calculé sur distributions.ts)</th>
                    <th className="px-4 py-2 text-right font-semibold">Multiple SMIC actif</th>
                    <th className="px-4 py-2 text-right font-semibold">Brut mensuel équivalent</th>
                    <th className="px-4 py-2 font-semibold">Repère INSEE (privé EQTP)</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  <tr>
                    <td className="px-4 py-2 font-medium text-slate-800">1er décile (D1)</td>
                    <td className="px-4 py-2 text-right font-mono">{fmtNum(distStats.d1Smic, 3)} SMIC</td>
                    <td className="px-4 py-2 text-right font-mono">
                      {formatEur(distStats.d1Smic * p.smicMensuelActuel, 0)}/m
                    </td>
                    <td className="px-4 py-2 text-slate-500">~1,02 à 1,06 SMIC</td>
                  </tr>
                  <tr>
                    <td className="px-4 py-2 font-medium text-slate-800">Médiane (D5)</td>
                    <td className="px-4 py-2 text-right font-mono">
                      {fmtNum(distStats.medianSmic, 3)} SMIC
                    </td>
                    <td className="px-4 py-2 text-right font-mono">
                      {formatEur(distStats.medianSmic * p.smicMensuelActuel, 0)}/m
                    </td>
                    <td className="px-4 py-2 text-slate-500">~1,48 à 1,55 SMIC</td>
                  </tr>
                  <tr>
                    <td className="px-4 py-2 font-medium text-slate-800">Salaire moyen</td>
                    <td className="px-4 py-2 text-right font-mono">
                      {fmtNum(distStats.meanSmic, 3)} SMIC
                    </td>
                    <td className="px-4 py-2 text-right font-mono">
                      {formatEur(distStats.meanSmic * p.smicMensuelActuel, 0)}/m
                    </td>
                    <td className="px-4 py-2 text-slate-500">~1,85 à 1,95 SMIC</td>
                  </tr>
                  <tr>
                    <td className="px-4 py-2 font-medium text-slate-800">9e décile (D9)</td>
                    <td className="px-4 py-2 text-right font-mono">{fmtNum(distStats.d9Smic, 3)} SMIC</td>
                    <td className="px-4 py-2 text-right font-mono">
                      {formatEur(distStats.d9Smic * p.smicMensuelActuel, 0)}/m
                    </td>
                    <td className="px-4 py-2 text-slate-500">~2,95 à 3,10 SMIC</td>
                  </tr>
                </tbody>
              </table>
            </div>
          </div>

          {/* Pondération démographique & règle de symétrie */}
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            <div className="rounded-lg border border-slate-200 bg-slate-50/50 p-4">
              <h4 className="text-xs font-bold uppercase tracking-wide text-slate-800">
                Pondération démographique des foyers (onglet 4)
              </h4>
              <p className="mt-1.5 text-[11.5px] text-slate-600">
                Pour éviter le biais d’une agrégation 100 % « célibataire » sur l’IR et la{' '}
                <GlossaryTerm id="prime_activite">Prime d’activité</GlossaryTerm>, chaque tranche est
                pondérée sur 4 configurations familiales :
              </p>
              <ul className="mt-2.5 space-y-1.5">
                {MACRO_HOUSEHOLD_WEIGHTS.map((w) => (
                  <li
                    key={w.profile}
                    className="flex items-center justify-between rounded bg-white px-3 py-1.5 text-[11.5px] ring-1 ring-slate-200/80"
                  >
                    <span className="font-medium text-slate-800">
                      {w.label}{' '}
                      <span className="text-[10.5px] font-normal text-slate-400">
                        ({w.activeEarners} actif{w.activeEarners > 1 ? 's' : ''})
                      </span>
                    </span>
                    <span className="font-mono font-semibold text-slate-900">
                      {formatPct(w.weight, 0)}
                    </span>
                  </li>
                ))}
              </ul>
            </div>

            <div className="rounded-lg border border-slate-200 bg-slate-50/50 p-4">
              <h4 className="text-xs font-bold uppercase tracking-wide text-slate-800">
                Règle de symétrie des couples bi-actifs
              </h4>
              <p className="mt-1.5 text-[11.5px] leading-relaxed text-slate-600">
                Pour les profils bi-actifs (<strong>couple bi-actif</strong> et{' '}
                <strong>couple 2 enfants</strong>, soit{' '}
                {formatPct(
                  MACRO_HOUSEHOLD_WEIGHTS.filter((w) => w.activeEarners === 2).reduce(
                    (s, w) => s + w.weight,
                    0,
                  ),
                  0,
                )}{' '}
                des EQTP), le moteur simule un foyer symétrique percevant{' '}
                <strong>2 × le salaire de la tranche</strong>, puis divise par <strong>2</strong>{' '}
                l’impôt sur le revenu, la Prime d’activité et l’APL attribués à l’EQTP.
              </p>
              <p className="mt-2 text-[11.5px] leading-relaxed text-slate-600">
                Cette convention empêche tout double comptage du conjoint et garantit que l’identité
                comptable macro{' '}
                <code className="rounded bg-white px-1 font-mono text-[11px]">
                  Δ Superbrut = Δ NetDispo + Δ APU_direct
                </code>{' '}
                reste exacte au millième de milliard d’euros.
              </p>
            </div>
          </div>

          {/* 3 archétypes d'entreprises */}
          <div className="rounded-lg border border-slate-200 bg-white p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h4 className="text-xs font-bold uppercase tracking-wide text-slate-800">
                Trois archétypes d’entreprises (cas types stylisés)
              </h4>
              {onNavigateTab && (
                <button
                  type="button"
                  onClick={() => onNavigateTab('companies')}
                  className="text-[11px] font-semibold text-blue-700 hover:underline"
                >
                  Éditer les pyramides dans l’onglet 3 →
                </button>
              )}
            </div>
            <p className="mt-1 text-[11.5px] text-slate-600">
              Les 3 entreprises de l’onglet 3 ne constituent pas un échantillon statistique
              représentatif, mais des <strong>cas types stylisés</strong> conçus pour contraster
              l’exposition à la hausse du plancher SMIC face à l’effet d’aubaine RGDU et à la
              surcotisation. Tous leurs effectifs et multiples sont modifiables par l’utilisateur.
            </p>
            <div className="mt-3 grid grid-cols-1 gap-2.5 sm:grid-cols-3">
              {companySummaries.map(({ arch, total, weightedSmic, under130Share, over250Share }) => (
                <div
                  key={arch.id}
                  className="rounded-lg border border-slate-200/90 bg-slate-50/70 p-3 text-[11.5px]"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold text-slate-900">{arch.shortName}</span>
                    <span className="rounded bg-slate-200/80 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-slate-700">
                      {fmtInt(total)} sal. · {arch.companySize === 'under50' ? '< 50' : '≥ 50'}
                    </span>
                  </div>
                  <div className="mt-2 space-y-0.5 font-mono text-[11px] text-slate-600">
                    <div>Salaire moyen : {fmtNum(weightedSmic, 2)} SMIC</div>
                    <div>Part ≤ 1,3 SMIC : {formatPct(under130Share, 0)}</div>
                    <div>Part &gt; 2,5 SMIC : {formatPct(over250Share, 0)}</div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </SectionCard>

      {/* SECTION 4 — Hypothèses chiffrées et conventions simplificatrices */}
      <SectionCard
        meta={SECTIONS[3]!}
        isOpen={openSections.hypotheses}
        onToggle={() => toggleSection('hypotheses')}
      >
        <div className="p-5">
          <ul className="space-y-3 text-xs leading-relaxed text-slate-700">
            <li className="rounded-lg border border-slate-200/80 bg-slate-50/50 p-3.5">
              <strong className="text-slate-900">Champ individuel :</strong> salarié du secteur privé
              en France métropolitaine à temps plein{' '}
              <span className="font-mono font-medium">35 h/semaine</span> (
              <span className="font-mono">{fmtNum(p.heuresMensuellesTempsPlein, 2)} h/mois</span>,{' '}
              <span className="font-mono">{fmtInt(p.heuresAnnuellesTempsPlein)} h/an</span>).
              Rémunération supposée 100 % salaire de base (hors heures supplémentaires défiscalisées,
              prime de partage de la valeur PPV, intéressement/participation, titres-restaurant,
              chèques-vacances ou avantages en nature).
            </li>

            <li className="rounded-lg border border-slate-200/80 bg-slate-50/50 p-3.5">
              <strong className="text-slate-900">Cotisations patronales moyennes :</strong> taux AT/MP
              fixé par défaut à <span className="font-mono">{formatPct(emp.atmp, 2)}</span> (dont{' '}
              <span className="font-mono">{formatPct(emp.atmpPartMutualiseePlafond, 2)}</span> de part
              mutualisée éligible à la RGDU). Les contributions annexes (formation professionnelle, taxe
              d’apprentissage, versement mobilité moyen, part patronale mutuelle) sont forfaitisées à{' '}
              <span className="font-mono">{formatPct(emp.autresCotisationsUnder50, 2)}</span> pour les
              entreprises de moins de 50 salariés et{' '}
              <span className="font-mono">{formatPct(emp.autresCotisationsOver50, 2)}</span> à partir
              de 50 salariés.
            </li>

            <li className="rounded-lg border border-slate-200/80 bg-slate-50/50 p-3.5">
              <strong className="text-slate-900">APL simplifiée (module optionnel) :</strong>{' '}
              modélisation paramétrique unique calée sur un profil locataire <strong>Zone 2</strong>{' '}
              (loyer de référence{' '}
              <span className="font-mono">{formatEur(apl.loyerReference1Pers, 0)}</span> à{' '}
              <span className="font-mono">{formatEur(apl.loyerReference2Pers, 0)}/m</span> + forfait
              charges, participation minimale{' '}
              <span className="font-mono">{formatEur(apl.participationMinAbsolue, 0)}</span>, pente sur
              ressources <span className="font-mono">{formatPct(apl.penteRessources, 0)}</span>).
              Son activation applique automatiquement le forfait logement dans la Prime d’activité (
              <span className="font-mono">{formatEur(pa.forfaitLogement1Pers, 2)}</span> /{' '}
              <span className="font-mono">{formatEur(pa.forfaitLogement2Pers, 2)}</span> /{' '}
              <span className="font-mono">{formatEur(pa.forfaitLogement3PersEtPlus, 2)}</span>). Ce
              module pédagogique ne remplace pas un simulateur CAF complet (zones 1/2/3, ressources
              glissantes N−12, loyers réels).
            </li>

            <li className="rounded-lg border border-slate-200/80 bg-slate-50/50 p-3.5">
              <strong className="text-slate-900">Montant Net Social (MNS) :</strong> en V1, le MNS
              servant d’assiette à la Prime d’activité est assimilé au <strong>net avant impôt</strong>{' '}
              (hors éléments spécifiques comme la part patronale de complémentaire santé ou certains
              revenus de remplacement).
            </li>

            <li className="rounded-lg border border-slate-200/80 bg-slate-50/50 p-3.5">
              <strong className="text-slate-900">Effets budgétaires induits (activables en option) :</strong>
              <ul className="mt-1.5 space-y-1 pl-4 text-[11.5px] text-slate-600">
                <li>
                  • <GlossaryTerm id="retour_tva">Retour TVA</GlossaryTerm> : taux effectif moyen de{' '}
                  <span className="font-mono font-semibold text-slate-800">
                    {formatPct(fb.vatRate, 0)}
                  </span>{' '}
                  appliqué à <code className="font-mono">Δ Net disponible × PMC</code>, avec une
                  Propension Marginale à Consommer (PMC) interpolée linéairement de{' '}
                  <span className="font-mono font-semibold text-slate-800">
                    {formatPct(mpcMax.mpc, 0)}
                  </span>{' '}
                  à {fmtNum(mpcMax.smicMultiple, 0)} SMIC jusqu’à{' '}
                  <span className="font-mono font-semibold text-slate-800">
                    {formatPct(mpcMin.mpc, 0)}
                  </span>{' '}
                  à {fmtNum(mpcMin.smicMultiple, 0)} SMIC.
                </li>
                <li>
                  • <GlossaryTerm id="effet_is">Effet Impôt sur les Sociétés (IS)</GlossaryTerm> : taux
                  normal d’IS de{' '}
                  <span className="font-mono font-semibold text-slate-800">
                    {formatPct(fb.citRate, 0)}
                  </span>{' '}
                  multiplié par une fraction estimée de{' '}
                  <span className="font-mono font-semibold text-slate-800">
                    {formatPct(fb.profitableFirmsShare, 0)}
                  </span>{' '}
                  d’entreprises bénéficiaires, soit un taux effectif de{' '}
                  <span className="font-mono font-semibold text-slate-800">
                    {formatPct(citEffectiveRate, 1)}
                  </span>{' '}
                  appliqué à <code className="font-mono">−Δ Superbrut</code>.
                </li>
              </ul>
            </li>
          </ul>
        </div>
      </SectionCard>

      {/* SECTION 5 — Limites du modèle (Ce qui n'est pas simulé) */}
      <SectionCard
        meta={SECTIONS[4]!}
        isOpen={openSections.limites}
        onToggle={() => toggleSection('limites')}
        tone="amber"
      >
        <div className="space-y-3 p-5 text-xs leading-relaxed text-amber-950/90">
          <p className="text-[12px] text-amber-950">
            À l’image des outils parlementaires de micro-simulation statique (tels que{' '}
            <strong>LexImpact</strong>), ce simulateur isole les{' '}
            <strong>effets mécaniques et comptables de premier tour</strong>. Les 5 dimensions
            suivantes ne sont volontairement pas modélisées :
          </p>

          <ol className="space-y-2.5">
            {[
              {
                title: 'Modèle statique à emploi constant',
                body: 'Aucune élasticité de l’emploi au coût du travail n’est appliquée : ni destructions ni créations d’emplois, et aucune variation de second tour des dépenses d’assurance chômage ou des cotisations associées.',
              },
              {
                title: 'Hors dynamique des prix (inflation)',
                body: 'La répercussion éventuelle d’une hausse du coût salarial employeur sur les prix à la consommation (boucle prix-salaires, perte de pouvoir d’achat réelle ou compétitivité-prix à l’export) n’est pas simulée.',
              },
              {
                title: 'Hors effets comportementaux',
                body: 'Pas d’ajustement endogène des heures travaillées, du recours au temps partiel, de la substitution capital/travail, ni de bascule stratégique vers des primes exonérées (PPV, intéressement) ou de l’externalisation.',
              },
              {
                title: 'Champ limité au secteur privé salarié',
                body: 'Exclut la fonction publique (titulaires et contractuels), les travailleurs indépendants / TNS, les régimes spéciaux, les salariés agricoles et les contrats d’apprentissage ou d’alternance.',
              },
              {
                title: 'Comparaison instantanée de deux équilibres annuels',
                body: 'Le moteur compare la législation baseline et la réforme en régime permanent annuel, sans modéliser les décalages calendaires (actualisation trimestrielle de la Prime d’activité, décalage du prélèvement à la source ou régularisation annuelle d’IR).',
              },
            ].map((lim, idx) => (
              <li
                key={lim.title}
                className="flex gap-3 rounded-lg border border-amber-200/80 bg-white/80 p-3"
              >
                <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-amber-100 font-mono text-[11px] font-bold text-amber-900">
                  {idx + 1}
                </span>
                <div>
                  <div className="font-semibold text-amber-950">{lim.title}</div>
                  <p className="mt-0.5 text-[11.5px] text-amber-900/85">{lim.body}</p>
                </div>
              </li>
            ))}
          </ol>
        </div>
      </SectionCard>

      {/* Mention d'indépendance, licence et propriété intellectuelle */}
      <footer className="rounded-xl border border-slate-200 bg-slate-50/80 px-5 py-3.5 text-[11.5px] leading-relaxed text-slate-600">
        <p>
          <strong className="text-slate-800">Indépendance &amp; licences :</strong> ce simulateur est
          un projet indépendant et open-source (licence <strong>MIT</strong>), sans affiliation avec
          l’État, l’Assemblée nationale, l’URSSAF, la DGFiP, la CAF, l’INSEE ou Agirc-Arrco. Les
          barèmes législatifs et réglementaires 2026 sont issus de textes publics officiels ; les
          repères statistiques INSEE utilisés pour calibrer la distribution synthétique relèvent de la{' '}
          <strong>Licence Ouverte / Open License v2.0 (Etalab)</strong>. Aucun code tiers sous licence
          copyleft (OpenFisca / LexImpact) n’est intégré. Les résultats sont fournis à titre
          pédagogique et ne se substituent pas aux simulateurs officiels.
        </p>
      </footer>
    </div>
  );
}

interface SectionCardProps {
  meta: SectionMeta;
  isOpen: boolean;
  onToggle: () => void;
  tone?: 'default' | 'amber';
  children: ReactNode;
}

function SectionCard({
  meta,
  isOpen,
  onToggle,
  tone = 'default',
  children,
}: SectionCardProps) {
  const isAmber = tone === 'amber';

  return (
    <section
      id={`methodo-${meta.id}`}
      className={`scroll-mt-32 overflow-hidden rounded-xl border shadow-xs xl:scroll-mt-20 ${
        isAmber
          ? 'border-amber-200 bg-amber-50/40'
          : 'border-slate-200 bg-white'
      }`}
    >
      <button
        type="button"
        onClick={onToggle}
        aria-expanded={isOpen}
        className={`flex w-full items-center justify-between gap-4 px-5 py-4 text-left transition ${
          isAmber ? 'hover:bg-amber-50/80' : 'hover:bg-slate-50/70'
        }`}
      >
        <div className="flex items-start gap-3">
          <span
            className={`mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-md font-mono text-xs font-bold ${
              isAmber ? 'bg-amber-200/80 text-amber-950' : 'bg-slate-900 text-white'
            }`}
          >
            {meta.num}
          </span>
          <div>
            <h3
              className={`text-sm font-bold ${
                isAmber ? 'text-amber-950' : 'text-slate-900'
              }`}
            >
              {meta.title}
            </h3>
            <p
              className={`mt-0.5 text-[11.5px] ${
                isAmber ? 'text-amber-900/80' : 'text-slate-500'
              }`}
            >
              {meta.subtitle}
            </p>
          </div>
        </div>
        <span
          aria-hidden="true"
          className={`shrink-0 rounded-md border px-2 py-1 text-[11px] font-semibold ${
            isAmber
              ? 'border-amber-300 bg-white/80 text-amber-900'
              : 'border-slate-200 bg-slate-50 text-slate-600'
          }`}
        >
          {isOpen ? 'Replier −' : 'Déplier +'}
        </span>
      </button>

      {isOpen && (
        <div
          className={`border-t ${
            isAmber ? 'border-amber-200/80' : 'border-slate-100'
          }`}
        >
          {children}
        </div>
      )}
    </section>
  );
}

function StatTile({ label, value, sub }: { label: string; value: string; sub: string }) {
  return (
    <div className="rounded-lg border border-slate-200 bg-slate-50/70 p-3">
      <div className="text-[10.5px] font-semibold uppercase tracking-wide text-slate-500">
        {label}
      </div>
      <div className="mt-1 font-mono text-sm font-bold text-slate-900">{value}</div>
      <div className="mt-0.5 text-[11px] text-slate-500">{sub}</div>
    </div>
  );
}
