/**
 * Installe le blog dans Storyblok (types de contenu + dossier `blog`).
 *
 *   node --env-file=.env scripts/setup-blog-storyblok.mjs              # dry-run
 *   node --env-file=.env scripts/setup-blog-storyblok.mjs --apply      # crée/MAJ composants + dossier blog
 *   node --env-file=.env scripts/setup-blog-storyblok.mjs --apply --seed  # + 2 articles d'exemple (brouillons)
 *
 * Les composants sont mis à jour par nom : les IDs de champs existants sont
 * conservés et les champs ajoutés à la main dans Storyblok ne sont pas écrasés.
 */
import { randomBytes, randomUUID } from 'node:crypto';

const SPACE = process.env.STORYBLOK_SPACE_ID;
const TOKEN = process.env.STORYBLOK_MANAGEMENT_TOKEN;
const API = `https://mapi.storyblok.com/v1/spaces/${SPACE}`;
const APPLY = process.argv.includes('--apply');
const SEED = process.argv.includes('--seed');

if (!SPACE || !TOKEN) {
  console.error('STORYBLOK_SPACE_ID et STORYBLOK_MANAGEMENT_TOKEN sont requis.');
  process.exit(1);
}

const headers = {
  'Content-Type': 'application/json',
  Authorization: TOKEN,
};

const sleep = (ms = 260) => new Promise((resolve) => setTimeout(resolve, ms));

async function api(path, options = {}, attempt = 0) {
  const res = await fetch(`${API}${path}`, { ...options, headers });
  const text = await res.text();
  if (res.status === 429 && attempt < 8) {
    const retryAfter = Number(res.headers.get('retry-after') || 0);
    const wait = Math.max(retryAfter * 1000, 450 * (attempt + 1));
    console.log(`  … rate limit, nouvelle tentative dans ${wait} ms`);
    await sleep(wait);
    return api(path, options, attempt + 1);
  }
  if (!res.ok) {
    throw new Error(`${options.method || 'GET'} ${path} -> ${res.status} ${text.slice(0, 1200)}`);
  }
  return text ? JSON.parse(text) : null;
}

async function listAllStories() {
  const all = [];
  for (let page = 1; ; page += 1) {
    const data = await api(`/stories?per_page=100&page=${page}`);
    all.push(...(data.stories ?? []));
    if ((data.stories ?? []).length < 100) break;
  }
  return all;
}

async function listComponents() {
  const data = await api('/components?per_page=100');
  return data.components ?? [];
}

const fieldId = () => randomBytes(16).toString('base64url').slice(0, 22);

// ---------------------------------------------------------------------------
// Schémas
// ---------------------------------------------------------------------------

const text = (display_name, description) => ({
  type: 'text',
  display_name,
  ...(description ? { description } : {}),
});
const area = (display_name, description) => ({
  type: 'textarea',
  display_name,
  ...(description ? { description } : {}),
});
const rich = (display_name, description) => ({
  type: 'richtext',
  display_name,
  ...(description ? { description } : {}),
});
const bool = (display_name, description) => ({
  type: 'boolean',
  display_name,
  ...(description ? { description } : {}),
});
const asset = (display_name, description) => ({
  type: 'asset',
  display_name,
  filetypes: ['images'],
  ...(description ? { description } : {}),
});
const bloks = (display_name, whitelist, description) => ({
  type: 'bloks',
  display_name,
  restrict_components: true,
  component_whitelist: whitelist,
  ...(description ? { description } : {}),
});
const multilink = (display_name, description) => ({
  type: 'multilink',
  display_name,
  restrict_content_types: false,
  ...(description ? { description } : {}),
});
const datetime = (display_name, description) => ({
  type: 'datetime',
  display_name,
  ...(description ? { description } : {}),
});

