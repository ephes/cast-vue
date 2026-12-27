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
`title`, `meta`, `head` and `navigation` blocks. The theme ships
`feed_detail.html`, `transcript.html` and error page templates that use this
shell. The full-page theme selector uses the shell through django-cast's
`select_theme_page.html`. The post list and detail mount the blog app through
the `data-cv-spa` marker in `spa.html`.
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
Django embeds the subscription data as JSON in the SPA template, so rendering
the links needs no API request. The SPA's podcast RSS URL uses the same format
preference and defaults to M4A when no published audio format is available.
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
catalog under `LOCALE_PATHS`; the texts of the Vue app have the message
context `cast-vue`.

The Vue app carries its English texts itself. On pages in another language
`base.html` hands the translations over as JSON (`{% cast_vue_texts %}`, element
`#cast-vue-texts`). A site with its own copy of `base.html` needs that tag before the
`vite_asset` line, and `{% get_current_language as LANGUAGE_CODE %}` before
`<html lang>` when the site does not use Django's i18n context processor: dates
and the label "Current" in the theme chooser follow `<html lang>`. The styleguide for theme developers stays English.

## Route transitions

In browsers with the View Transitions API, navigating between the post list and
a post (including back/forward), paging through the list, and applying filters
crossfade the page (`cast_vue/static/src/js/cast_vue/helpers/viewTransitions.ts`).
Route components load their data after mounting, so the new state is captured
once the destination reports its content as rendered, or after one second,
whichever comes first. Readiness is tied to the navigation, so a request left
running by the previous page cannot end the transition early. Paging and
filtering capture the new state when the fetch finishes, or after one second.
A slow API therefore shows the loading or previous state instead of freezing
the page, and the content appears without animation once it arrives. The first page load does not animate, readers who prefer
reduced motion get instant updates, and browsers without the API navigate as
before. Back and Forward restore the saved scroll position after the destination
has rendered, even when it takes longer than the animation timeout.

The server-rendered `pagination.html` keeps its htmx transition markup: it is
part of django-cast's theme template contract, even though the single-page app
does not render it. The theme ships no `_list_of_posts_and_paging_controls.html`.
A tab opened before the visitor switched to this theme can still request that
fragment; django-cast 0.2.71 or newer then opens the list page in this theme.

## Development

### Audio player

The theme plays audio with its own small player
(`cast_vue/static/src/js/cast_vue/components/AudioPlayer.vue`); the Podlove Web
Player is no longer loaded. A post's `podlove_players` API field still names
the audio: each entry's URL is django-cast's Podlove-format audio endpoint, and
the player reads title, cover, audio files, chapters and transcript from it
(`player/episode.ts`). No player library and no extra request for a player
configuration are involved. Server-rendered audio blocks in the post HTML
(Podlove or django-cast's custom player, whichever `CAST_AUDIO_PLAYER` selects)
are removed before rendering, as before.

- **Post page:** a full player below the title: play/pause, back 15 s and
  forward 30 s, seek bar with chapter marks, playback speed, mute, the chapter
  list, a searchable transcript that follows playback, and a download link.
  Players of posts with several audio files are listed together there.
- **Post list:** one play button per post. The episode data is fetched when
  the reader points at or presses the button, not for every list entry.
- **Player bar:** one audio element serves the whole single-page app
  (`player/engine.ts`), so playback continues while the reader browses. A bar
  at the bottom of the window shows the running episode whenever its full
  player is not on screen.
- Playback speed and the position per episode are remembered in
  `localStorage` (`cast-vue:player`); an episode resumes where it stopped.
- Keyboard, while the focus is inside the player: `K` play/pause, `J`/`L`
  back/forward, `←`/`→` 5 seconds, `M` mute. Lock-screen and headset controls
  work through the Media Session API.

In the post list play buttons use audio from the post body or the episode's
dedicated podcast audio. Vue's overview HTML carries a player
URL from the concrete episode when the list API returns base posts. A skip
action during loading sets the position for the new episode, and a rejected
play request only affects the current playback attempt.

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

### Rich text from the API

Blog descriptions and post overview/detail HTML are inserted with `v-html` as
delivered by the site's own django-cast API. The Vue theme trusts that rendered
output the same way the server-rendered themes do: editor-authored Wagtail rich
text, the site's own body blocks (including blocks configured through
`CAST_POST_BODY_BLOCKS`) and the embed HTML of the configured embed providers.
The trust boundary is therefore the site's editor permissions and block/embed
configuration; the Vue theme adds no client-side sanitizer (and no dependency
for one). PostItem removes server-rendered audio blocks before rendering
because the theme's own audio player supplies those players.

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

