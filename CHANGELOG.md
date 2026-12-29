# Changelog

## Unreleased

- On the page of an episode, its title in the player bar leads back up to the player. Before, it loaded the page again and a comment that was being written was lost.
- Going back while a picture is open in the image viewer closes it. While an episode was loaded in the player, the picture stayed open over the page before.
- When a page has several players, the buttons for the transcript and the keyboard shortcuts of each one name its own parts to assistive technology, no longer those of the first.
- The installation steps in the README work in a new project. They used `ROOT_DIR`, which most projects do not have, and settings that django-vite ignores next to the `DJANGO_VITE` of django-cast.
- Update dependencies.
- When an audio file is missing or damaged, the player goes on with the next format of the episode at the same position. Before, it only showed that the audio could not be played. The message now appears when no format is left, and the play button starts over at the same position, also at the very beginning.
- When the connection breaks while an episode plays, the player says so in Safari too, and the play button goes on where it stopped. Safari reports the break as the end of the file; the player then started over at 0:00 and forgot the position.
- **Django renders every page in full; Vue takes over only the player, play buttons, comments, image viewer and appearance menu.** Posts, search, filters, archive, pagination, comments and chapters are in the HTML and work without JavaScript, for readers and search engines alike. Links are ordinary page loads; while an episode is loaded in the player the theme exchanges the page content itself, so playback continues. The bundle no longer contains vue-router and pinia. See "How the pages work" and "Upgrading from 0.0.30 or older" in the README: `cast/vue/spa.html` and `data-cv-spa` are gone, and sites with their own `base.html` need `#cv-app` and `#cv-overlays`.
- **New design, a line map.** One line runs down every page at the same place: posts, sections and chapters are its stops, replies branch off, and what has been played turns to ink. A green sign carries the name and the filters, a black display everything that plays, and yellow marks only where the reader is. The stop of an episode in the list is its play button. See "Design" in the README.
- Sofia Sans (SIL Open Font License 1.1) is the one typeface, served from the site's static files: 24 kB for a usual page, preloaded. `--cv-font` replaces `--cv-font-serif` and `--cv-font-sans`. A static host on another origin needs CORS headers for fonts, see "Fonts" in the README.
- The custom properties changed: `--cv-line` and `--cv-link` replace `--cv-accent`, and there are no radii any more. Sites that restyled the theme need the new names (README, "Design").
- The transcript opens beside the chapters when an episode starts to play on a wide screen, and always at the words being spoken.
- Search hits in the transcript are green, so that yellow only marks the words being spoken. The list starts with its first hit after every letter typed.
- The seek bar jumps together with its knob.
- The player bar appears as soon as the display of the player is out of view, also beside the chapters.
- A list entry with more than one audio names the further ones and gives each its own button; the stop on the line plays the episode itself.
- Lists of a podcast speak of episodes instead of posts, and an episode names its hosts and guests below the title.
- `base.html` has a `page_header` block for the sign of a page. Pages that start their `content` with an `<h1>` need no change.
- `cast_vue.csp.COLOR_SCHEME_SCRIPT_HASH` names the Content-Security-Policy hash of the theme's one inline script. It also fits pages from a cache, which a nonce does not.
- Headings of a post body follow the heading of the page or list entry without skipping a level, images, frames and videos with their posters load when they come into view, and the first image of a post page loads at once. The script gives way to images and text, and phones get the size of a photo that fits the theme's text column. Covers of posts are about half as heavy.
- The cover of a post has its real size in the page, so the text below no longer moves when a cover that is not square arrives (new tag `cast_vue_cover`; `cast_vue_cover_url` still gives the address alone).
- A cover whose file is missing or broken no longer turns a list or a post into an error page; the page shows no cover.
- The image viewer shows a picture in full on a wide screen too; its lower part was cut off there.
- A font that arrives after a page is painted is used from the next page on, so that the text no longer moves. Upright covers of posts are sharper: they are 512 pixels wide now, like the others.
- Embedded pages in a post without a title get one for screen readers, with the site they come from. The poster of a video at the start of a post loads at once.
- Safari shows a long feed address in one line of its field, no longer cut off in the middle of a second one.
- A very long word in the name of a commenter, guest, speaker or blog, or in a tag, active filter, chapter or audio title breaks into lines. Before, it made the page scroll sideways.
- A player inside the text of a post stays within its column. Where the column is narrower than 44rem (tablets, episode pages) it is arranged as on a phone; before, it ran over the edge and made the page scroll sideways. Its transcript then opens only with its button. In very wide windows it keeps its room for the title and the chapters. A title too long for two lines ends in an ellipsis in a wide column, instead of lying on the seek bar. The player at the top of an episode is unchanged.
- Typing in the field for tags or categories shows every match, no longer only the first 20.
- Lists work with django-cast 0.2.67 to 0.2.70 again. Unused styles (`.cv-choice`, `.cv-choices`) and icons are gone.
- Links around images without an alternative text have a name for screen readers.
- The cover of a post, the picture its text begins with and the posters of videos come small and from the site itself, if the site includes `cast.picture_urls` (django-cast 0.2.71). On a phone the largest picture then needs no connection to another host. Without the addresses everything stays as it was.
- The markup of a gallery is about a tenth smaller: `data-fullsrc`, `data-modal-src` and the repeated sizes are gone, the viewer takes the large picture from the link.
- Further pages of a list have their own canonical address; filters are left out of it.
- German pages are German throughout: the theme ships a German catalog for its templates and for the Vue app, which receives its translations as JSON from `{% cast_vue_texts %}` in `base.html`. The texts of English pages stay as they were. Sites with their own copy of `base.html` need to add the tag and, without Django's i18n context processor, `{% get_current_language as LANGUAGE_CODE %}`; tests that assert English theme texts on German pages need the German wording. `just messages` updates the catalog, `just check-messages` checks it (README, "Languages").
- `<html lang>` names the active language also on sites without Django's i18n context processor. Before, it always said `en` there.
- Development tooling: Vite 7.3.8 and parse5 8.1.1 fix GHSA-p4f5-76q4-ffq7 and GHSA-wp8c-jm64-5g84.
- A single picture of a post opens in the image viewer. Its link used to leave the page, which also ended the playback.
- Previous and Next in the image viewer stay in the opened gallery when an image appears in several galleries of the page or more than once in one. Before, the viewer continued at the first place of that image.
- Remove the template `_list_of_posts_and_paging_controls.html`, which failed with a server error when a tab opened in another theme requested it. With django-cast 0.2.71+, paging in such a tab now opens the list page in this theme.
- An episode no longer appears without its player and comments, and a written post no longer as "Post not found", when the page had been loaded for another post (for example after a reload followed by Back). The page's own type was used for every post no list had shown. Comments written on such an episode were saved for the wrong object type.
- Comments can be sent after the page has been open for more than two hours: the form gets a new signature for the same post when the one from loading the page is older than an hour.
- The Twitter player card names the media type of its stream (`podcast_audio_mime_type`, django-cast 0.2.71+) instead of always `audio/mp4`.
- Newsletter (django-cast 0.2.71+): `cast/vue/newsletter/base.html` puts django-cast's signup, confirmation and unsubscribe pages into the theme's layout (header, skip link, footer) instead of the standalone page. They always carry `noindex` (`noindex, nofollow` for a `noindex` blog) and declare the language of the rendered newsletter templates (the newsletter's language, or English where django-cast has none in it) in `<html lang>` through the new `html_lang` block of `base.html`. The feed page shows a "Newsletter" section with the signup form while the site has the newsletter turned on, marked with the language of its rendered template (again English where django-cast has none in the newsletter's language); with older django-cast releases or the newsletter off it stays unchanged. The form's field and button use the theme's input and primary button look (README, "Newsletter").
- Link previews: post and episode pages carry a canonical link and the Open Graph and Twitter tags from django-cast's `post_social_meta` include, with JSON-LD. Episodes with a stream and a cover image get a Twitter player card; the stream also appears as `og:audio`. `post.html` offers `canonical` and `social_meta` blocks for sites that print their own tags (README, "Link previews and search engines").
- A blog's `noindex` setting now reaches every Django-rendered page of the theme that receives the blog (not django-cast's older transcript route without an episode): `base.html` prints `<meta name="robots" content="noindex, nofollow">` in its own `robots` block, outside `meta`. The error pages are always `noindex, nofollow`.
- A held comment no longer looks lost: when the comment response carries `awaiting_approval` (django-cast 0.2.71+, for every commenter), the comment list says "Thank you. Your comment appears once it has been approved." until the next submission or another post. Staff responses with only `is_moderated` read "Your comment was saved but is not public.", since that flag also marks spam. The message sits in a status region that screen readers announce.
- Package metadata: the classifiers name Django 5.2, 6.0 and 6.1, the versions django-cast supports, instead of 4.1 to 5.0, and only the BSD license that `LICENSE` grants; the stray MIT classifier is gone.
- Remove the unused template `cast/vue/blog_list_of_posts_old.html`.
- Add a template contract test: all templates django-cast requires are present, the theme is discovered without a `cast.W002` warning, and the 404 and 500 pages render with the theme. The `test` extra requires django-cast 0.2.70, the first release on PyPI with that check; the runtime requirement stays at 0.2.67.
- The manual CI workflow also runs pytest (Python 3.14). Without a Python lockfile it installs the newest allowed django-cast, Django and Wagtail releases.
- Style the development styleguide (`/cast/styleguide/?theme=vue` in django-cast) with the theme's own controls: the typography sample is set like post text, and an empty post list shows the "No posts found." state. Only the latest filter or page request updates the styleguide's post list.
- `CAST_VUE_VITE_PORT` sets the Vite development port (default 5173). Development asset URLs name the port Vite listens on, so the bundled fonts also load in Vite development mode. The README explains how to open the styleguide with synthetic demo data in django-cast's example project.