const componentDefs = [
  {
    name: 'blog_faq_item',
    display: 'Question FAQ (blog)',
    preview: 'question',
    fields: {
      question: text('Question'),
      answer: rich('Réponse'),
    },
  },
  {
    name: 'blog_rich_text',
    display: 'Texte riche (blog)',
    preview: null,
    fields: {
      text: rich('Texte'),
    },
  },
  {
    name: 'blog_cta',
    display: 'CTA dans l’article',
    preview: 'title',
    fields: {
      eyebrow: text('Surtitre (optionnel)'),
      title: text('Titre'),
      text: area('Texte (optionnel)'),
      primary_label: text('Bouton principal — libellé'),
      primary_link: multilink('Bouton principal — lien'),
      secondary_label: text('Bouton secondaire — libellé (optionnel)'),
      secondary_link: multilink('Bouton secondaire — lien'),
    },
  },
  {
    name: 'blog_article',
    display: 'Article de blog',
    preview: 'title',
    fields: {
      title: text('Titre'),
      excerpt: area(
        'Accroche / extrait',
        'Affichée sur la liste des articles et utilisée comme meta description par défaut.'
      ),
      cover: asset('Image de couverture', 'Optionnelle. Utilisée aussi pour le partage social.'),
      published_at: datetime(
        'Date de publication',
        'Utilisée pour le tri chronologique et l’affichage. Si vide, la date de première publication Storyblok est utilisée.'
      ),
      show_toc: {
        ...bool(
          'Afficher le sommaire',
          'Génère automatiquement un sommaire à partir des titres H2/H3 du contenu.'
        ),
        default_value: true,
      },
      body: bloks(
        'Contenu de l’article',
        ['blog_rich_text', 'blog_cta'],
        'Ajoute des blocs de texte et des CTA où tu veux dans l’article. Utilise les styles Titre 2 et Titre 3 pour structurer l’article et alimenter le sommaire.'
      ),
      faq_items: bloks(
        'FAQ (optionnel)',
        ['blog_faq_item'],
        'Questions fréquentes affichées en fin d’article.'
      ),
      author_avatar: asset(
        'Auteur — avatar',
        'Photo de profil affichée dans le bloc auteur. Optionnelle : les initiales servent de repli.'
      ),
      author_name: text('Auteur — nom'),
      author_title: text('Auteur — titre / rôle'),
      author_url: multilink('Auteur — lien vers son site'),
      author_bio: area('Auteur — bio (optionnel)'),
      seo_title: text(
        'Title SEO (balise title)',
        'Si vide, le titre de l’article suivi de « — Blog Pragma » est utilisé.'
      ),
      meta_description: area(
        'Meta description',
        'Si vide, l’accroche / extrait de l’article est utilisée.'
      ),
      canonical: multilink('URL canonique', 'Si vide, l’URL de l’article est utilisée.'),
      robots: text(
        'Balise robots',
        'Valeurs possibles : all, noindex, nofollow, etc. Par défaut : all.'
      ),
      og_image: asset('Image Open Graph', 'Si vide, l’image de couverture est utilisée.'),
      schema: area(
        'Données structurées JSON-LD',
        'Script JSON pour schema.org (sans balise <script>). S’il est renseigné, remplace le schema généré automatiquement (BlogPosting + FAQ).'
      ),
      'tab-seo': {
        type: 'tab',
        display_name: 'SEO',
        keys: ['seo_title', 'meta_description', 'canonical', 'robots', 'og_image', 'schema'],
      },
    },
  },
];

// ---------------------------------------------------------------------------
// Contenu d'exemple (brouillons)
// ---------------------------------------------------------------------------

const uid = () => randomUUID();
const blok = (component, data) => ({ _uid: uid(), component, ...data });
const para = (value) => ({ type: 'paragraph', content: [{ type: 'text', text: value }] });
const heading = (level, value) => ({
  type: 'heading',
  attrs: { level },
  content: [{ type: 'text', text: value }],
});
const bullets = (items) => ({
  type: 'bullet_list',
  content: items.map((item) => ({ type: 'list_item', content: [para(item)] })),
});
const quote = (value) => ({ type: 'blockquote', content: [para(value)] });
const doc = (...content) => ({ type: 'doc', content });
const contentBlocks = (...content) => [blok('blog_rich_text', { text: doc(...content) })];
const multilinkValue = (url) => ({
  id: '',
  url,
  linktype: 'url',
  fieldtype: 'multilink',
  cached_url: url,
});

