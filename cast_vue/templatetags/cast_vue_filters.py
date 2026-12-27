import re
from urllib.parse import urlsplit

from cast import appsettings
from django import template
from django.conf import settings
from django.db.models import Count, Q
from django.http import Http404
from django.template import TemplateDoesNotExist
from django.template.loader import get_template
from django.urls import NoReverseMatch, reverse
from django.utils.html import format_html, json_script
from django.utils.translation import gettext, gettext_noop

from cast_vue.texts import translated_texts

try:
    from cast.blog_index import public_posts
except ImportError:
    # Older django-cast releases used Wagtail's public() queryset method.
    def public_posts(queryset):
        return queryset.public()


try:
    from cast.follow_links import get_follow_links
except ModuleNotFoundError as exc:
    if exc.name != "cast.follow_links":
        raise
    get_follow_links = None

register = template.Library()

# Preference order for the recommended feed. M4A (AAC) sounds better than MP3
# at the same size and plays in every common podcast app.
PODCAST_FORMATS = ("m4a", "mp3", "oga", "opus")
PLATFORMS = (
    ("apple_podcasts", "Apple Podcasts", "podcast"),
    ("overcast", "Overcast", "headphones"),
    ("pocket_casts", "Pocket Casts", "headphones"),
    ("spotify", "Spotify", "music"),
    ("youtube", "YouTube", "video"),
    ("castro", "Castro", "headphones"),
)
FOLLOW_LINKS = (
    ("mastodon", "Mastodon", "me"),
    ("github", "GitHub", ""),
    ("bluesky", "Bluesky", ""),
    ("linkedin", "LinkedIn", ""),
    ("email", gettext_noop("Email"), ""),
)


@register.simple_tag
def cast_vue_date_range_enabled() -> bool:
    """Use the same effective setting as django-cast's PostFilterset."""
    return "date" in appsettings.CAST_FILTERSET_FACETS


@register.simple_tag
def cast_vue_api_limit_max() -> str:
    """Largest ``limit`` the Wagtail pages API accepts, or ``""`` when it has no cap.

    Wagtail reads ``WAGTAILAPI_LIMIT_MAX`` with a default of 20; None or 0 lift the cap.
    """
    limit_max = getattr(settings, "WAGTAILAPI_LIMIT_MAX", 20)
    return str(int(limit_max)) if limit_max else ""


@register.simple_tag
def cast_vue_texts():
    """The app's texts in the page's language as JSON, or "" on an English page."""
    texts = translated_texts()
    return json_script(texts, "cast-vue-texts") if texts else ""


def safe_link(value, request, *, allow_mailto=False):
    if not isinstance(value, str) or "\\" in value or any(char.isspace() or ord(char) < 32 for char in value):
        return ""
    try:
        url = urlsplit(value)
        if url.scheme in {"https", "http"} and url.hostname:
            return value
        if allow_mailto and url.scheme == "mailto" and url.path:
            return value
        if value.startswith("/") and not value.startswith("//"):
            return request.build_absolute_uri(value) if request else value
    except ValueError:
        pass
    return ""


def feed_url(name, slug, **kwargs):
    try:
        return reverse(f"cast:{name}", kwargs={"slug": slug, **kwargs})
    except NoReverseMatch:
        # Older django-cast releases may not have the feed detail route.
        return ""


def site_feed_blog(blog, request):
    from cast.models import Blog
    from cast.site_lookup import get_site_specific_page_or_404

    if request is None or not getattr(blog, "slug", ""):
        return None
    try:
        page = get_site_specific_page_or_404(Blog, request, slug=blog.slug)
    except Http404:
        return None
    return page if page.pk == getattr(blog, "pk", None) else None


