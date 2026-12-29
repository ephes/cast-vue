"""What the pages of the theme show beyond django-cast's own template context.

The templates render every page in full; the Vue components take over single
elements ("islands") and get their data from the ``data-cv-props`` attribute
that :func:`cast_vue_props` writes.
"""

import json
import logging
import re
from datetime import date
from typing import Any
from urllib.parse import parse_qsl, urlencode, urlsplit

from django import template
from django.core.serializers.json import DjangoJSONEncoder
from django.utils.formats import date_format, number_format
from django.utils.safestring import mark_safe
from django.utils.text import get_text_list
from django.utils.timezone import is_aware, localtime
from django.utils.translation import pgettext

from cast_vue.page_html import load_images, name_frames, name_image_links, nest_headings, scrollable_code
from cast_vue.templatetags.cast_vue_filters import cover_url

try:
    from cast import page_pictures
except ImportError:  # django-cast before 0.2.71
    page_pictures = None

logger = logging.getLogger(__name__)
register = template.Library()

PREVIEW_PARAMETERS = ("theme", "template_base_dir")
MAX_COMMENT_DEPTH = 32
COVER_RENDITION = "fill-512x512|format-webp"
# Often the largest picture on a phone, so lighter than django-cast's poster. As wide as the text
# of a phone at 1.5 pixels per point, also if it is upright.
POST_COVER_RENDITION = "max-512x768|format-webp|webpquality-65"
# From this many tags or categories on, a field narrows the list.
SEARCHABLE_FACETS = 12


@register.filter(is_safe=True)
def cast_vue_headings(html, level):
    """Nest the headings of a rendered body below the heading of its page or list entry."""
    return mark_safe(nest_headings(str(html), int(level)))


@register.filter(is_safe=True)
def cast_vue_images(html, lead=False):
    """Load images late, except one at the start when ``lead`` says nothing stands above the text.

    Links around images without an alternative text and embedded pages without a title get a name.
    """
    html = name_image_links(str(html), pgettext("cast-vue", "Open the image"))
    # Translators: the name of an embedded page for screen readers, with the site it comes from.
    html = name_frames(html, pgettext("cast-vue", "Embedded content from %(host)s"))
    return mark_safe(load_images(html, first_is_prominent=bool(lead)))


@register.simple_tag
def cast_vue_pictures(page, lead=False) -> dict:
    """Small copies for phones: the posters of videos and, if the text leads the page, its first picture."""
    if page_pictures is None:
        return {}
    first = page_pictures.phone_picture(page) if lead else ""
    return {"phone_picture": first, "posters": page_pictures.small_posters(page)}


@register.filter(is_safe=True)
def cast_vue_place_pictures(html, pictures):
    """Put the pictures of ``cast_vue_pictures`` into the text of a post."""
    return mark_safe(page_pictures.place_pictures(str(html), **pictures)) if pictures else html


@register.filter(is_safe=True)
def cast_vue_script_last(tags):
    """Give way to pictures and text; django-vite would put the attribute on the stylesheet as well."""
    return mark_safe(str(tags).replace("<script ", '<script fetchpriority="low" '))


@register.filter(is_safe=True)
def cast_vue_code(html):
    """Let the keyboard scroll the code blocks of a rendered body."""
    return mark_safe(scrollable_code(str(html)))


@register.filter
def cast_vue_props(value) -> str:
    """The data of an island as JSON; autoescaping makes it safe inside the attribute."""
    return json.dumps(value, cls=DjangoJSONEncoder, ensure_ascii=False, separators=(",", ":"))


@register.filter
def cast_vue_longest_word(text) -> int:
    """Characters of the longest word, for a title that fills the line it stands on."""
    return max(map(len, str(text).split()), default=1)


@register.simple_tag(takes_context=True)
def cast_vue_link(context, url) -> str:
    """A page of the blog, also in a ``?theme=vue`` preview, which every link has to carry on."""
    request = context.get("request")
    preview = {name: request.GET[name] for name in PREVIEW_PARAMETERS if name in request.GET} if request else {}
    return f"{url}?{urlencode(preview)}" if url and preview else url or ""


@register.filter
def cast_vue_without_preview(url) -> str:
    """The address without the preview, for the way back after another theme was chosen."""
    parts = urlsplit(str(url))
    query = [item for item in parse_qsl(parts.query, keep_blank_values=True) if item[0] not in PREVIEW_PARAMETERS]
    return parts._replace(query=urlencode(query)).geturl()


# Player