### Comments and filtering

Comment submissions retain their draft until the server confirms persistence.
The signature that lets a comment through is valid for two hours; when the page
has been open for more than one, the form gets a new one for the same post
before it sends, so a comment written after a long episode is still accepted.
Validation, moderation and transport failures appear beside the form so readers
can correct or retry it. Pending forms disable duplicate submission, including replies.
A comment that the site holds for approval is saved but not listed yet. When
the response carries `awaiting_approval` (django-cast 0.2.71 and newer, for
every commenter), the list says "Thank you. Your comment appears once it has
been approved." above the comment form, so readers do not post the comment
again. For staff, whose response also carries `is_moderated`, a non-public
comment without `awaiting_approval` (older django-cast, or a comment the spam
filter removed) reads "Your comment was saved but is not public." Only the
latest submission sets the message, and the next submission or another post
clears it.
Applying a filter resets the displayed page, route and post API offset to the
first page. The facet catalog is loaded from the existing facet endpoint with
no filter or pagination arguments.

The list uses the blog's page size. If the Wagtail API caps requests below it
(`WAGTAILAPI_LIMIT_MAX`, 20 by default), the page is assembled from several
smaller requests and cached as one entry. Posts of the same date are ordered by
their id, so consecutive requests do not overlap.

The blog list follows filter and page query changes, including browser Back and
Forward, updating its form and API requests together. Detail pages reload when
the slug changes in the same mounted view, and ask the API for the page type
unless the page was loaded for that post or a list has shown it; comment persistence still refreshes
the current detail from the server.

Only the latest list request may publish its blog, facets, posts or transition
readiness. Overlapping navigations cannot replace newer results. Initial loading,
API errors, empty lists and missing detail posts have explicit messages; errors
include a Retry button that refreshes the server response. Empty results do not
render a post or pagination. Detail requests also ignore obsolete slug responses.

Shared JSON cache publication belongs to the newest network request for each URL.
An older load completing after an explicit refresh cannot overwrite that refresh;
component request IDs separately protect visible state.

API JSON responses are limited to 2 MiB of actual streamed bytes before parsing.
Oversized responses are cancelled and never cached. The JSON cache retains at most
32 entries and the slug cache at most 128, each with an 8 MiB serialized UTF-8
budget (including keys). Oldest inserted entries are evicted first; refreshing an
entry moves it to the end. Eviction does not alter data already displayed by a
component. These are serialized-size budgets, not measurements of JS heap overhead.

Every API GET has a 15-second total deadline covering headers and body. List and
detail components abort their owned requests on navigation, retry or unmount;
retired work cannot repopulate the cache. Concurrent consumers use independent
requests, so retiring one does not cancel another. Deadline failures settle the
normal error/Retry state.

Comment submissions snapshot their target post. Changing the target or unmounting
retires local completion callbacks; late success/failure cannot refresh or reset
the next post's form. The target's forms are recreated when its identity changes.
A retired POST is never automatically replayed, since the server may already have
accepted it. Comment persistence events carry the submitted post identity.

Comment POST destinations must resolve to a same-origin HTTP(S) URL without URL
credentials. Redirects are rejected rather than followed. Invalid destinations
use the normal submit error and preserve the draft; CSRF tokens, email and comment
contents are only sent to an admitted endpoint.

Comment input, security metadata, response bodies and exception contents are not
logged to the browser console. Server validation/moderation messages remain
visible beside the submitting form.

Comment lists build one parent index per response and preserve sibling order.
They admit at most 10,000 comments with unique positive safe-integer IDs, no
cycles and at most 32 levels (including roots). Invalid lists display an explicit
unavailable message instead of rendering a partial/recursive tree. Replies whose
parent is missing from the response (removed or unpublished) are hidden together
with their own replies; the remaining comments still render.
Parent indexing and validation take linear work; nested replies share the index
and retain their existing submission callbacks.

The audio player reloads its episode data when the episode URL changes; a
response for a previous URL is ignored. The episode asked for last is the one
that plays, even when an earlier request finishes later. A failed episode
request or an audio error shows a message with Retry. Episode data is read
through the same bounded JSON reader as the other API reads (15-second
deadline, 2 MiB), only `http(s)` audio, cover and link URLs are used, and
titles, chapters and transcript text are rendered as text, never as HTML.