## 0.0.30 (2026-11-30)

- Require django-cast 0.2.67 so linked feeds respect post visibility.
- Keep playback state owned by the latest play attempt and apply skips during loading to the new episode's source.
- Offer an archive play button for episodes with dedicated podcast audio outside the body.
- Keep theme preview parameters on internal navigation and direct detail entry.
- Restore Back and Forward scroll positions after the destination renders.
- Show the cover once when a stripped audio block comes before the body cover.

## 0.0.29 (2026-11-29)

- Written blogs (no podcast) label the header link and the feed page "Feeds" instead of "Subscribe"; podcasts keep "Subscribe".
- Show a post's cover image once: when the displayed body starts with the post's own cover image, the cover thumbnail beside the title is left out (lists and post pages). `post_body.html` marks such bodies with `data-leads-with-cover`.
- Give the post list its own magazine character, distinct from cast-react: one centred column with a masthead (podcast cover, title, description, apps, follow links), the newest post as the lead story on the first unfiltered page, and search plus a "Filters" panel above the posts on every screen size instead of a sidebar.
- Show follow links (Mastodon, LinkedIn, ...) below the podcast apps and in a "Follow the show" section on the subscribe page ("Follow" for written blogs), not only in the footer. The subscription data includes the podcast cover (`coverUrl`).
- Request this theme's post HTML from the pages API (`theme=vue`), so a `?theme=vue` preview no longer shows posts rendered by the site's default theme (with a second title).
- The subscribe page recommends the M4A (AAC) feed instead of MP3 when M4A covers as many published episodes as any other format; otherwise it recommends the most complete feed. MP3 appears among the other formats with a short hint for older players.
- Replace the header colour-scheme cycle with an Appearance menu for Light, Dark, and System on Vue and Django-rendered pages. Share the saved preference with cast-react and clear both themes' legacy keys on any selection. The inline script applies the saved choice before styles load and renders Django 6's CSP nonce even when the script is its first consumer.
- Keep closed gallery dialogs in rendered post bodies from covering the page, and scope the Vue image viewer styles to its own dialog.
- Fix Vue links and navigation when Wagtail supplies an absolute same-origin blog or styleguide URL (multi-site installs); links no longer start with `/https://`.
- Add Subscribe links to the Vue and Django headers for public blogs, podcast app links on the archive and episode pages, and configured follow links in the Vue footer. Standalone pages can supply a feed-page URL. The subscribe page recommends an available format (see above) and offers RSS, Atom and RSS copy controls for formats with published, public episode audio, alongside separate blog feeds.
- Give the sort and theme selects inset chevrons and shared pill styling, refine the archive and filter controls, and give the sticky header a solid background. Stack the footer on phones and offer "Keep this theme" to save Vue from its preview. Preserve focus while saving a theme and make the "Current" marker accessible on the responsive theme selection page. Keep the preview active while sorting or filtering and use the saved theme after switching.
- Redesign the theme: own typography, spacing and colour tokens (`--cv-*`), light and dark colour schemes with a switch in the header, a sticky header, styled loading, error and empty states, and a responsive layout from phone to large desktop.
- Replace the Podlove Web Player with the theme's own lightweight audio player: full player with chapters, searchable transcript, speed, skip and download on post pages, one play button per post in lists, and a player bar that keeps playing while browsing. `embed.5.js` is no longer loaded. Position and speed are remembered per browser.
- Add cover images, linked titles, search, sort order and numbered pagination to the post list. Label custom sort orders with their query value. Removable filter chips stay available on desktop and phone when a request fails. Empty filter values no longer appear in the address.
- Browse popular tags and categories or search by name. Results rank by exact match, prefix, then substring, with ties sorted by count and name. The archive groups available months by year with counts. Year and custom range filters require django-cast's `date` filter.
- Keep posts and available filters visible if the facet endpoint fails. Restore keyboard focus after clearing filters, and use newest-first API ordering when the styleguide returns to its default sort.
- Post page: cover, title and player header, readable rich text, code blocks readable in both colour schemes, a keyboard-operable image viewer with previous/next, and restyled comments and comment forms with labelled fields.
- Navigating to another page scrolls to the top; Back and Forward restore the previous scroll position.
- Give Django-rendered pages a shared header, colour-scheme control, reading column and footer. Mount the blog app on elements marked by `spa.html`. Style the theme selector and error pages, and add Vue templates for feed details, standalone transcripts and the server-rendered gallery fragment. The base retains page titles and `title`/`meta`/`head` blocks. `post_body.html` no longer emits unused helper elements.
- Blend the footer into the page background in both colour schemes, with a thin divider aligned to the content column.
- Require django-cast 0.2.55 or newer (post cover image URL and `render_for_feed` in the API) and, like django-cast, Python 3.11 or newer.
- Remove the client-side DOMPurify rich-text sanitizer and its `dompurify` dependency; API HTML is rendered as delivered again.
- Fence shared JSON cache publication against responses older than a refresh.
- Bound streamed JSON bodies and both shared caches with deterministic eviction.
- Give API reads a total deadline and cancel work owned by retired views.
- Bind comment completion and refresh events to the submitted post lifecycle.
- Restrict comment submissions to same-origin credential-free HTTP(S) URLs and refuse redirects.
- Remove private comment, credential and moderation payloads from console output.
- Validate bounded acyclic comment trees once, render replies through a shared parent index and hide only replies whose parent is missing.