def clock(seconds: float) -> str:
    """75 -> 1:15, 3723 -> 1:02:03, like ``formatTime`` in helpers/time.ts."""
    hours, rest = divmod(max(0, int(seconds)), 3600)
    minutes, rest = divmod(rest, 60)
    return f"{hours}:{minutes:02}:{rest:02}" if hours else f"{minutes}:{rest:02}"


def length_label(seconds: float) -> str:
    """754 -> 13 min, 4663 -> 1 h 18 min, like ``formatDuration`` in helpers/time.ts."""
    if seconds <= 0:
        return ""
    minutes = max(1, int(seconds / 60 + 0.5))
    if minutes < 60:
        return f"{minutes} min"
    hours, rest = divmod(minutes, 60)
    return f"{hours} h {rest} min" if rest else f"{hours} h"


def clock_seconds(value: Any) -> float | None:
    """Seconds of a ``HH:MM:SS.mmm`` chapter start, or None."""
    try:
        parts = [float(part) for part in str(value).split(":")]
    except ValueError:
        return None
    if len(parts) > 3 or any(part < 0 for part in parts):
        return None
    seconds = 0.0
    for part in parts:
        seconds = seconds * 60 + part
    return seconds


def duration_seconds(audio) -> int:
    duration = getattr(audio, "duration", None)
    return int(duration.total_seconds()) if duration else 0


def has_transcript(audio) -> bool:
    """Whether a transcript file is stored; it is neither opened nor parsed here."""
    return hasattr(audio, "transcript") and bool(getattr(audio.transcript, "podlove", None))


def download_source(sources: list[dict[str, str]]) -> dict[str, str] | None:
    source = next((item for item in sources if item["mimeType"] == "audio/mpeg"), sources[0] if sources else None)
    if source is None:
        return None
    size = int(source.get("size") or 0)
    megabytes = size / 1048576
    digits = 1 if megabytes < 10 else 0
    # number_format cuts digits off. formatSize in helpers/time.ts writes the same label.
    label = f"{number_format(round(megabytes, digits), digits)} MB" if size > 0 else ""
    return {"url": source["url"], "size": label}


def page_link(context, page) -> str:
    return cast_vue_link(context, getattr(page, "page_url", None) or context.get("page_url"))


@register.simple_tag(takes_context=True)
def cast_vue_player(context, audio, page=None):
    """The full player of ``audio``: its texts for the template, ``props`` for the Vue component."""
    page = page or context.get("page")
    if audio is None or getattr(page, "pk", None) is None:
        return None
    sources = audio.audio
    if not sources:
        return None
    blog = context.get("blog")
    title = audio.title or page.title
    seconds = duration_seconds(audio)
    chapters = []
    for chapter in audio.chapters:
        start = clock_seconds(chapter["start"])
        if start is not None and chapter["title"]:
            chapters.append({"start": start, "time": clock(start), "title": chapter["title"]})
    for chapter, following in zip(chapters, [*(item["start"] for item in chapters[1:]), max(seconds, 0)]):
        # Longer chapters stand further apart, as in AudioPlayer.vue. A string, so no locale puts a comma.
        chapter["minutes"] = f"{min(20.0, max(0.0, (following - chapter['start']) / 60)):.1f}"
    transcript = has_transcript(audio)
    poster = page.get_cover_image_poster_url(request=context.get("request"), blog=blog)
    return {
        "title": title,
        "duration": clock(seconds) if seconds else "",
        "length": length_label(seconds),
        "chapters": chapters,
        "stops": [f"{item['start'] / seconds * 100:.2f}" for item in chapters if 0 < item["start"] < seconds],
        "download": download_source(sources),
        "has_transcript": transcript,
        "props": {
            "apiUrl": audio.get_podlove_url(page.pk),
            "title": page.title,
            "url": page_link(context, page),
            "episode": {
                "title": title,
                "subtitle": audio.subtitle or "",
                "show": {"title": getattr(blog, "title", ""), "poster": poster},
                "duration": seconds,
                "audio": sources,
                "chapters": [{"start": item["start"], "title": item["title"]} for item in chapters],
                "transcript": transcript,
            },
        },
    }


def body_audios(page) -> dict[int, Any]:
    lookup = getattr(page, "media_lookup", None) or {}
    return dict(lookup.get("audio", {}))


