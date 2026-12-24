export type GlossaryId =
  | 'rgdu'
  | 'ancre_rgdu'
  | 't_min'
  | 'exposant_p'
  | 'superbrut'
  | 'net_disponible'
  | 'tmer'
  | 'effet_aubaine'
  | 'spillover'
  | 'apu'
  | 'eqtp'
  | 'prime_activite'
  | 'decote_ir'
  | 'retour_tva'
  | 'effet_is'
  | 'surcotisation_marginale';

export interface GlossaryEntry {
  id: GlossaryId;
  term: string;
  shortTitle: string;
  category: 'Allègements & Cotisations' | 'Revenus & Fiscalité' | 'Macroéconomie';
  definition: string;
  example?: string;
}

export const GLOSSARY_ENTRIES: readonly GlossaryEntry[] = [
  {
    id: 'rgdu',
    term: 'RGDU (Réduction Générale Dégressive Unique)',
    shortTitle: 'RGDU 2026',
    category: 'Allègements & Cotisations',
    definition:
      'Allègement unique de cotisations patronales en vigueur depuis le 1er janvier 2026, fusionnant l’ex-réduction Fillon et les anciens bandeaux maladie et allocations familiales. Maximale au SMIC (39,81 % ou 40,21 % selon la taille de l’entreprise), elle décroît de façon continue jusqu’à 3 SMIC.',
    example:
      'À 1 SMIC janv. 2026 (< 50 sal.), elle réduit les cotisations patronales de 8 709 €/an.',
  },
  {
    id: 'ancre_rgdu',
    term: 'Ancre RGDU (SMIC de référence)',
    shortTitle: 'Ancre RGDU',
    category: 'Allègements & Cotisations',
    definition:
      'Valeur annuelle du SMIC insérée dans la formule de calcul du coefficient RGDU. En 2026, elle est légalement figée au SMIC du 1er janvier (21 876,40 €/an) malgré la revalorisation du SMIC actif en cours d’année (22 768,20 €/an en décembre).',
    example:
      'Indexer ou réaligner cette ancre lors d’une hausse du SMIC déplace toute la courbe d’allègements vers la droite.',
  },
  {
    id: 't_min',
    term: 'Plancher T_min (falaise des 2 %)',
    shortTitle: 'Plancher T_min',
    category: 'Allègements & Cotisations',
    definition:
      'Taux plancher minimal de 2 % conservé par la RGDU 2026 jusqu’au dernier euro en dessous du seuil de sortie (3 SMIC), suivi d’une chute brutale à 0 %. Cet effet de seuil crée un surcoût employeur soudain lors du franchissement de la marche.',
    example:
      'Passer de 65 628 € à 65 630 €/an brut supprime d’un coup ~1 313 €/an d’allègement patronal.',
  },
  {
    id: 'exposant_p',
    term: 'Exposant P (convexité)',
    shortTitle: 'Exposant P',
    category: 'Allègements & Cotisations',
    definition:
      'Paramètre de courbure de la formule RGDU (fixé à 1,75 en 2026). Plus P est élevé (> 1), plus la réduction décroît vite juste au-dessus du SMIC (courbe convexe) ; un P < 1 la rend concave et concentre davantage d’allègements sur les salaires intermédiaires.',
    example:
      'Abaisser P de 1,75 à 0,70 soutient les PME employant entre 1,1 et 1,8 SMIC mais augmente fortement la dépense publique.',
  },
  {
    id: 'superbrut',
    term: 'Superbrut (coût total employeur)',
    shortTitle: 'Superbrut',
    category: 'Allègements & Cotisations',
    definition:
      'Coût salarial complet supporté par l’entreprise : salaire brut + cotisations patronales de droit commun − RGDU + éventuelle surcotisation marginale. C’est la grandeur économique qui détermine la compétitivité-coût.',
    example:
      'Au SMIC déc. 2026 (< 50 sal.), un brut de 1 897 €/m représente 2 050 €/m de superbrut après RGDU.',
  },
  {
    id: 'net_disponible',
    term: 'Revenu net disponible',
    shortTitle: 'Net disponible',
    category: 'Revenus & Fiscalité',
    definition:
      'Pouvoir d’achat effectif restant au ménage après cotisations salariales, CSG/CRDS et impôt sur le revenu, augmenté des prestations sociales (Prime d’activité et APL).',
    example:
      'Pour un célibataire au SMIC sans APL : 1 502 € net avant IR − 0 € d’IR + 210 € de Prime d’activité = 1 712 €/m.',
  },
  {
    id: 'tmer',
    term: 'TMER (Taux Marginal Effectif de Prélèvement)',
    shortTitle: 'TMER',
    category: 'Revenus & Fiscalité',
    definition:
      'Fraction d’une augmentation de 1 € de coût employeur (superbrut) qui ne revient pas au salarié en net disponible, car absorbée par les cotisations, la baisse de RGDU, l’IR et la diminution des aides sociales.',
    example:
      'Un TMER de 76 % au SMIC signifie qu’il faut dépenser ~417 € de superbrut pour offrir +100 € de net disponible.',
  },
  {
    id: 'effet_aubaine',
    term: 'Effet d’aubaine RGDU',
    shortTitle: 'Effet d’aubaine',
    category: 'Allègements & Cotisations',
    definition:
      'Économie automatique de cotisations patronales réalisée par un employeur sur des salariés dont le salaire brut n’augmente pas, lorsque l’ancre SMIC de la RGDU est revalorisée en même temps que le SMIC.',
    example:
      'À 2,0 SMIC, une hausse de +10 % du SMIC avec RGDU alignée réduit le coût employeur de ~99 €/m sans hausse de salaire.',
  },
  {
    id: 'spillover',
    term: 'Diffusion salariale (Spillover)',
    shortTitle: 'Diffusion (Spillover)',
    category: 'Macroéconomie',
    definition:
      'Répercussion d’une hausse du SMIC sur les salaires situés au-dessus du plancher afin de préserver la hiérarchie des qualifications. Sans diffusion (« tassement »), seuls les salaires sous le nouveau plancher augmentent.',
    example:
      'Avec une diffusion linéaire jusqu’à 1,8 SMIC, un salaire à 1,4 SMIC reçoit la moitié de la hausse en % du SMIC.',
  },
  {
    id: 'apu',
    term: 'APU (Administrations Publiques)',
    shortTitle: 'APU',
    category: 'Macroéconomie',
    definition:
      'Ensemble consolidé de l’État, de la Sécurité sociale (URSSAF, retraites complémentaires) et de l’Unédic. Par identité comptable, chaque euro de superbrut se partage exactement entre net disponible du ménage et solde APU direct.',
  },
  {
    id: 'eqtp',
    term: 'EQTP (Équivalent Temps Plein)',
    shortTitle: 'EQTP',
    category: 'Macroéconomie',
    definition:
      'Unité de mesure ramenant les effectifs salariés à des postes à temps plein sur l’année entière (35 h/semaine, 1 820 h/an). Le champ privé français hors agriculture représente environ 17 millions d’EQTP.',
  },
  {
    id: 'prime_activite',
    term: 'Prime d’activité',
    shortTitle: 'Prime d’activité',
    category: 'Revenus & Fiscalité',
    definition:
      'Prestation sociale mensuelle versée par la CAF pour compléter les bas revenus d’activité. Sa dégressivité (pente effective de ~40 % du revenu net social) amortit partiellement les hausses de salaire brut près du SMIC.',
    example:
      'Lorsque le SMIC brut augmente de +190 €/m, la Prime d’activité d’un célibataire baisse d’environ 60 €/m.',
  },
  {
    id: 'decote_ir',
    term: 'Décote d’Impôt sur le Revenu',
    shortTitle: 'Décote IR',
    category: 'Revenus & Fiscalité',
    definition:
      'Mécanisme qui annule ou allège l’impôt brut des foyers modestes à l’entrée du barème progressif (plafond 897 € seul / 1 483 € couple, pente 45,25 % en 2026). Tant que la décote joue, le taux marginal d’IR effectif est majoré d’un facteur 1,4525.',
  },
  {
    id: 'retour_tva',
    term: 'Retour TVA & PMC',
    shortTitle: 'Retour TVA / PMC',
    category: 'Macroéconomie',
    definition:
      'Recette fiscale indirecte générée lorsque les ménages consomment une partie de leur gain de pouvoir d’achat (Propension Marginale à Consommer, décroissante de 95 % à 1 SMIC à 50 % à 5 SMIC), taxée en moyenne à 12 % de TVA.',
  },
  {
    id: 'effet_is',
    term: 'Effet Impôt sur les Sociétés (IS)',
    shortTitle: 'Effet IS',
    category: 'Macroéconomie',
    definition:
      'Les salaires et cotisations étant déductibles du résultat imposable, une hausse de la masse salariale réduit l’IS collecté auprès des entreprises bénéficiaires (taux normal 25 % × 70 % d’entreprises profitables = 17,5 % effectif) ; inversement, un gain d’aubaine augmente l’IS.',
  },
  {
    id: 'surcotisation_marginale',
    term: 'Surcotisation patronale marginale',
    shortTitle: 'Surcotisation marginale',
    category: 'Allègements & Cotisations',
    definition:
      'Cotisation patronale additionnelle appliquée uniquement à la fraction du salaire brut qui dépasse un seuil donné (ex. 2,5 SMIC). Contrairement à un effet de seuil, elle est continue au franchissement : le premier euro au-dessus du seuil n’est taxé qu’au taux marginal.',
    example:
      'À 10 % au-delà de 2,5 SMIC, un salaire supérieur de 1 € au seuil paie 0,10 € de surcotisation (et non 10 % du salaire total).',
  },
];

export const GLOSSARY_MAP: Record<GlossaryId, GlossaryEntry> = Object.fromEntries(
  GLOSSARY_ENTRIES.map((e) => [e.id, e]),
) as Record<GlossaryId, GlossaryEntry>;