const seedStories = [
  {
    slug: 'pourquoi-ton-site-ne-convertit-pas',
    name: 'Pourquoi ton site internet ne convertit pas (et comment y remédier)',
    content: {
      component: 'blog_article',
      title: 'Pourquoi ton site internet ne convertit pas (et comment y remédier)',
      excerpt:
        'Tu as du trafic, mais peu de prises de contact ? Voici les 4 freins les plus fréquents sur un site de formateur ou de freelance, et comment les corriger sans tout refaire.',
      cover: null,
      published_at: '2026-11-18 09:00:00',
      show_toc: true,
      body: contentBlocks(
        para(
          'Un site qui reçoit des visites sans générer de demandes n’est pas forcément un mauvais site. C’est souvent un site qui raconte la mauvaise histoire, au mauvais endroit. La bonne nouvelle : les corrections les plus efficaces ne demandent pas une refonte complète.'
        ),
        heading(2, '1. Un message qui parle de toi, pas de ton client'),
        para(
          'La plupart des pages d’accueil commencent par « je suis coach », « je suis graphiste » ou « j’accompagne les entreprises ». Ton visiteur, lui, cherche quelqu’un qui comprend son problème. Commence par le résultat que tu lui permets d’obtenir.'
        ),
        heading(2, '2. Une page d’accueil qui raconte trop de choses'),
        para(
          'Quand tout est mis en avant, rien ne ressort. Une page d’accueil efficace répond à trois questions en quelques secondes : pour qui c’est, quel problème tu résous et quelle est l’étape suivante.'
        ),
        heading(3, 'Le test des 5 secondes'),
        para(
          'Montre ta page d’accueil à quelqu’un pendant 5 secondes, puis demande-lui à qui tu t’adresses et ce qu’il doit faire ensuite. S’il hésite, simplifie.'
        ),
        heading(2, '3. Un seul chemin vers la prise de contact'),
        para(
          'Plus tu proposes de boutons différents, plus tu dilues l’action. Choisis un objectif principal pour ta page et fais-le dominer :'
        ),
        bullets([
          'Un bouton principal visible dès le premier écran.',
          'Une preuve de crédibilité juste à côté (témoignage, résultat, logo).',
          'Une page de contact courte, sans question inutile.',
        ]),
        heading(2, '4. Des preuves concrètes, pas des promesses'),
        para(
          'Les adjectifs rassurent moins que les faits. Remplace « accompagnement sur mesure » par un exemple précis : ce que tu as compris, ce que tu as livré, ce que ça a changé pour ton client.'
        ),
        quote('Un bon site ne cherche pas à tout dire. Il rend l’étape suivante évidente.'),
        heading(2, 'Par où commencer ?'),
        para(
          'Commence par réécrire le premier écran de ta page d’accueil, puis vérifie que chaque page mène vers une seule action claire. Tu peux déjà mesurer l’effet sur tes demandes de contact en quelques semaines.'
        )
      ),
      faq_items: [
        blok('blog_faq_item', {
          question: 'Combien de temps faut-il pour refondre son site ?',
          answer: doc(
            para(
              'Tout dépend du périmètre. Corriger le message et les appels à l’action peut prendre quelques jours. Une refonte complète avec identité visuelle et contenus se planifie plutôt sur plusieurs semaines.'
            )
          ),
        }),
        blok('blog_faq_item', {
          question: 'Faut-il un site parfait pour commencer à vendre ?',
          answer: doc(
            para(
              'Non. Un site clair, crédible et à jour suffit pour commencer. Tu l’amélioreras ensuite avec les retours de tes premiers prospects et clients.'
            )
          ),
        }),
        blok('blog_faq_item', {
          question: 'Comment savoir si mon site manque de clarté ?',
          answer: doc(
            para(
              'Demande à trois personnes extérieures de te dire en 5 secondes à qui tu t’adresses et quelle action elles feraient. Si leurs réponses divergent, retravaille priorité et hiérarchie.'
            )
          ),
        }),
      ],
      author_name: 'Manon Fayard',
      author_title: 'Fondatrice de Pragma — Communication et vente',
      author_url: multilinkValue('https://annmof.fr/'),
      author_bio:
        'Plus de 70 entreprises accompagnées sur leur positionnement et leurs contenus. Elle t’aide à clarifier ce que tu proposes et à qui.',
    },
  },
  {
    slug: 'trouver-son-positionnement-sans-se-fermer-des-portes',
    name: 'Trouver son positionnement quand on a peur de se fermer des portes',
    content: {
      component: 'blog_article',
      title: 'Trouver son positionnement quand on a peur de se fermer des portes',
      excerpt:
        'Choisir une niche fait peur. Pourtant, un positionnement clair attire plus de clients qu’un discours qui essaie de parler à tout le monde. Voici comment trancher sans regret.',
      cover: null,
      published_at: '2026-11-05 09:00:00',
      show_toc: true,
      body: contentBlocks(
        para(
          '« Et si je me fermais des portes ? » C’est la question qui revient dès qu’on parle de cible ou de niche. Elle part d’une bonne intention, mais elle conduit souvent à parler à tout le monde… et à ne convaincre personne.'
        ),
        heading(2, 'Un positionnement n’est pas une prison'),
        para(
          'Se positionner, ce n’est pas jurer de ne plus jamais travailler avec un autre profil. C’est choisir le problème que tu résous le mieux aujourd’hui, pour que les bons clients te reconnaissent immédiatement.'
        ),
        heading(2, 'Les 3 signaux d’un positionnement flou'),
        bullets([
          'Tes prospects te demandent « concrètement, tu fais quoi ? »',
          'Tu attires des demandes très différentes, qui demandent chacune un devis différent.',
          'Tu hésites à publier peur de réduire ton audience.',
        ]),
        heading(2, 'Comment trancher sans se tromper'),
        heading(3, '1. Regarde tes meilleurs projets'),
        para(
          'Repère les clients avec qui ça s’est bien passé et ce qu’ils avaient en commun. Le bon positionnement est souvent déjà là, dans tes résultats.'
        ),
        heading(3, '2. Formule une promesse claire'),
        para(
          'Une phrase simple du type : « J’aide [qui] à [résultat] sans [frein principal] ». Teste-la à l’oral avant de la graver sur ton site.'
        ),
        heading(3, '3. Vérifie avec le marché'),
        para(
          'Parle à cinq personnes de ta cible. Tu n’as pas besoin de leur demander si l’idée est bonne : demande-leur comment elles vivent le problème aujourd’hui.'
        ),
        quote(
          'Plus ton positionnement est clair, moins tu as besoin de convaincre. Les bons clients se reconnaissent.'
        ),
        heading(2, 'Et si ça évolue ?'),
        para(
          'Un positionnement se révise. Tu peux commencer avec une cible précise, mesurer ce qui fonctionne puis élargir progressivement. Mieux vaut un cap clair qui évolue qu’un flou confortable.'
        )
      ),
      faq_items: [
        blok('blog_faq_item', {
          question: 'Est-ce que je peux garder mes anciens clients ou projets hors cible ?',
          answer: doc(
            para(
              'Oui. Ton positionnement dit surtout ce que tu montres et à qui tu parles en priorité. Il ne t’interdit pas d’accepter une mission qui te convient.'
            )
          ),
        }),
        blok('blog_faq_item', {
          question: 'Combien de temps pour valider son positionnement ?',
          answer: doc(
            para(
              'Une première version claire peut se poser en quelques jours. La validation se fait ensuite sur le terrain, en observant tes conversations et tes signatures.'
            )
          ),
        }),
      ],
      author_name: 'Camille Gillet',
      author_title: 'Consultante en storytelling de marque',
      author_url: multilinkValue('https://camillegillet.com/'),
      author_bio:
        'Auteure du Pouvoir du storytelling chez Eyrolles, freelance depuis 11 ans. Elle t’aide à trouver un récit de marque qui te ressemble et qui se retient.',
    },
  },
];