@register.simple_tag(takes_context=True)
def cast_vue_play_buttons(context, page):
    """One play button per audio of a listed post; the episode itself is loaded on demand.

    The first belongs to the stop on the line, the others carry the name of their audio.
    """
    if getattr(page, "pk", None) is None:
        return []
    audios = body_audios(page)
    podcast_audio = episode_audio(page)
    if podcast_audio is not None:
        audios = {podcast_audio.pk: podcast_audio, **audios}
    buttons = []
    for audio in audios.values():
        seconds = duration_seconds(audio)
        title = audio.title if buttons and audio.title else page.title
        buttons.append(
            {
                "title": title,
                "length": length_label(seconds),
                "props": {
                    "apiUrl": audio.get_podlove_url(page.pk),
                    "title": title,
                    "url": page_link(context, page),
                    "duration": seconds,
                },
            }
        )
    return buttons


def episode_audio(page):
    """The audio of an episode; None for a post, also when a list holds base Post objects."""
    from cast.models import Episode

    if not isinstance(page, Episode):
        if getattr(page, "content_type_id", None) is None:
            return None  # Listed by django-cast without its content type, and then already the right class.
        model = getattr(page, "specific_class", None)
        if model is None or not issubclass(model, Episode):
            return None
        page = page.specific
    return page.podcast_audio


@register.simple_tag
def cast_vue_episode_audio_id(page):
    audio = episode_audio(page)
    return audio.pk if audio is not None else None


@register.filter
def cast_vue_is_audio(value, audio_id) -> bool:
    """Whether an audio block holds this audio: its ID, or in previews the audio itself."""
    return audio_id is not None and getattr(value, "pk", value) == audio_id


@register.simple_tag
def cast_vue_cover(page, from_site=False) -> dict:
    """The post's own cover image with its real size; the blog's cover is not repeated on every post.

    With ``from_site`` it comes from the site itself, if the site includes ``cast.picture_urls``.
    """
    if not getattr(page, "cover_image_id", None):
        return {}
    try:
        cover = page.cover_image.get_rendition(POST_COVER_RENDITION)
    except Exception:  # The original is gone or broken; every storage has errors of its own.
        logger.warning("No cover rendition for page %s", getattr(page, "pk", None), exc_info=True)
        try:
            # django-cast's poster was probably made while the original was there.
            url = page.get_cover_image_poster_url(request=None, blog=None)
        except Exception:
            url = ""
        return {"url": url} if url else {}
    url = page_pictures.picture_address(cover) if from_site and page_pictures else cover.url
    return {"url": url, "width": cover.width, "height": cover.height}


@register.simple_tag
def cast_vue_cover_url(page) -> str:
    """Only the address of the cover image, for templates of sites."""
    return cast_vue_cover(page).get("url", "")


@register.simple_tag
def cast_vue_people(assignments) -> str:
    """The hosts and guests of an episode as one line: With Jochen, Dominik and Jan."""
    names = [assignment.display_name for assignment in assignments or []]
    if not names:
        return ""
    people = get_text_list(names, pgettext("cast-vue", "and"))
    return pgettext("cast-vue", "With %(people)s") % {"people": people}


@register.simple_tag
def cast_vue_blog_cover(blog):
    """The podcast's cover in screen size; the artwork itself is made for podcast directories."""
    cover = getattr(blog, "cover_image", None)
    if cover is None:
        return cover_url(blog)
    try:
        return cover.get_rendition(COVER_RENDITION).url
    except Exception:  # The original is gone or broken: the page shows no cover.
        logger.warning("No cover rendition for blog %s", blog.pk, exc_info=True)
        return ""


# Comments


def comment_tree(comments: list[dict[str, Any]]) -> list[dict[str, Any]]:
    """Nest the comments below their parents; replies to a removed comment are left out."""
    children: dict[int | None, list[dict[str, Any]]] = {}
    for comment in comments:
        children.setdefault(comment["parent"], []).append(comment)

    def branch(parent: int | None, depth: int) -> list[dict[str, Any]]:
        if depth > MAX_COMMENT_DEPTH:
            return []
        return [{**comment, "children": branch(comment["id"], depth + 1)} for comment in children.get(parent, [])]

    return branch(None, 1)


@register.simple_tag(takes_context=True)
def cast_vue_comments(context):
    """The comments of the page: a tree for the template, ``props`` for the Vue component."""
    page = context.get("page")
    blog = context.get("blog")
    enabled = bool(context.get("comments_are_enabled"))
    if getattr(page, "pk", None) is None or blog is None:
        return None
    comments = []
    for comment in page.comments:
        moment = localtime(comment["date"]) if is_aware(comment["date"]) else comment["date"]
        comments.append({**comment, "dateLabel": date_format(moment, "DATETIME_FORMAT")})
    security = page.comments_security_data if enabled else {}
    query = {
        "type": page.page_type,
        "slug": page.slug,
        "child_of": blog.pk,
        "fields": "comments,comments_security_data,comments_are_enabled",
    }
    return {
        "count": len(comments),
        "tree": comment_tree(comments),
        "enabled": bool(security),
        "props": {
            "comments": comments,
            "commentMeta": {
                **security,
                "postCommentUrl": blog.comment_post_url,
                # Empty on a page from the site's guest cache, like the token of every form there.
                "csrfToken": str(context.get("csrf_token") or "") if security else "",
                "commentsAreEnabled": bool(security),
            },
            "apiUrl": f"{blog.wagtail_api_pages_url}?{urlencode(query)}",
        },
    }


