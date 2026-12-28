# Installing Vue.js Theme for Django-Cast

This document provides the instructions on how to install the Vue.js theme for Django-Cast. Please follow the steps below.

## Installation

### 1. Install the theme

To install the Vue.js theme, you will need to run the following command in your command line:

```shell
pip install cast-vue
```

The theme needs Python 3.11 or newer and django-cast 0.2.67 or newer for
feed visibility. With django-cast 0.2.67, podcast feeds can fail when their
episodes use different audio formats.

### 2. Add entries to INSTALLED_APPS

You will need to add `django_vite` and `cast_vue.apps.CastVueConfig`
to your INSTALLED_APPS in your Django settings.

Then, set the DJANGO_VITE_ASSETS_PATH and DJANGO_VITE_DEV_MODE like so:

```python
INSTALLED_APPS = [
    ...
    'django_vite',
    'cast_vue.apps.CastVueConfig',
    ...
]

# For production
DJANGO_VITE_ASSETS_PATH = ROOT_DIR.path("staticfiles").path("cast_vue")  # does not matter for development
DJANGO_VITE_MANIFEST_PATH = DJANGO_VITE_ASSETS_PATH.path("manifest.json")
DJANGO_VITE_STATIC_URL_PREFIX = "cast_vue/"  # really important for production!
DJANGO_VITE_DEV_MODE = DEBUG

# For development
DJANGO_VITE_ASSETS_PATH = "need to be set but doesn't matter"
DJANGO_VITE_DEV_MODE = True
```

### 3. Set the theme in Wagtail admin

You can set the theme to `vue` in the Wagtail admin for the
complete site or just one blog.

### End

