from datetime import timedelta
from xml.etree import ElementTree

import pytest
from cast.models import Audio, Episode, Podcast
from django.contrib.auth import get_user_model
from django.core.cache import cache
from django.core.files.base import ContentFile
from django.urls import reverse
from wagtail.models import Page, PageViewRestriction, Site

pytestmark = pytest.mark.django_db


@pytest.fixture
def podcast():
    cache.clear()
    root = Page.get_first_root_node()
    Site.objects.filter(is_default_site=True).update(hostname="testserver", root_page=root)
    return root.add_child(instance=Podcast(title="Synthetic podcast", slug="show", template_base_dir="vue"))


@pytest.fixture
def episode(podcast, settings, tmp_path):
    settings.MEDIA_ROOT = tmp_path
    owner = get_user_model().objects.create_user(username="synthetic-editor")

    def create(title, audio_format):
        audio = Audio(user=owner, title=title, duration=timedelta(seconds=1))
        getattr(audio, audio_format).save(f"sample.{audio_format}", ContentFile(b"synthetic media"), save=False)
        audio.save(duration=False)
        return podcast.add_child(instance=Episode(title=title, owner=owner, podcast_audio=audio))

    return create


@pytest.mark.parametrize(
    ("route", "entry_tag"),
    [
        ("latest_entries_feed", "./channel/item"),
        ("latest_entries_atom_feed", "{http://www.w3.org/2005/Atom}entry"),
        ("podcast_feed_rss", "./channel/item"),
        ("podcast_feed_atom", "{http://www.w3.org/2005/Atom}entry"),
    ],
)
def test_linked_feeds_include_only_public_entries(client, podcast, episode, route, entry_tag):
    public = episode("Public synthetic episode", "m4a")
    restricted = episode("Restricted synthetic episode", "m4a")
    PageViewRestriction.objects.create(page=restricted, restriction_type=PageViewRestriction.LOGIN)
    params = {"slug": podcast.slug}
    if route.startswith("podcast_"):
        params["audio_format"] = "m4a"
    url = reverse(f"cast:{route}", kwargs=params)
    subscribe = client.get(reverse("cast:feed_detail", kwargs={"slug": podcast.slug}))
    assert subscribe.status_code == 200
    assert url in subscribe.content.decode()

    response = client.get(url)
    assert response.status_code == 200
    entries = ElementTree.fromstring(response.content).findall(entry_tag)
    assert [entry.findtext("{*}title") for entry in entries] == [public.title]


def test_archive_serializes_audio_from_concrete_episode(client, podcast, episode):
    item = episode("Synthetic episode without an audio block", "m4a")
    response = client.get(
        reverse("cast:api:wagtail:pages:listing"),
        {
            "type": "cast.Post",
            "child_of": podcast.pk,
            "theme": "vue",
            "fields": "html_overview,podlove_players",
            "use_post_filter": "true",
        },
    )
    assert response.status_code == 200
    [post] = response.json()["items"]
    player_url = item.podcast_audio.get_podlove_url(item.pk)
    assert f'data-episode-player-url="{player_url}"' in post["html_overview"]
