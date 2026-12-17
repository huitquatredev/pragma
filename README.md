# Pragma Formation

A modern, high-performance website built with [Astro](https://astro.build), [Storyblok](https://storyblok.com) headless CMS, and [Tailwind CSS](https://tailwindcss.com). Deployed on [Vercel](https://vercel.com) with full SEO optimization.

![Astro](https://img.shields.io/badge/Astro-5.17.3-FF6B6B?style=flat&logo=astro)
![Storyblok](https://img.shields.io/badge/Storyblok-7.3.9-09B3AF?style=flat)
![Tailwind CSS](https://img.shields.io/badge/Tailwind%20CSS-4.2.1-38BDF8?style=flat&logo=tailwind-css)
![Vercel](https://img.shields.io/badge/Vercel-Deployed-000000?style=flat&logo=vercel)

## ✨ Features

- **SSR Vercel**: Server-side rendering for the authenticated platform, with an explicitly pre-rendered marketing homepage
- **Supabase Auth**: Email OTP with secure persistent cookies and RLS-protected progress
- **Storyblok Integration**: Visual editor support, dynamic content blocks, draft/published versions
- **Tailwind CSS v4**: Utility-first styling with modern CSS features
- **SEO Optimized**: Meta tags, Open Graph, Twitter Cards, JSON-LD schemas, sitemap
- **Analytics**: Vercel Analytics integration
- **TypeScript**: Full type safety with strict configuration
- **Code Quality**: ESLint + Prettier with Astro-specific rules

## 🚀 Quick Start

### Prerequisites

- Node.js 18+
- npm or pnpm
- Storyblok account (for CMS content)

### Installation

```bash
# Clone the repository
git clone <repository-url>
cd pragma

# Install dependencies
npm install
```

### Environment Variables

Create a `.env` file in the root directory:

```env
# Required
STORYBLOK_TOKEN=your_storyblok_public_token
SITE_URL=https://www.pragma-formation.fr
PUBLIC_SUPABASE_URL=https://your-project.supabase.co
PUBLIC_SUPABASE_PUBLISHABLE_KEY=sb_publishable_xxx

# Stripe checkout (server-only)
STRIPE_SECRET_KEY=sk_live_xxx
STRIPE_WEBHOOK_SECRET=whsec_xxx
STRIPE_PRICE_AUTONOME_ONCE=price_xxx
STRIPE_PRICE_MENTOREE_ONCE=price_xxx
STRIPE_PRICE_MENTOREE_4X=price_xxx

# Supabase service role / secret key (server-only, never exposed to the browser)
SUPABASE_SERVICE_ROLE_KEY=sb_secret_xxx

# Brevo marketing list (server-only)
BREVO_API_KEY=xkeysib-xxx
BREVO_LIST_ID=32

# Optional
STORYBLOK_REGION=eu  # or 'us' for US region
STORYBLOK_SPACE_ID=123456  # required to validate Visual Editor preview requests
IS_PREVIEW=false     # set to 'true' for Storyblok preview mode
STORYBLOK_ENABLE_BRIDGE=false # enable only when a Storyblok story exists for the preview
SITE_NAME=Pragma
```

Use the Supabase **publishable key** (`sb_publishable_...`) for
`PUBLIC_SUPABASE_PUBLISHABLE_KEY`. The legacy `PUBLIC_SUPABASE_ANON_KEY`
is still accepted as a temporary fallback for existing local environments.

OTP requests are restricted to addresses found in
`public.pragma_inscriptions.email` or `public.pragma_inscriptions.email_discord`.
Apply `supabase/migrations/002_eligible_otp.sql` after `001_learning.sql`.

For local PKCE testing, request the OTP and open the email link in the same
browser and on the same hostname used for the request. Do not switch between
`localhost` and `127.0.0.1`, and do not copy the link to another browser/device.

`SITE_URL` must be the public origin of the site (`https://www.pragma-formation.fr`),
both locally and on Vercel. It sets Astro's `site` option and the trusted hosts
for form POSTs; a missing or placeholder value breaks every form submission and
sends magic links to the wrong host. Magic links land on `/auth/callback`, so add
`https://www.pragma-formation.fr/auth/callback` to the Supabase Auth **Redirect
URLs** allowlist.

Supabase session cookies are HTTP-only and configured to persist for seven days.
When a valid session cookie is present, visiting `/login` redirects directly to
`/dashboard`.

### Stripe checkout

The purchase page (`/acheter`) posts to `/api/checkout`, which creates a Stripe
Checkout Session. After payment, the webhook at `/api/stripe/webhook`:

1. adds or updates the buyer in `public.pragma_inscriptions`;
2. adds the buyer to the Brevo list configured by `BREVO_LIST_ID` (32 by default);
3. records the payment in Stripe metadata and, for the Mentorée 4x price,
   schedules the end of the subscription after 4 monthly payments.

Autonome is one-off payment only; the 4x subscription is available on the
Mentorée formula.

Apply `supabase/migrations/005_stripe_checkout.sql` and
`supabase/migrations/006_brevo_sync.sql` in the Supabase SQL editor before going
live. Then configure the three price IDs, the service-role key and the Brevo API
key in Vercel (see the environment block above).

In the Stripe dashboard, create a webhook endpoint pointing to
`https://www.pragma-formation.fr/api/stripe/webhook` and subscribe to:

- `checkout.session.completed`
- `checkout.session.async_payment_succeeded`
- `invoice.paid`
- `invoice.payment_failed`
- `customer.subscription.updated`
- `customer.subscription.deleted`

Copy the endpoint signing secret into `STRIPE_WEBHOOK_SECRET`. For local testing,
run `stripe listen --forward-to localhost:4321/api/stripe/webhook` and use the
CLI signing secret.

The Brevo API key is sent in the `api-key` header and the contact is added with
`updateEnabled: true`, so an existing contact is updated instead of duplicated.
`BREVO_LIST_ID` is optional and defaults to `32`.

Resend is still used for the contact form and the livrable notifications. Use an
address on a domain verified in Resend for `RESEND_FROM`; the
`onboarding@resend.dev` test sender only delivers to the Resend account owner.

### Development

```bash
# Start development server
npm run dev

# Start development server with preview mode (Storyblok visual editor)
IS_PREVIEW=true npm run dev
```

The development server runs at `http://localhost:4321`.

## 📁 Project Structure

```
pragma/
├── public/                    # Static assets
│   ├── favicon.ico
│   └── favicon.svg
├── src/
│   ├── components/
│   │   └── storyblok/        # Storyblok components
│   │       └── StoryblokFallback.astro
│   ├── layouts/
│   │   ├── Head.astro        # SEO meta tags & analytics
│   │   ├── Layout.astro      # Main layout wrapper
│   │   └── SkipLink.astro    # Accessibility skip link
│   ├── pages/
│   │   └── [...slug].astro   # Dynamic catch-all route
│   └── styles/
│       └── global.css        # Global styles
├── astro.config.mjs          # Astro configuration
├── eslint.config.js          # ESLint configuration
├── package.json              # Dependencies
└── tsconfig.json             # TypeScript configuration
```

## 🧞 Commands

| Command                | Action                                     |
| ---------------------- | ------------------------------------------ |
| `npm install`          | Install dependencies                       |
| `npm run dev`          | Start local dev server at `localhost:4321` |
| `npm run build`        | Build production site to `./dist/`         |
| `npm run preview`      | Preview production build locally           |
| `npm run lint`         | Run ESLint to check code                   |
| `npm run lint:fix`     | Fix ESLint issues automatically            |
| `npm run format`       | Format code with Prettier                  |
| `npm run format:check` | Check code formatting                      |

## 🔧 Configuration

### Storyblok Setup

1. Create a new Space in [Storyblok](https://app.storyblok.com)
2. Get your **Public Token** from Settings > API Keys
3. Configure the token in your `.env` file
4. Create a "Page" content type in Storyblok

### Astro Configuration

Key settings in [`astro.config.mjs`](astro.config.mjs):

- **Output Mode**: Hybrid (SSR for preview, static for production)
- **Adapter**: Vercel with web analytics
- **Integrations**: Storyblok, Tailwind CSS, Sitemap
- **Storyblok Components**: Map Storyblok blocks to Astro components

### Vercel Deployment

The project is configured for Vercel deployment:

1. Connect your repository to Vercel
2. Add environment variables in Vercel dashboard:
   - `STORYBLOK_TOKEN`
   - `SITE_URL`
   - `STORYBLOK_REGION`
3. Deploy automatically on push

For preview deployments (visual editor support), configure a Vercel Preview URL in Storyblok Settings > Visual Editor.

### Storyblok preview deployment

The preview deployment is the one built with `IS_PREVIEW=true` (e.g.
`https://pragma-iota.vercel.app`). In that mode the application:

- only serves requests signed by the Storyblok Visual Editor (see below),
- sends `X-Robots-Tag: noindex, nofollow, noarchive, nosnippet` and a
  `<meta name="robots" content="noindex, nofollow, noarchive">` on every page,
- serves a `robots.txt` with `Disallow: /` and explicit groups for AI crawlers,
- answers known AI scrapers with a `404` at the middleware level,
- generates no sitemap URLs.

**Access control (no paid Vercel plan needed).** Storyblok signs every
Visual Editor iframe URL with `_storyblok_tk` parameters. The `token`
parameter is not the preview token itself: it is
`sha1(space_id:preview_access_token:timestamp)`, valid for one hour. The
middleware recomputes that hash with the preview token from the environment
and answers `404` when it does not match, so opening the preview domain
directly shows nothing. The proof is kept in an HttpOnly cookie so
navigation inside the editor keeps working.

The check uses the two values already configured for Storyblok:

- `STORYBLOK_SPACE_ID` — the numeric space ID;
- `STORYBLOK_TOKEN` — the space's **Preview** access token (not the public
  token, and not the account-level management token).

No extra variable is needed. The management token is only used by local
scripts and never on Vercel. If the space has no Preview access token, the
editor sends an empty signature and the preview is blocked. `localhost` and
`127.0.0.1` are exempt while running `astro dev`, so local development stays
usable. In browsers that block third-party cookies (Safari), in-iframe link
navigation may ask for a reload; switching stories in the editor still works
because Storyblok regenerates the signed URL.

If you later upgrade to a paid Vercel plan, **Deployment Protection** with a
**Protection Bypass for Automation** secret is still a useful extra layer:
append `?x-vercel-protection-bypass=<secret>&x-vercel-set-bypass-cookie=samesitenone`
to the Visual Editor preview URL.

## ✍️ Blog

Le blog est alimenté par Storyblok et rendu par Astro :

- `/blog` liste tous les articles `blog_article` du dossier `blog`, du plus récent au plus ancien (tri sur `published_at`, avec repli sur la date de première publication Storyblok).
- `/blog/[...slug]` rend un article avec son contenu (blocs de texte riche et CTA insérables où l'on veut), son sommaire généré depuis les titres H2/H3 (activable/désactivable via `show_toc`), sa FAQ optionnelle, un bloc auteur en fin d'article (nom, titre, bio optionnelle, lien vers son site) et des champs SEO dédiés (title, meta description, canonical, robots, image Open Graph, JSON-LD).

Le script [`scripts/setup-blog-storyblok.mjs`](scripts/setup-blog-storyblok.mjs) installe les types de contenu et le dossier `blog` dans Storyblok :

```bash
node --env-file=.env scripts/setup-blog-storyblok.mjs           # dry-run
node --env-file=.env scripts/setup-blog-storyblok.mjs --apply   # composants + dossier blog
node --env-file=.env scripts/setup-blog-storyblok.mjs --apply --seed # + 2 articles d'exemple en brouillon
```

### Modèle de contenu du blog

| Composant             | Champ                                                                                            | Type                        | Rôle                                                                   |
| --------------------- | ------------------------------------------------------------------------------------------------ | --------------------------- | ---------------------------------------------------------------------- |
| `blog_article` (root) | `title`                                                                                          | Text                        | Titre de l'article                                                     |
|                       | `excerpt`                                                                                        | Textarea                    | Accroche de la liste et meta description                               |
|                       | `cover`                                                                                          | Asset                       | Image de couverture optionnelle                                        |
|                       | `published_at`                                                                                   | Datetime                    | Date affichée et utilisée pour le tri chronologique                    |
|                       | `show_toc`                                                                                       | Boolean                     | Affiche le sommaire généré depuis les titres H2/H3 (activé par défaut) |
|                       | `body`                                                                                           | Bloks                       | Blocs de contenu : texte riche et CTA insérables dans l'article        |
|                       | `faq_items`                                                                                      | Bloks                       | Questions fréquentes optionnelles (`blog_faq_item`)                    |
|                       | `author_avatar`                                                                                  | Asset                       | Avatar de l'auteur (initiales en repli si vide)                        |
|                       | `author_name`                                                                                    | Text                        | Nom de l'auteur                                                        |
|                       | `author_title`                                                                                   | Text                        | Titre / rôle de l'auteur                                               |
|                       | `author_url`                                                                                     | Multilink                   | Lien vers le site de l'auteur                                          |
|                       | `author_bio`                                                                                     | Textarea                    | Bio optionnelle de l'auteur                                            |
|                       | `seo_title`                                                                                      | Text                        | Balise title (repli : titre de l'article + « — Blog Pragma »)          |
|                       | `meta_description`                                                                               | Textarea                    | Meta description (repli : accroche / extrait)                          |
|                       | `canonical`                                                                                      | Multilink                   | URL canonique (repli : URL de l'article)                               |
|                       | `robots`                                                                                         | Text                        | Balise robots (défaut : `all`)                                         |
|                       | `og_image`                                                                                       | Asset                       | Image Open Graph (repli : image de couverture)                         |
|                       | `schema`                                                                                         | Textarea                    | JSON-LD personnalisé (repli : BlogPosting + FAQ générés)               |
| `blog_rich_text`      | `text`                                                                                           | Richtext                    | Bloc de texte riche de l'article                                       |
| `blog_cta`            | `eyebrow`, `title`, `text`, `primary_label`, `primary_link`, `secondary_label`, `secondary_link` | Text / Textarea / Multilink | Bloc CTA insérable dans le contenu de l'article                        |
| `blog_faq_item`       | `question`                                                                                       | Text                        | Question                                                               |
|                       | `answer`                                                                                         | Richtext                    | Réponse                                                                |

## 🔍 SEO Features

The project includes comprehensive SEO optimization:

- **Meta Tags**: Title, description, robots
- **Open Graph**: Title, description, image, locale, site name
- **Twitter Cards**: Do Not Track flag
- **JSON-LD**: Schema markup support
- **Sitemap**: Automatic sitemap generation
- **Canonical URLs**: Automatic canonical link tags

All SEO data is pulled dynamically from Storyblok content fields.

## 📝 Storyblok Schema

Expected content fields for Page content type:

| Field         | Type     | Description                      |
| ------------- | -------- | -------------------------------- |
| `title`       | Text     | Page title                       |
| `description` | Textarea | Meta description                 |
| `robots`      | Text     | Robots meta tag (default: "all") |
| `ogImage`     | Asset    | Open Graph image                 |
| `ogImageAlt`  | Text     | Open Graph image alt text        |
| `canonical`   | Text     | Canonical URL                    |
| `schema`      | JSON     | JSON-LD schema markup            |

## 🏗️ Architecture

### Rendering Modes

- **Production** (`IS_PREVIEW=false`): Static Site Generation (SSG)
  - All pages pre-rendered at build time
  - Fastest performance, cached globally
- **Preview** (`IS_PREVIEW=true`): Server-Side Rendering (SSR)
  - Dynamic rendering for Storyblok visual editor
  - Real-time content updates

### Dynamic Routing

The [`[...slug].astro`](src/pages/[...slug].astro) file handles all routes:

- Fetches stories from Storyblok CDN
- Generates static paths for SSG
- Renders Storyblok components dynamically

## 📄 License

MIT License - feel free to use this project as a starting point for your own.

## 🙏 Acknowledgments

- [Astro](https://astro.build) - The web framework for content-driven websites
- [Storyblok](https://storyblok.com) - Headless CMS with visual editor
- [Tailwind CSS](https://tailwindcss.com) - A utility-first CSS framework
- [Vercel](https://vercel.com) - Develop. Preview. Ship.
