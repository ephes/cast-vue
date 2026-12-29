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

### 2. Add the theme to your settings

Your project needs a working django-cast, see its
[installation guide](https://django-cast.readthedocs.io/en/develop/installation.html).
Add this at the end of your settings, after `INSTALLED_APPS` and `DJANGO_VITE`:

```python
INSTALLED_APPS += ["cast_vue.apps.CastVueConfig"]

# The JavaScript of the theme, next to the "cast" entry of django-cast
DJANGO_VITE["cast_vue"] = {"static_url_prefix": "cast_vue/"}
```

Without the `DJANGO_VITE` entry every page in the `vue` theme answers with an
error 500 ("Cannot find cast_vue in DJANGO_VITE settings").

Then collect the static files, also for `runserver`, because django-vite reads
the manifest of the theme from `STATIC_ROOT`, and restart the server:

```shell
python manage.py collectstatic
```

### 3. Set the theme in Wagtail admin

Select `vue` under **Settings → Template base directory** for the complete
site, or in the field **Template base dir** of a single blog.

### End

That's it! You have successfully installed and set up the Vue.js theme
for [`django-cast`](https://github.com/ephes/django-cast).

### Optional: first pictures from your own site

If your media files are on another host, such as a CDN, include these addresses. The cover of a
post, the picture its text begins with and the posters of videos then come small and from your site,
and phones show them sooner (django-cast 0.2.71).

```python
path("page-pictures/", include("cast.picture_urls")),
```

## Design

The theme is a line map. One line runs down every page at the same place: each
post is a stop on the list, each section a stop in a post, each chapter a stop
of an episode, and replies branch off. The green sign at the top carries the
name, the black display everything that plays. Yellow marks only where the
reader is: the playing episode, the chapter and sentence being heard, the
current page, an active filter.

The theme is plain Vue with its own CSS and no component or CSS framework. All
colours, fonts and distances are custom properties at the top of
`cast_vue/static/src/css/cast_vue/styles.css` (`--cv-*`). Two of them make it a
site's own, `--cv-line` (the line, with white text on it) and `--cv-link` (links, which
have to be light in the dark scheme). In a stylesheet added in the `head` block:

```css
:root { --cv-line: #7a1f3d; --cv-link: #64142f; }
:root[data-theme="dark"] { --cv-line: #a02a52; --cv-link: #ffb3c9; }
@media (prefers-color-scheme: dark) {
  :root:not([data-theme="light"]) { --cv-line: #a02a52; --cv-link: #ffb3c9; }
}
```

- **Typeface:** [Sofia Sans](https://github.com/lettersoup/Sofia-Sans) (SIL Open
  Font License 1.1) for everything. See [Fonts](#fonts).
- **Layout:** on wide screens the date, the length and the way back stand left
  of the line, the text right of it, pictures and code may run wider than the
  text. Below 48rem the line moves to the edge and the date above the title.
- **List:** a teaser per post; "Overview" opens the overview of the post in
  place. The stop of an episode is its play button. The ink on the line shows
  how far it has been played, also on a later visit.
- **Player:** the seek bar is the same line laid flat, with the chapters as
  stops. Below it the chapters stand on the line of the page, further apart the
  longer they are. On wide screens the transcript opens beside them when the
  episode starts to play; "Transcript" closes it and opens it on phones.
  A player inside the text goes by the width of its column: below 44rem it is
  arranged as on a phone, and below 66rem only "Transcript" opens the
  transcript, above the chapters.
- **Search and filters** stand in the sign: categories and tags with counts, a
  table of years and months, a date range where `CAST_FILTERSET_FACETS`
  includes `date`, and the order. With more than twelve tags, a field finds them. Active filters appear as yellow signs that remove them.
- **Subscribing:** public blogs link the Django subscribe page from the header,
  **Subscribe** for podcasts and **Feeds** for written blogs. Podcast lists name
  the podcast apps directly. The page recommends the format that the most
  published, public episodes have, so subscribers get the whole back catalogue.
  Among equally complete formats it prefers M4A, then MP3, Ogg (OGA), and Opus:
  AAC sounds better than MP3 at the same file size and every common podcast app
  plays it. RSS and Atom links work without JavaScript. The copy buttons copy
  RSS URLs and select the URL for manual copying if clipboard access is
  unavailable. Configured follow links (Mastodon, LinkedIn, ...) stand on this
  page and in the footer.
- **Theme switching:** "Site theme" in the footer is a plain form. It saves the
  choice to the session and returns to the page. Links keep the request-only
  `theme` and `template_base_dir` parameters of a preview; choosing a theme
  drops them.
- **Post covers** stand beside the teaser in the list and above the text of a
  post, unless the text starts with that picture.
- **Accessibility:** skip link, visible focus, labelled controls, text contrast
  of at least 4.5:1 and control outlines of at least 3:1 in both colour
  schemes, states that never rely on colour alone, and no motion for readers
  who prefer reduced motion.

Django pages can extend `cast/vue/base.html` and fill the `content` block.
They get the same header, colour scheme and reading typography as the post
views, plus a footer with a link to the theme selector. The base also offers
`title`, `description`, `meta`, `head`, `page` (everything inside `<main>`),
`page_header` (the sign above `content`) and `navigation` blocks, and the empty
`site_links` block in the footer for links of the site itself, such as an
imprint. A page that starts its `content` with an `<h1>` needs no `page_header`:
the heading becomes the sign. The theme ships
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

The bundle contains Sofia Sans as three WOFF2 files, cut down to the characters
of Western and Central European languages: Latin with the weights 400 to 900 in
one file (24 kB), Latin Extended and italic (13 kB each). `base.html` preloads
the first, a browser loads the others only when a page uses them. If the font
arrives after the page is painted (`font-display: optional`), this page stays in
Arial, scaled to the metrics of Sofia Sans, so nothing moves; the font is used
from the next page on. The licence text is in
`cast_vue/static/src/fonts/sofia-sans/OFL.txt`.

- The stylesheet refers to the fonts with relative URLs, so they work under any
  `STATIC_URL`. If static files are served from a different origin than the
  pages (a CDN or bucket), that host must send `Access-Control-Allow-Origin`
  for the font files, and a Content-Security-Policy needs that origin in
  `font-src`. Without either the theme still works and uses the fallback.
- To use another typeface, load it in the site's stylesheet and set
  `--cv-font`, for example `:root { --cv-font: system-ui, sans-serif; }`.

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
Gallery thumbnails and single pictures are links to the large image; the viewer opens them in a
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
`#cv-overlays`, outside the exchanged element; an open picture closes with the
page it belongs to. On the page of the loaded episode the title in the player
bar leads back to the player without loading the page again, and calls off a
page that a link has begun to load. A site script that
sets up elements inside the page has to run again after an exchange.

The body of a post comes from the editor. `page_html.py` puts its headings
below the heading of the page or list entry without skipping a level, loads
images, frames and videos when they come into view, and loads the first image of a post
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
player fetches the transcript when it is opened, which wide screens do on
their own when the episode starts to play.

- **Post page:** a full player below the title: play/pause, back 15 s and
  forward 30 s, seek bar, playback speed, mute, the chapter list, a searchable
  transcript that opens at the words being spoken and follows playback, and a
  download link. An episode shows its
  own audio there once; other audio blocks play where they stand in the text.
- **Post list:** the stop on the line plays the episode, or the first audio of
  a post. Further audio stands below the teaser with its title and its own
  button. The stop shows whether it plays and how far it has been heard, also on a later visit.
- **Player bar:** one audio element serves the whole page. A bar at the bottom
  of the window shows the running episode whenever the display of its full
  player is not on screen.
- Playback speed and the position per episode are remembered in
  `localStorage` (`cast-vue:player`); an episode resumes where it stopped.
- Keyboard, while the focus is inside the player: `K` play/pause, `J`/`L`
  back/forward, `←`/`→` 5 seconds, `M` mute. Lock-screen and headset controls
  work through the Media Session API.

The episode asked for last is the one that plays, even when an earlier request
finishes later. A failed request or an audio error shows a message; the
play button tries again.

The player starts with the first format the browser says it can play. If that
file is missing or fails before it is heard, the player goes on with the next
format at the same position, and the message appears only when none is left. A
file that breaks off while it plays is not replaced: the message appears, and
the play button goes on where it stopped. WebKit (Safari) reports a broken
connection as the end of the file, so an end more than ten seconds before the
end of the episode counts as such a break. Sometimes WebKit reports nothing at
all; then the player keeps showing that it is loading.

Only `http(s)` audio, cover and link URLs are used, and titles, chapters and
transcripts are rendered as text, never as HTML.

Seeking needs a media host that answers HTTP range requests (any production
web server or object store does; Django's `runserver` does not).

### Run Vite Development Server

Tell django-vite to load the theme from the Vite server instead of the
collected files. Replace the entry from the installation in your development
settings:

```python
DJANGO_VITE["cast_vue"] = {"dev_mode": True}
```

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
(typography, buttons, search field and comment form, post list, one post with
media, error texts) from a synthetic data set it creates itself. Use the
example project of a django-cast checkout next to this one
(`../django-cast`); its development settings add `../cast-vue` to the Python
path and register the theme. In the django-cast checkout:

```shell
cd example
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
the section links jump to their sections. Filters and the empty result are part
of the list page itself; open one of the seeded blogs for them.

`CAST_VUE_VITE_PORT` (default 5173) sets the Vite port. Development asset URLs
name the port Vite actually listens on, so the bundled fonts load from Vite
and not from Django.

### Dependency security checks

Use Node.js 24.15 or newer 24.x (as in CI), or 26, and install with `npm ci`. Run `npm run audit`
locally before committing; it checks the full dependency tree including development
packages and fails for moderate or higher advisories or scanner errors.
Vitest and coverage require at least 4.1.12. Test utilities are pinned to 2.4.11.
Their `js-beautify` dependency (1.15.4) only uses glob and minimatch in its
command-line interface; npm overrides lift both to the patched lines (glob
`^15.0.14`, minimatch `^11.0.26`), whose `globSync`, `hasMagic` and `Minimatch`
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
`cast_vue/texts.py`. Then update and compile the German catalog; it needs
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

`tests/test_player_browser.py` plays missing, damaged and interrupted audio
files with the built bundle in Chromium and WebKit, and moves between pages
while an episode plays. It is skipped unless asked for, and Playwright is not a
project dependency:

```shell
just js-build-sync
python -m pip install playwright
playwright install chromium webkit
CAST_RUN_BROWSER=1 python -m pytest tests/test_player_browser.py
```

### Build

Build the production bundle and normalize the manifest location:
```shell
just js-build-sync
```

This produces:
- `cast_vue/static/cast_vue/main-*.js`
- `cast_vue/static/cast_vue/main-*.css`
- `cast_vue/static/cast_vue/sofia-sans-*.woff2` (the fonts the stylesheet refers to)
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