// ---------------------------------------------------------------------------
// Exécution
// ---------------------------------------------------------------------------

if (!APPLY) {
  console.log('\nComposants :');
  for (const def of componentDefs) console.log(`  - ${def.name} (${def.display})`);
  console.log('\nDossier : blog');
  console.log(
    '\nMigration : les articles existants avec un corps richtext seront convertis en blocs (texte riche).'
  );
  if (SEED) {
    console.log('\nArticles d’exemple (brouillons) :');
    for (const story of seedStories) console.log(`  - blog/${story.slug} (${story.name})`);
  }
  console.log('\nDry-run uniquement. Ajoute --apply pour écrire dans Storyblok.');
  process.exit(0);
}

const groups = await api('/component_groups');
let group = (groups.component_groups ?? []).find((item) => item.name === 'Blog');
if (!group) {
  const created = await api('/component_groups', {
    method: 'POST',
    body: JSON.stringify({ component_group: { name: 'Blog' } }),
  });
  group = created.component_group;
  console.log('Groupe Blog créé.');
}

const existingComponents = await listComponents();
const existingByName = new Map(existingComponents.map((component) => [component.name, component]));

for (const def of componentDefs) {
  const existing = existingByName.get(def.name);
  const schema = {};
  let position = 0;
  for (const [key, field] of Object.entries(def.fields)) {
    schema[key] = {
      ...field,
      pos: position++,
      id: existing?.schema?.[key]?.id || fieldId(),
    };
  }
  // Préserve les champs ajoutés à la main après le premier passage.
  for (const [key, field] of Object.entries(existing?.schema ?? {})) {
    if (!(key in schema)) schema[key] = field;
  }
  const payload = {
    name: def.name,
    display_name: def.display,
    preview_field: def.preview || null,
    component_group_uuid: group.uuid,
    is_root: def.name === 'blog_article',
    is_nestable: def.name !== 'blog_article',
    schema,
  };
  if (existing) {
    await api(`/components/${existing.id}`, {
      method: 'PUT',
      body: JSON.stringify({ component: payload }),
    });
    console.log(`Composant MAJ: ${def.name}`);
  } else {
    await api('/components', {
      method: 'POST',
      body: JSON.stringify({ component: payload }),
    });
    console.log(`Composant créé: ${def.name}`);
  }
  await sleep();
}