def published_podcast_formats(blog):
    from cast.models import Episode

    episodes = public_posts(Episode.objects.using(blog._state.db).live()).descendant_of(blog)
    # A feed enclosure needs an uploaded file. Count skips NULL and the filter skips empty filenames.
    counts_by_format = {}
    for audio_format in PODCAST_FORMATS:
        field = f"podcast_audio__{audio_format}"
        counts_by_format[audio_format] = Count(field, filter=~Q(**{field: ""}))
    counts = episodes.filter(podcast_audio__isnull=False).aggregate(**counts_by_format)
    available = [audio_format for audio_format in PODCAST_FORMATS if counts[audio_format]]
    if not available:
        return []
    # Recommend the most complete feed, so subscribers get the whole back catalogue;
    # among equally complete feeds the preference order decides. It comes first.
    most = max(counts[audio_format] for audio_format in available)
    recommended = next(audio_format for audio_format in available if counts[audio_format] == most)
    return [recommended, *(audio_format for audio_format in available if audio_format != recommended)]


def configured_feed_page(context, request, unavailable_url):
    unavailable = urlsplit(safe_link(unavailable_url, request))
    for key in ("follow_links", "default_follow_links"):
        candidate = safe_link((context.get(key) or {}).get("feed_detail"), request)
        # django-cast's follow_links may contain the same generated route.
        if candidate and urlsplit(candidate)._replace(query="", fragment="") != unavailable:
            return candidate
    return ""


def cover_url(blog):
    """The podcast artwork URL, or "" when the blog has none."""
    artwork = getattr(blog, "itunes_artwork", None)
    original = getattr(artwork, "original", None)
    try:
        return original.url if original else ""
    except ValueError:
        return ""


@register.simple_tag(takes_context=True)
def cast_vue_subscribe(context):
    blog = context.get("blog")
    # Post contexts can hold the base Blog page instead of its Podcast subtype.
    # Repository projections already have the correct subtype and can omit the content type.
    if getattr(blog, "content_type_id", None):
        blog = blog.specific
    request = context.get("request")
    slug = getattr(blog, "slug", "")
    is_podcast = bool(getattr(blog, "is_podcast", False))
    follow_links = context.get("follow_links")
    if follow_links is None:
        follow_links = (
            get_follow_links(blog) if slug and get_follow_links else context.get("default_follow_links") or {}
        )

    feed_path = feed_url("feed_detail", slug) if slug else ""
    feed_blog = site_feed_blog(blog, request)
    # feed_detail requires a live site-scoped blog with no direct or inherited restrictions.
    restricted = feed_blog is not None and feed_blog.get_view_restrictions().exists()
    public_blog = feed_blog if not restricted else None
    feed_page = feed_path if public_blog is not None else ""
    if feed_page and (request.GET.get("template_base_dir") or request.GET.get("theme")) == "vue":
        feed_page += "?theme=vue"
    if not feed_page and not restricted:
        feed_page = configured_feed_page(context, request, feed_path)

    blog_rss = follow_links.get("rss") if not slug else ""
    podcast_rss = ""
    podcast_formats = []
    if public_blog is not None:
        blog_rss = feed_url("latest_entries_feed", slug)
        if is_podcast:
            podcast_formats = published_podcast_formats(public_blog)
            recommended_format = next(iter(podcast_formats), "m4a")
            podcast_rss = feed_url("podcast_feed_rss", slug, audio_format=recommended_format)

    platform_urls = {}
    if is_podcast:
        platform_urls = {
            key: safe_link(follow_links.get(key) or context.get(f"{key}_url"), request)
            for key in ("apple_podcasts", "spotify", "youtube")
        }
        apple_path = urlsplit(platform_urls["apple_podcasts"]).path
        if match := re.search(r"/id([0-9]+)(?:/|$)", apple_path):
            apple_id = match[1]
            platform_urls.update(
                overcast=f"https://overcast.fm/itunes{apple_id}",
                pocket_casts=f"https://pca.st/itunes/{apple_id}",
                castro=f"https://castro.fm/itunes/{apple_id}",
            )

    return {
        "feedPageUrl": safe_link(feed_page, request),
        "isPodcast": is_podcast,
        "podcastFormats": podcast_formats,
        "podcastRssUrl": safe_link(podcast_rss, request),
        "coverUrl": safe_link(cover_url(blog), request) if is_podcast else "",
        "blogRssUrl": safe_link(blog_rss, request),
        "platformLinks": [
            {"id": key, "label": label, "icon": icon, "url": platform_urls[key]}
            for key, label, icon in PLATFORMS
            if platform_urls.get(key)
        ],
        "followLinks": [
            {"label": gettext(label) if key == "email" else label, "url": url, "rel": rel}
            for key, label, rel in FOLLOW_LINKS
            if (url := safe_link(follow_links.get(key), request, allow_mailto=key == "email"))
        ],
    }