That's it! You have successfully installed and set up the Vue.js theme
for [`django-cast`](https://github.com/ephes/django-cast).

## Design

The theme is plain Vue with its own CSS and no component or CSS framework. It
looks like a printed journal: one serif typeface for everything, white paper,
ink rules instead of boxes, nearly square corners, and spruce green as the only
colour. A yellow highlighter marks what is active right now (the chapter and
transcript sentence being played, the playing episode in the list, applied
filters). All colours, fonts, radii and widths are custom properties at the
top of `cast_vue/static/src/css/cast_vue/styles.css` (`--cv-*`); a site can
restyle the theme by overriding them in its own stylesheet, for example
`:root { --cv-accent: #7a1f3d; }`.

- **Typeface:** [Literata](https://github.com/googlefonts/literata) (SIL Open
  Font License 1.1) for headings, text and controls. The font files ship with
  the theme and are served from the site's static files, so no request leaves
  the site. See [Fonts](#fonts) for serving them from another host and for
  using a different typeface.
- **Layout:** a page grid with three columns on wide screens: a narrow margin
  for the date and author, the reading column, and a slim column for cover
  pictures. The post list opens with a masthead (title, description, podcast
  apps and follow links, with the podcast cover beside them) and features the
  newest post on the first unfiltered page as the lead story. Post pages and
  Django-rendered pages use the same columns. Below 62rem the margin folds
  into the reading column and the date moves above the title.
  Search stays visible above the posts; the other controls open from the
  "Filters" button at every width (two columns on wide screens). Removable
  chips above the posts show the applied filters and provide a "Clear all"
  action.
- **Post covers** appear as a thumbnail beside the title in lists and on post
  pages. When the shown body starts with the post's own cover image after
  the theme removes the original audio blocks,
  `post_body.html` marks it (`data-leads-with-cover`) and the theme leaves the
  thumbnail out, so the picture appears once.
- For public blogs, the header links to the Django subscribe page: **Subscribe**
  for podcasts, **Feeds** for written blogs (whose page is titled "Feeds").
  Configured follow links (Mastodon, LinkedIn, ...) appear below the podcast
  apps in the masthead, in a "Follow the show" section on the subscribe page
  ("Follow" on the feeds page of a written blog) and in the footer. Podcast archives and episodes offer
  direct app links. When more than three apps are available, phones show the
  first three alongside "More options". Written blogs offer a feed link.
  The subscribe page shows all available apps, including Castro, and recommends
  the format that the most published, public episodes have, so subscribers get
  the whole back catalogue. Among equally complete formats it prefers M4A, then
  MP3, Ogg (OGA), and Opus: AAC sounds better than MP3 at the same file size and
  every common podcast app plays it. Its RSS URL is selectable on a single line. Other
  available formats appear in a compact list. RSS and Atom links for available
  formats and written posts work without JavaScript. The copy buttons copy RSS
  URLs and select the URL for manual copying if clipboard access is unavailable.
- **Theme switching:** the footer's native "Site theme" select shows Vue when
  it renders the page, including during a request-only preview. Use "Keep this
  theme" to save Vue when the session or site default selects a different theme.
  Choosing a theme saves it to the session and reloads the page with that
  choice. The full-page selector aligns its choices to the site grid and marks
  Vue as current when rendered in Vue. Internal archive and detail links keep
  the request-only `theme` and `template_base_dir` parameters when present,
  including when a shared detail URL is opened directly.
- **Filters:** the eight most-used tags appear first with counts. "Find a tag"
  ignores case and accents and shows up to twenty matches. Exact matches come
  first, then prefix matches, then other substring matches. Each group sorts
  by count (highest first) and then by name. "All tags" opens a scrollable
  alphabetical list. Categories get the same finder when there are more than
  eight. The archive groups available months by year. Selecting a month
  applies that month filter. When `CAST_FILTERSET_FACETS` includes `date`
  (the django-cast default), selecting a year filters to that year and reveals
  its months, and readers can also apply a custom range.
  When the facet endpoint returns months and `date` is disabled, year controls
  expand or collapse those months. A new date selection replaces the previous
  one. Facet counts describe the full blog archive. If the facet endpoint fails,
  the post list still shows posts and the available filters. "Sort by" sits
  above the facets and uses newest first by default. Sorting and filtering
  keep a theme preview in the URL so the list can be reloaded in the same theme.
- **States:** loading placeholders, error messages with Retry, and empty
  results are styled. Active filters can still be removed or cleared when
  a post list request fails. Clearing the last filter restores keyboard focus
  to the results summary or Retry. The gallery image viewer is a
  keyboard-operable dialog.
- **Accessibility:** skip link, visible focus, labelled controls, text contrast
  of at least 4.5:1 and control outlines of at least 3:1 in both colour
  schemes, states that never rely on colour alone, and no motion for readers
  who prefer reduced motion.

Django pages can extend `cast/vue/base.html` and fill the `content` block.
They get the same header, colour scheme and reading typography as the post
views, plus a footer with a link to the theme selector. The base also offers
`title`, `description`, `meta`, `head`, `page` (everything inside `<main>`) and
`navigation` blocks, and the empty `site_links` block in the footer for links of
the site itself, such as an imprint. The theme ships
`feed_detail.html`, `transcript.html` and error page templates that use this
shell. The full-page theme selector uses the shell through django-cast's
`select_theme_page.html`.
Django-cast controls which theme's error templates are selected.

### Link previews and search engines

Post and episode pages carry a canonical link and the Open Graph and Twitter
tags of django-cast's `cast/includes/post_social_meta.html`, plus JSON-LD
(`BlogPosting`, or `PodcastEpisode` for episodes). An episode with podcast
audio and a cover image (its own or the blog's) gets a Twitter player card
(`twitter:card=player`) with django-cast's player URL and the stream with its
media type, when django-cast names a stream (`podcast_audio_url`), which then
also appears as `og:audio`. Otherwise the card is `summary_large_image` with a
cover and `summary` without one. Up to 0.2.70 django-cast names only an M4A
file; from 0.2.71 on an episode with only an MP3 has a stream as well.

`post.html` adds these tags to the `meta` block and offers two inner blocks:
`canonical` and `social_meta`. A site template that extends the theme's
`post.html` or `episode.html` and also prints its own canonical or social tags
should override those blocks rather than append to `meta` with
`{{ block.super }}`, or the page carries the tags twice.

The `robots` block of `base.html` prints `noindex, nofollow` when the blog's
`noindex` setting is on, on every Django-rendered page that receives the blog:
the post list, posts, episodes, an episode's transcript page and the feed page.
It sits outside the `meta` block, so overriding `meta` keeps it. django-cast's
older transcript route without an episode (`html-transcript-no-post`) renders
without a blog, so the theme cannot apply the setting there. The error pages
always print `noindex, nofollow`, once.

The subscription UI reads the current django-cast blog, its podcast flag and
its `follow_links` context, falling back to django-cast's blog follow-link
helper. That helper uses `CAST_FOLLOW_LINKS` and the blog email. Configure
`apple_podcasts`, `spotify` and `youtube` for podcast app links, and
`mastodon`, `linkedin`, `github`, `bluesky` and `email` for the footer.
An Apple Podcasts URL with an `/id<digits>` path segment also enables Overcast,
Pocket Casts and Castro. The theme accepts HTTP(S) links and mailto links for
email. Feed URLs come from django-cast's routes. Standalone pages can supply
a feed-page URL through `follow_links.feed_detail` or `default_follow_links.feed_detail`.
Sites can still fill the feed template's `podlove_subscribe_button` block.

### Newsletter

django-cast 0.2.71 adds an email newsletter for blogs and podcasts. The theme
supports it in two places, both without settings of their own:

- `cast/vue/newsletter/base.html` is the shell of django-cast's public
  newsletter pages (signup, confirmation, unsubscribe). They render in the
  theme's layout with header, skip link and footer instead of django-cast's
  standalone page, and always print `<meta name="robots" content="noindex">`
  (`noindex, nofollow` for a `noindex` blog). `<html lang>` names the
  language of the page template django-cast rendered: the newsletter's
  language, or English where django-cast has no templates in it. The shell
  sets it through the `html_lang` block of `base.html`.
- The feed page (`feed_detail.html`) shows a "Newsletter" section with
  django-cast's signup form when the blog's site has the newsletter turned
  on in its newsletter settings. The form posts to the signup page, which
  shows errors and the confirmation hint. It is wrapped in an element whose
  `lang` names the language of the form, determined the same way; it may
  differ from the page's.

The `cast_vue_newsletter_signup_form` tag (in `cast_vue_filters`) imports
django-cast's `cast_newsletter` tag library only when it renders. With an
older django-cast, or while the newsletter is off, it prints nothing and the
feed page stays as it was. The form markup comes from django-cast;
`styles.css` gives its field and button the look of the theme's inputs and
primary buttons (`.cast-newsletter-form`, `.cast-newsletter`).

### Fonts

The bundle contains Literata as four WOFF2 files (upright with the optical-size
axis and italic, each for Latin and Latin Extended; about 300 kB together, of
which a browser loads only the parts a page uses). Until the font has loaded,
text is set in Georgia where the device has it, scaled to Literata's average
width so the layout shifts as little as possible when the font arrives.
The licence text is in `cast_vue/static/src/fonts/literata/OFL.txt`.

- The stylesheet refers to the fonts with relative URLs, so they work under any
  `STATIC_URL`. If static files are served from a different origin than the
  pages (a CDN or bucket), that host must send `Access-Control-Allow-Origin`
  for the font files, and a Content-Security-Policy needs that origin in
  `font-src`. Without either the theme still works and uses the fallback
  serif.
- To use another typeface, load it in the site's stylesheet and set
  `--cv-font-serif` (headings) and `--cv-font-sans` (text and controls; it
  defaults to the serif), for example
  `:root { --cv-font-sans: system-ui, sans-serif; }`.

### Appearance

Open the header's **Appearance** menu and choose **Light**, **Dark**, or
**System**. System is the default and follows changes to the device setting as
they happen. The button shows the current choice. Use the arrow keys to move
through the menu, Enter or Space to choose, and Escape to return to the button.
The same menu is available on Vue and Django-rendered pages with the theme header.

Light and Dark are saved on the current origin under `cast-color-scheme`, the
key shared with cast-react. Choosing System clears the preference. Vue reads
the old `cast-vue:color-scheme` key when the shared key is absent. Choosing any
option clears both legacy keys, `cast-vue:color-scheme` and
`cast-react-color-scheme`. The base template applies a saved
choice as `data-theme` on `<html>` before stylesheets load. Open tabs stay in
sync, and the choice lasts for the current page when storage is unavailable.
When Django 6 provides `csp_nonce` in the template context, the inline appearance
script renders it even as the first consumer, so Django can include the same
nonce in the Content-Security-Policy response header.

### Languages

Pages follow Django's active language. The theme ships a German catalog
(`cast_vue/locale/de/`), so a site with `LANGUAGE_CODE = "de"` shows the whole theme in German.
The texts are English and German; for other languages Django falls back to the
site's `LANGUAGE_CODE`, else to English. To change a text, override it in a
catalog under `LOCALE_PATHS`; the texts of the Vue components have the message
context `cast-vue`.

The components carry their English texts themselves. On pages in another language
`base.html` hands the translations over as JSON (`{% cast_vue_texts %}`, element
`#cast-vue-texts`). A site with its own copy of `base.html` needs that tag before the
`vite_asset` line, and `{% get_current_language as LANGUAGE_CODE %}` before
`<html lang>` when the site does not use Django's i18n context processor: dates
and the label "Current" in the theme chooser follow `<html lang>`. The styleguide for theme developers stays English.

## How the pages work

Django renders every page in full: posts, search, filters, pagination, comments
and the episode's chapters are in the HTML and work without JavaScript. Nothing
runs on Node.js in production. Vue takes over only the elements that need
behaviour ("islands"):

| Element | Component | Without JavaScript |
|---|---|---|
| `data-cv-island="player"` | `AudioPlayer.vue` | title, chapters and download link |
| `data-cv-island="play"` | `PlayButton.vue` | the length of the audio |
| `data-cv-island="comments"` | `CommentThread.vue` | the comments, without the form |
| `data-cv-island="appearance"` | `AppearanceMenu.vue` | the device setting applies |

A template marks the element and hands over the data as JSON:
`<div data-cv-island="play" data-cv-props="{{ button.props|cast_vue_props }}">`.
What stands inside is shown until the component starts (`helpers/islands.ts`).
Gallery thumbnails are links to the large image; the viewer opens them in a
dialog. The filters are links and `GET` forms built from django-cast's filterset
(`cast_vue_list` in `templatetags/cast_vue_page.py`), so every state of the
list has an address.

Links are ordinary page loads. Only while an episode is loaded in the player,
`helpers/pageSwap.ts` fetches the next page itself and exchanges `#cv-app`, the
title and the description, robots and canonical tags, so playback continues
while the reader browses. It crossfades with the View Transitions API unless
the reader prefers reduced motion, restores the scroll position on Back and
Forward, and leaves everything it cannot exchange (another theme, a download,
an error) to the browser. The player bar and the image viewer live in
`#cv-overlays`, outside the exchanged element. A site script that sets up
elements inside the page has to run again after an exchange.

The body of a post comes from the editor. `page_html.py` puts its headings
below the heading of the page or list entry without skipping a level, loads
images and frames when they come into view, and loads the first image of a post
page at once.

### Upgrading from 0.0.30 or older

- `cast/vue/spa.html` and the `data-cv-spa` mount point are gone. A site that
  overrides `spa.html` can remove its copy; what it added belongs in the
  `head` block of `base.html` or in `blog_list_of_posts.html` and `post.html`.
- A site with its own copy of `base.html` needs the elements `#cv-app` and
  `#cv-overlays`. Better extend `cast/vue/base.html` and fill its blocks.
- With a Content-Security-Policy, add the hash of the one inline script (see
  [Content-Security-Policy](#content-security-policy)).
- The CSS classes and custom properties changed with the design.

### Content-Security-Policy

The theme has one inline script; it applies the saved colour scheme before the
page paints. `cast_vue.csp` names its hash, which also fits pages from a cache:

```python
from cast_vue.csp import COLOR_SCHEME_SCRIPT_HASH

SECURE_CSP = {"script-src": [CSP.SELF, COLOR_SCHEME_SCRIPT_HASH], ...}
```

Alternatively, when Django 6 provides `csp_nonce` in the template context, the
script carries the nonce. Everything else comes from the site's static files.

## Development

### Audio player

The theme plays audio with its own small player
(`components/AudioPlayer.vue`, `player/engine.ts`); the Podlove Web Player is
not loaded. `player.html` renders the title, the chapters and the download link
and passes the same data to the component, so the player needs no request to
appear. Lists fetch an episode from django-cast's Podlove-format endpoint when
the reader points at or presses its play button (`player/episode.ts`), and the
player fetches the transcript when it is opened.

- **Post page:** a full player below the title: play/pause, back 15 s and
  forward 30 s, seek bar, playback speed, mute, the chapter list, a searchable
  transcript that follows playback, and a download link. An episode shows its
  own audio there once; other audio blocks play where they stand in the text.
- **Post list:** one play button per audio. The stop of the episode on the line
  shows whether it plays and how far it has been heard, also on a later visit.
- **Player bar:** one audio element serves the whole page. A bar at the bottom
  of the window shows the running episode whenever its full player is not on
  screen.
- Playback speed and the position per episode are remembered in
  `localStorage` (`cast-vue:player`); an episode resumes where it stopped.
- Keyboard, while the focus is inside the player: `K` play/pause, `J`/`L`
  back/forward, `←`/`→` 5 seconds, `M` mute. Lock-screen and headset controls
  work through the Media Session API.

The episode asked for last is the one that plays, even when an earlier request
finishes later. A failed request or an audio error shows a message with Retry.
Only `http(s)` audio, cover and link URLs are used, and titles, chapters and
transcripts are rendered as text, never as HTML.

Seeking needs a media host that answers HTTP range requests (any production
web server or object store does; Django's `runserver` does not).

### Run Vite Development Server

```shell
npx vite
```

Then the vue app will be available at `http://localhost:8000`, the
url of the django app. If there's nothing to see, the actual port of vite
dev server (5173, was 3000 some time ago) and the port `django-vite` uses
(5173) might be different. Set `CAST_VUE_VITE_PORT` to the port django-vite
expects for this theme.

### Styleguide with local demo data

django-cast's development styleguide renders this theme's `Styleguide.vue`
(typography, buttons, filter form, post list, one post with media and
comments, error texts) from a synthetic data set it creates itself. Use the
example project of a django-cast checkout next to this one
(`../django-cast`); its development settings add `../cast-vue` to the Python
path and register the theme. In the django-cast checkout:

```shell
cd example
export CAST_STYLEGUIDE_REMOTE_MEDIA=0  # generated tone, video and images, no downloads
export CAST_VITE_DEV_MODE=0 CAST_BOOTSTRAP5_VITE_DEV_MODE=0
uv run python manage.py migrate
uv run python manage.py createsuperuser
uv run python manage.py runserver
```

and in this checkout start the Vite server on the port the example project
expects for this theme:

```shell
CAST_VUE_VITE_PORT=5175 npx vite
```

The example settings enable the development tools (`CAST_ENABLE_DEV_TOOLS`,
formerly `CAST_ENABLE_STYLEGUIDE`); without them the route answers 404. Log
in with the staff account, then open
`http://localhost:8000/cast/styleguide/?theme=vue`. The first request seeds
`/styleguide-blog/` with synthetic posts, a podcast episode and comments
owned by an inactive `styleguide` account. The Theme menu at the top reloads
the page in another theme and keeps the query parameters the page was opened
with. Check the page at 320 px and on a desktop width in light and dark mode;
the section links jump to their sections, and a search without results shows
the empty state.

`CAST_VUE_VITE_PORT` (default 5173) sets the Vite port. Development asset URLs
name the port Vite actually listens on, so the bundled fonts load from Vite
and not from Django.

### Dependency security checks

Use Node.js 24 (as in CI) and install with `npm ci`. Run `npm run audit`
locally before committing; it checks the full dependency tree including development
packages and fails for moderate or higher advisories or scanner errors.
Vitest and coverage require at least 4.1.12. Test utilities are pinned to 2.4.11.
Their `js-beautify` dependency (1.15.4) only uses glob and minimatch in its
command-line interface; npm overrides lift both to the patched lines (glob
`^14.0.9`, minimatch `^11.0.12`), whose `globSync`, `hasMagic` and `Minimatch`
APIs that interface uses are unchanged. Drop the overrides once js-beautify
depends on these versions itself.
See [the security review](docs/security-review-2026-11.md) for HTML trust
boundaries and scope.

### Rich text

Blog descriptions and post bodies are printed as django-cast renders them. The
theme trusts that output the same way the other themes do: editor-authored
Wagtail rich text, the site's own body blocks (including blocks configured
through `CAST_POST_BODY_BLOCKS`) and the embed HTML of the configured embed
providers. The trust boundary is therefore the site's editor permissions and
block/embed configuration; the theme adds no sanitizer (and no dependency for
one). Comments, names, chapters and transcripts are always printed as text.

### Translations

Mark new texts with `{% translate %}` in templates and `t("…")` (`helpers/texts.ts`)
in the app, always with a literal text, and list the app's texts in
`cast_vue/texts.py`. The label "Current" in the theme chooser is CSS and has its
German text in `content.css`. Then update and compile the German catalog; it needs
[GNU gettext](https://www.gnu.org/software/gettext/). Commit `django.po` and
`django.mo` together.

```shell
just messages        # update django.po, then fill in the empty translations and run it again
just check-messages  # fail if the committed catalog is stale
```

### Type check

TypeScript and `vue-tsc` are not project dependencies. Run the check on demand:

```shell
npx -p typescript@5 -p vue-tsc@2 vue-tsc --noEmit -p tsconfig.json
```

### Run Tests

Just the tests:
```shell
npx vitest -r cast_vue/static/src/tests
```

With coverage:
```shell
npm run coverage
```

Run the full local gates before handoff:
```shell
npx vitest run -r cast_vue/static/src/tests/
npm run coverage
npm run build
npm run audit
just check-messages
```

The Django tests use an in-memory SQLite database. Besides the integration
tests, `tests/test_template_contract.py` checks the theme contract django-cast
expects: every required template is a file, django-cast discovers the theme,
its system check reports no `cast.W002` for it, and the 404 and 500 pages
render with the theme (the 500 page without a request context). It also
renders the newsletter shell and the feed page with and without django-cast's
newsletter; the tests that need the newsletter itself are skipped before
django-cast 0.2.71. The `test` extra requires django-cast 0.2.70 or newer,
which needs Python 3.11.5 or newer.

```shell
python -m pip install -e '.[test]'
python -m pytest
```

GitHub Actions (`.github/workflows/ci.yml`) is manual-only. It runs the
Vitest suite, the Vite build and pytest on Python 3.14. There is no Python
lockfile, so the pytest job installs the newest django-cast, Django and Wagtail
releases that `pyproject.toml` allows.

### Build

Build the production bundle and normalize the manifest location:
```shell
just js-build-sync
```

This produces:
- `cast_vue/static/cast_vue/main-*.js`
- `cast_vue/static/cast_vue/main-*.css`
- `cast_vue/static/cast_vue/literata-*.woff2` (the fonts the stylesheet refers to)
- `cast_vue/static/cast_vue/manifest.json`

Commit the updated files in `cast_vue/static/cast_vue/` so deploys and
`collectstatic` can pick them up.

If you prefer, you can run the underlying commands directly:
```shell
npx vite build
mv cast_vue/static/cast_vue/.vite/manifest.json cast_vue/static/cast_vue/manifest.json
rm -rf cast_vue/static/cast_vue/.vite
```

### Update Dependencies

```shell
npx npm-check-updates -u
```

### Comments

The page carries the comments as HTML and hands the same list to
`CommentThread.vue`, which adds the form and the replies. After a comment was
sent, the component reads the list of this post again from the API.

- The draft stays until the server confirms the comment. Validation, moderation
  and transport failures appear beside the form. A form that is sending cannot
  be sent twice.
- The signature that lets a comment through is valid for two hours; when the
  page has been open for more than one, the form gets a new one for the same
  post before it sends. The same happens on a page from a cache.
- A comment that the site holds for approval is saved but not listed yet. When
  the response carries `awaiting_approval` (django-cast 0.2.71 and newer), the
  list says "Thank you. Your comment appears once it has been approved." For
  staff, whose response also carries `is_moderated`, a non-public comment
  without `awaiting_approval` reads "Your comment was saved but is not public."
- The form posts only to a same-origin HTTP(S) address and follows no redirect.
  Nothing a reader writes is logged to the console.
- Replies whose parent was removed are hidden with it, and nesting ends at 32
  levels. A list from the API that is not a tree shows an "unavailable" message.

API answers are read with a 15-second deadline and up to 2 MiB.