# Lists: search, filters and the archive as links


class ListLinks:
    """Addresses of the list with single filters changed; the page number is dropped."""

    def __init__(self, request) -> None:
        self.path = request.path
        self.query = request.GET.copy()
        self.query.pop("page", None)

    def get(self, name: str) -> str:
        return self.query.get(name, "").strip()

    def without(self, *names: str) -> list[tuple[str, str]]:
        """Remaining parameters, for the hidden inputs of a form."""
        return [(name, value) for name, value in self.query.items() if name not in names and value]

    def url(self, **changes: str) -> str:
        query = self.query.copy()
        for name, value in changes.items():
            if value:
                query[name] = value
            else:
                query.pop(name, None)
        for name in [name for name, value in query.items() if not value]:
            query.pop(name)
        encoded = query.urlencode()
        return f"{self.path}?{encoded}" if encoded else self.path


def facet_counts(facet) -> dict[Any, Any]:
    """Posts per facet: ``{month: count}`` for the archive, ``{slug: (name, count)}`` for tags and categories."""
    if facet.facet_counts:
        return facet.facet_counts
    # Up to django-cast 0.2.70 a list has only the choices of the form, such as ("python", "Python (3)").
    counts: dict[Any, Any] = {}
    for slug, label in facet.extra.get("choices") or []:
        name, _, number = str(label).removesuffix(")").rpartition(" (")
        if not number.isdigit():
            continue
        if name == slug and (month := re.fullmatch(r"(\d{4})-(\d{2})", slug)):
            counts[date(int(month[1]), int(month[2]), 1)] = int(number)
        else:
            counts[slug] = (name, int(number))
    return counts


def facet_entries(filterset, name: str, links: ListLinks) -> dict[str, Any] | None:
    facet = filterset.filters.get(name)
    if facet is None:
        return None
    selected = links.get(name)
    entries = [
        {
            "slug": slug,
            "name": label,
            "count": count,
            "selected": slug == selected,
            "url": links.url(**{name: "" if slug == selected else slug}),
        }
        for slug, (label, count) in facet_counts(facet).items()
        if count > 0 or slug == selected
    ]
    if not entries:
        return None
    entries.sort(key=lambda entry: (entry["name"].casefold(), entry["slug"]))
    return {"all": entries, "searchable": len(entries) > SEARCHABLE_FACETS}


def year_range(year: int) -> dict[str, str]:
    return {"date_after": f"{year:04d}-01-01", "date_before": f"{year:04d}-12-31"}


def archive_years(filterset, links: ListLinks, *, whole_years: bool) -> list[dict[str, Any]]:
    facet = filterset.filters.get("date_facets")
    if facet is None:
        return []
    selected = links.get("date_facets")
    current_range = {"date_after": links.get("date_after"), "date_before": links.get("date_before")}
    no_dates = {"date_facets": "", "date_after": "", "date_before": ""}
    years: dict[int, dict[str, Any]] = {}
    for month, count in sorted(facet_counts(facet).items(), reverse=True):
        if count <= 0:
            continue
        slug = f"{month.year:04d}-{month.month:02d}"
        year = years.setdefault(month.year, {"year": f"{month.year:04d}", "months": [None] * 12})
        is_selected = slug == selected
        year["months"][month.month - 1] = {
            "name": date_format(month, "F"),
            "count": count,
            "selected": is_selected,
            "url": links.url(**{**no_dates, "date_facets": "" if is_selected else slug}),
        }
    for number, year in years.items():
        whole = year_range(number)
        year["selected"] = not selected and current_range == whole
        year["url"] = links.url(**({**no_dates, **({} if year["selected"] else whole)})) if whole_years else ""
    return list(years.values())


def day_label(value: str) -> str:
    try:
        return date_format(date.fromisoformat(value), "SHORT_DATE_FORMAT")
    except ValueError:
        return value


def facet_name(filterset, name: str, slug: str) -> str:
    facet = filterset.filters.get(name)
    label, _ = facet_counts(facet).get(slug, (slug, 0)) if facet is not None else (slug, 0)
    return label