# django-cast renders a newsletter template from cast/newsletter/<language>/
# and falls back to English when the language has no such template.
NEWSLETTER_TEMPLATE = re.compile(r"^cast/newsletter/([^/]+)/")
NEWSLETTER_FALLBACK_LANGUAGE = "en"


def newsletter_template_language(language, name):
    """The language of the newsletter template django-cast picks for ``language``."""
    try:
        get_template(f"cast/newsletter/{language}/{name}")
    except TemplateDoesNotExist:
        return NEWSLETTER_FALLBACK_LANGUAGE
    return language


@register.simple_tag(takes_context=True)
def cast_vue_newsletter_signup_form(context, blog=None):
    """django-cast's newsletter signup form for ``blog``, or ``""``.

    The form exists from django-cast 0.2.71 on and is empty while the blog's
    site has the newsletter turned off. The import happens on use, so the
    theme keeps working with older django-cast releases. The wrapper declares
    the language of the form template django-cast renders.

    django-cast's tag reads the newsletter settings again. Should an editor
    change the newsletter's language between the two reads, this one response
    declares the previous language; owning that read would mean copying
    django-cast's form rendering into the theme.
    """
    try:
        from cast.templatetags.cast_newsletter import newsletter_signup_form
    except ModuleNotFoundError as exc:
        if exc.name != "cast.templatetags.cast_newsletter":
            raise
        return ""
    from cast.newsletter.mail import enabled_newsletter_site_for

    blog = blog or context.get("blog")
    newsletter_site = enabled_newsletter_site_for(blog) if blog is not None else None
    form = newsletter_signup_form(context, blog) if newsletter_site is not None else ""
    if not form:
        return ""
    language = newsletter_template_language(newsletter_site.language, "form.html")
    return format_html('<div lang="{}">{}</div>', language, form)


@register.simple_tag(takes_context=True)
def cast_vue_newsletter_page_language(context):
    """``lang`` of a newsletter page: the language of the page template django-cast rendered.

    Outside django-cast's newsletter templates the page language applies.
    """
    origin = getattr(context.template, "origin", None)
    match = NEWSLETTER_TEMPLATE.match(getattr(origin, "template_name", None) or "")
    return match.group(1) if match else context.get("LANGUAGE_CODE") or "en"


@register.simple_tag(takes_context=True)
def cast_vue_absolute_link(context, value):
    return safe_link(value, context.get("request"))


@register.simple_tag
def cast_vue_episode_player_url(page):
    """Supply dedicated podcast audio when the archive API returns base Post objects."""
    from cast.models import Episode

    model = getattr(page, "specific_class", None)
    if model is None or not issubclass(model, Episode):
        return ""
    episode = page.specific
    audio = episode.podcast_audio
    return audio.get_podlove_url(episode.pk) if audio is not None and episode.pk else ""


@register.simple_tag(takes_context=True)
def cast_vue_leads_with_cover(context):
    """Whether the rendered post body starts with the post's own cover image.

    The Vue theme then omits the cover thumbnail beside the title, so the
    picture does not appear twice. A tag rather than a filter: list contexts
    may lack ``render_detail``. Image blocks usually hold the image ID;
    previews hold the image itself.
    """
    page = context.get("page")
    render_detail = bool(context.get("render_detail"))
    cover_id = getattr(page, "cover_image_id", None)
    if not cover_id:
        return False
    for section in getattr(page, "body", None) or []:
        if section.block_type == "detail" and not render_detail:
            continue
        for child in section.value or []:
            if child.block_type == "audio" or child.value is None:
                continue  # Vue removes audio blocks, and empty slots render nothing.
            if child.block_type != "image":
                return False
            return getattr(child.value, "pk", child.value) == cover_id
    return False
