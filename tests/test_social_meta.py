from types import SimpleNamespace

import pytest
from cast.models import Post
from django.template import Context, engines
from django.template.loader import get_template
from django.utils import timezone


@pytest.mark.parametrize(
    ("stream", "expected"),
    [
        ({"podcast_audio_url": "/only.mp3", "podcast_audio_mime_type": "audio/mpeg"}, "audio/mpeg"),
        ({"podcast_audio_url": "/episode.m4a", "podcast_audio_mime_type": "audio/mp4"}, "audio/mp4"),
        # Older django-cast releases name only an M4A stream and no type.
        ({"podcast_audio_url": "/episode.m4a"}, "audio/mp4"),
    ],
)
def test_player_card_names_the_type_of_its_stream(stream, expected):
    source = get_template("cast/vue/episode.html").template.source
    end = "{% endblock social_meta %}"
    block = source[source.index("{% block social_meta %}") : source.index(end) + len(end)]
    engine = engines["django"].engine
    context = {
        "parent": engine.from_string("{% block social_meta %}{% endblock social_meta %}"),
        "episode": SimpleNamespace(podcast_audio=object()),
        "page": Post(title="Episode", visible_date=timezone.now()),
        "social_cover_image_url": "/cover.jpg",
        **stream,
    }
    html = engine.from_string("{% extends parent %}" + block).render(Context(context))
    assert f'<meta name="twitter:player:stream" content="{stream["podcast_audio_url"]}">' in html
    assert f'<meta name="twitter:player:stream:content_type" content="{expected}">' in html