def active_filters(filterset, links: ListLinks) -> list[dict[str, str]]:
    """The filters in use, each with the address of the list without it."""
    chips = []
    if search := links.get("search"):
        chips.append(
            {"label": pgettext("cast-vue", "Search: %(query)s") % {"query": search}, "url": links.url(search="")}
        )
    if (slug := links.get("category_facets")) and "category_facets" in filterset.filters:
        label = pgettext("cast-vue", "Category: %(name)s") % {"name": facet_name(filterset, "category_facets", slug)}
        chips.append({"label": label, "url": links.url(category_facets="")})
    if (slug := links.get("tag_facets")) and "tag_facets" in filterset.filters:
        label = pgettext("cast-vue", "Tag: %(name)s") % {"name": facet_name(filterset, "tag_facets", slug)}
        chips.append({"label": label, "url": links.url(tag_facets="")})
    if (month := links.get("date_facets")) and "date_facets" in filterset.filters:
        try:
            label = date_format(date.fromisoformat(f"{month}-01"), "YEAR_MONTH_FORMAT")
        except ValueError:
            label = month
        chips.append({"label": label, "url": links.url(date_facets="")})
    after, before = links.get("date_after"), links.get("date_before")
    if (after or before) and "date" in filterset.filters:
        if after and before and after[4:] == "-01-01" and before == f"{after[:4]}-12-31":
            label = after[:4]
        elif after and before:
            label = pgettext("cast-vue", "%(from)s to %(until)s") % {
                "from": day_label(after),
                "until": day_label(before),
            }
        elif after:
            label = pgettext("cast-vue", "From %(date)s") % {"date": day_label(after)}
        else:
            label = pgettext("cast-vue", "Until %(date)s") % {"date": day_label(before)}
        chips.append({"label": label, "url": links.url(date_after="", date_before="")})
    if links.get("o") == "visible_date":
        chips.append({"label": pgettext("cast-vue", "Oldest first"), "url": links.url(o="")})
    return chips


@register.simple_tag(takes_context=True)
def cast_vue_list(context):
    """Search, filters and archive of a list page, as addresses that work without JavaScript."""
    request = context.get("request")
    filterset = context.get("filterset")
    if request is None or filterset is None:
        return None
    links = ListLinks(request)
    names = set(filterset.filters)
    date_range = "date" in names
    chips = active_filters(filterset, links)
    count = filterset.qs.count()
    if not count and "date_facets" in names:
        # Up to django-cast 0.2.70 the filterset of a list holds no posts, but how many each month has.
        count = sum(facet_counts(filterset.filters["date_facets"]).values())
    clear = links.url(
        **dict.fromkeys(
            ("search", "category_facets", "tag_facets", "date_facets", "date_after", "date_before", "o"), ""
        )
    )
    oldest_first = links.get("o") == "visible_date"
    is_podcast = bool((context.get("cv_subscribe") or {}).get("isPodcast"))
    if is_podcast:
        label = pgettext("cast-vue", "1 episode") if count == 1 else pgettext("cast-vue", "%(count)s episodes")
    else:
        label = pgettext("cast-vue", "1 post") if count == 1 else pgettext("cast-vue", "%(count)s posts")
    return {
        "action": links.path,
        "has_search": "search" in names,
        "search": links.get("search"),
        "search_hidden": links.without("search"),
        "has_order": "o" in names,
        "oldest_first": oldest_first,
        "newest_url": links.url(o=""),
        "oldest_url": links.url(o="visible_date"),
        "categories": facet_entries(filterset, "category_facets", links),
        "tags": facet_entries(filterset, "tag_facets", links),
        "months": [date_format(date(2000, month, 1), "F") for month in range(1, 13)],
        "years": archive_years(filterset, links, whole_years=date_range),
        "has_range": date_range,
        "date_after": links.get("date_after"),
        "date_before": links.get("date_before"),
        "range_hidden": links.without("date_after", "date_before", "date_facets"),
        "active": chips,
        "clear_url": clear,
        "count": count,
        "count_label": label.replace("%(count)s", str(count)),
        "is_podcast": is_podcast,
        "pages": max((number for number in context.get("page_range") or [1] if isinstance(number, int)), default=1),
    }


@register.simple_tag(takes_context=True)
def cast_vue_canonical(context, url):
    """The address search engines keep: filters are dropped, further pages stay their own."""
    number = context.get("page_number") or 1
    return f"{url}?page={number}" if url and number > 1 else url or ""
