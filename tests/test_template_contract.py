"""The theme contract django-cast expects from ``cast/vue/``.

django-cast discovers a theme only when the strictly required templates are
files, and reports a missing or broken soft-required template as ``cast.W002``.
The error views render ``404.html`` and ``500.html``; Django renders the 500
page without a request context, so it must not depend on one.
"""

from pathlib import Path

import pytest
from cast.checks import check_theme_contract
from cast.models.theme import (
    TemplateBaseDirectory,
    get_required_template_names,
    get_template_base_dir_choices,
)
from cast.views.defaults import page_not_found, server_error
from django.http import Http404
from django.test import RequestFactory
from django.urls import reverse
from wagtail.models import Site

THEME = "vue"
THEME_DIR = Path(__file__).parents[1] / "cast_vue" / "templates" / "cast" / THEME


@pytest.mark.parametrize("template_name", get_required_template_names())
def test_theme_ships_every_required_template(template_name):
    assert (THEME_DIR / template_name).is_file()


def test_django_cast_discovers_the_theme():
    assert THEME in dict(get_template_base_dir_choices())


def test_theme_contract_check_reports_nothing_for_the_theme():
    warnings = [message for message in check_theme_contract() if f"'{THEME}'" in message.msg]

    assert warnings == []


@pytest.fixture
def vue_request(db):
    site = Site.objects.get(is_default_site=True)
    site.hostname = "testserver"
    site.save()
    TemplateBaseDirectory.objects.update_or_create(site=site, defaults={"name": THEME})
    return RequestFactory().get("/missing/")


def test_not_found_renders_the_theme_template(vue_request):
    response = page_not_found(vue_request, Http404())

    assert response.status_code == 404
    content = response.content.decode()
    assert "<h1>Page not found</h1>" in content
    assert 'id="vue-configuration"' in content


def test_server_error_renders_the_theme_template_without_context(vue_request):
    response = server_error(vue_request)

    assert response.status_code == 500
    content = response.content.decode()
    assert "<h1>Server error</h1>" in content
    assert 'id="vue-configuration"' in content


# Link previews, canonical URL and robots policy (rendered with ``?theme=vue``).


@pytest.fixture
def site_blog(db):
    from cast.models import Podcast
    from django.core.cache import cache
    from wagtail.models import Page

    cache.clear()
    root = Page.get_first_root_node()
    Site.objects.filter(is_default_site=True).update(hostname="testserver", root_page=root)
    return root.add_child(instance=Podcast(title="Synthetic show", slug="show"))


@pytest.fixture
def owner(db):
    from django.contrib.auth import get_user_model

    return get_user_model().objects.create_user(username="synthetic-editor")


@pytest.fixture
def cover(db):
    from wagtail.images.models import Image
    from wagtail.images.tests.utils import get_test_image_file

    return Image.objects.create(title="Synthetic cover", file=get_test_image_file())


def _make_audio(owner, audio_format):
    from datetime import timedelta

    from cast.models import Audio
    from django.core.files.base import ContentFile

    item = Audio(user=owner, title="Synthetic audio", duration=timedelta(seconds=1))
    getattr(item, audio_format).save(f"sample.{audio_format}", ContentFile(b"synthetic media"), save=False)
    item.save(duration=False)
    return item


@pytest.fixture
def audio(owner, settings, tmp_path):
    settings.MEDIA_ROOT = tmp_path
    return _make_audio(owner, "m4a")


@pytest.fixture
def mp3_audio(owner, settings, tmp_path):
    settings.MEDIA_ROOT = tmp_path
    return _make_audio(owner, "mp3")


def _get_vue(client, url):
    response = client.get(url, {"theme": THEME})
    assert response.status_code == 200
    return response.content.decode()


def _meta(content, attribute, name):
    """The ``content`` values of all ``<meta {attribute}="{name}">`` tags."""
    import re

    return re.findall(rf'<meta {attribute}="{re.escape(name)}" content="([^"]*)">', content)