let allStories = await listAllStories();
let folder = allStories.find((story) => story.is_folder && story.full_slug === 'blog');

if (!folder) {
  const created = await api('/stories', {
    method: 'POST',
    body: JSON.stringify({
      story: {
        name: 'Blog',
        slug: 'blog',
        is_folder: true,
        parent_id: 0,
        content: {
          content_types: [],
          lock_subfolders_content_types: false,
        },
      },
    }),
  });
  folder = created.story;
  console.log(`Dossier créé: blog (${folder.id})`);
  try {
    await api(`/stories/${folder.id}/publish`, { method: 'POST' });
  } catch {
    await api(`/stories/${folder.id}/publish`);
  }
  await sleep();
  allStories = await listAllStories();
} else {
  console.log(`Dossier déjà présent: blog (${folder.id})`);
}

// Migration : les premiers articles stockaient leur contenu dans un champ
// richtext `body`. Le champ est désormais une liste de blocs (texte riche + CTA).
let migrated = 0;
for (const summary of allStories) {
  if (summary.is_folder || !summary.full_slug?.startsWith('blog/')) continue;
  const { story } = await api(`/stories/${summary.id}`);
  const content = story?.content;
  if (!content || content.component !== 'blog_article') continue;
  const body = content.body;
  if (Array.isArray(body)) continue;
  if (!body || typeof body !== 'object') continue;

  const blocks = [{ _uid: uid(), component: 'blog_rich_text', text: body }];
  await api(`/stories/${story.id}`, {
    method: 'PUT',
    body: JSON.stringify({
      story: {
        name: story.name,
        content: { ...content, body: blocks },
      },
    }),
  });
  console.log(`Article migré vers les blocs de contenu: ${story.full_slug}`);
  migrated += 1;
  await sleep();
}
if (migrated === 0) console.log('Aucun article à migrer.');

if (SEED) {
  const slugs = new Set(allStories.map((story) => story.full_slug));
  for (const seed of seedStories) {
    const fullSlug = `blog/${seed.slug}`;
    if (slugs.has(fullSlug)) {
      console.log(`Article d’exemple ignoré (déjà existant): ${fullSlug}`);
      continue;
    }
    const created = await api('/stories', {
      method: 'POST',
      body: JSON.stringify({
        story: {
          name: seed.name,
          slug: seed.slug,
          parent_id: folder.id,
          content: seed.content,
        },
      }),
    });
    console.log(`Article d’exemple créé en brouillon: ${fullSlug} (${created.story?.id})`);
    await sleep();
  }
}

console.log('Configuration du blog Storyblok terminée.');