def test_post_has_one_canonical_and_link_preview_tags(client, site_blog, owner):
    from cast.models import Post

    post = site_blog.add_child(instance=Post(title="Synthetic post", slug="synthetic-post", owner=owner))
    content = _get_vue(client, post.url)

    assert content.count('rel="canonical"') == 1
    assert f'<link rel="canonical" href="http://testserver{post.url}">' in content
    assert _meta(content, "property", "og:url") == [f"http://testserver{post.url}"]
    assert _meta(content, "property", "og:title") == ["Synthetic post"]
    assert _meta(content, "name", "twitter:card") == ["summary"]
    assert _meta(content, "name", "twitter:title") == ["Synthetic post"]
    assert '"@type": "BlogPosting"' in content
    assert 'name="robots"' not in content


def test_episode_with_audio_and_cover_gets_a_player_card(client, site_blog, owner, audio, cover):
    from cast.models import Episode

    episode = site_blog.add_child(
        instance=Episode(title="Synthetic episode", slug="synthetic-episode", owner=owner, podcast_audio=audio)
    )
    episode.cover_image = cover
    episode.save_revision().publish()
    content = _get_vue(client, episode.url)

    assert content.count('rel="canonical"') == 1
    assert _meta(content, "name", "twitter:card") == ["player"]
    [player_url] = _meta(content, "name", "twitter:player")
    assert player_url.startswith("http://testserver/")
    audio_url = f"http://testserver{audio.m4a.url}"
    assert _meta(content, "name", "twitter:player:stream") == [audio_url]
    assert _meta(content, "property", "og:audio") == [audio_url]
    assert len(_meta(content, "property", "og:image")) == 1
    assert '"@type": "PodcastEpisode"' in content


def test_episode_with_audio_without_cover_keeps_a_summary_card(client, site_blog, owner, audio):
    from cast.models import Episode

    episode = site_blog.add_child(
        instance=Episode(title="Synthetic episode", slug="synthetic-episode", owner=owner, podcast_audio=audio)
    )
    content = _get_vue(client, episode.url)

    assert _meta(content, "name", "twitter:card") == ["summary"]
    assert _meta(content, "name", "twitter:player") == []
    assert _meta(content, "property", "og:audio") == [f"http://testserver{audio.m4a.url}"]
    assert '"@type": "PodcastEpisode"' in content


def test_episode_without_m4a_audio_gets_no_player_card(client, site_blog, owner, mp3_audio, cover):
    """django-cast's player plays the M4A file; without one the card must not point to it."""
    from cast.models import Episode

    episode = site_blog.add_child(
        instance=Episode(title="Synthetic episode", slug="synthetic-episode", owner=owner, podcast_audio=mp3_audio)
    )
    episode.cover_image = cover
    episode.save_revision().publish()
    content = _get_vue(client, episode.url)

    assert _meta(content, "name", "twitter:card") == ["summary_large_image"]
    assert _meta(content, "name", "twitter:player") == []
    assert _meta(content, "name", "twitter:player:stream") == []
    assert _meta(content, "property", "og:audio") == []
    assert '"@type": "PodcastEpisode"' in content


@pytest.mark.parametrize("noindex", [True, False])
def test_blog_pages_follow_the_blog_robots_policy(client, site_blog, owner, noindex):
    from cast.models import Post

    site_blog.noindex = noindex
    site_blog.save_revision().publish()
    post = site_blog.add_child(instance=Post(title="Synthetic post", slug="synthetic-post", owner=owner))
    pages = [
        site_blog.url,
        post.url,
        reverse("cast:feed_detail", kwargs={"slug": site_blog.slug}),
    ]

    for url in pages:
        robots = _meta(_get_vue(client, url), "name", "robots")
        assert robots == (["noindex, nofollow"] if noindex else []), url


@pytest.mark.parametrize("template_name", ["400.html", "403.html", "403_csrf.html", "404.html", "500.html"])
def test_error_pages_are_never_indexed(site_blog, template_name):
    from django.template.loader import render_to_string

    site_blog.noindex = True
    request = RequestFactory().get("/missing/")
    for context in ({}, {"blog": site_blog}):
        content = render_to_string(f"cast/{THEME}/{template_name}", context, request=request)
        assert _meta(content, "name", "robots") == ["noindex, nofollow"]
