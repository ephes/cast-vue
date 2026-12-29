"""The pages Django renders: complete without JavaScript, with data for the Vue components."""

import html
import json
import re
from base64 import b64encode
from datetime import datetime, timedelta
from datetime import timezone as tz
from hashlib import sha256
from types import SimpleNamespace

import pytest
from cast.models import Audio, Blog, Episode, Podcast, Post
from django.contrib.auth import get_user_model
from django.core.cache import cache
from django.core.files.base import ContentFile
from django.urls import reverse
from django.utils import timezone, translation
from wagtail.images import get_image_model
from wagtail.images.models import SourceImageIOError
from wagtail.models import Page, Site

from cast_vue.csp import COLOR_SCHEME_SCRIPT_HASH
from cast_vue.page_html import load_images, name_frames, name_image_links, nest_headings, scrollable_code
from cast_vue.templatetags.cast_vue_page import (
    MAX_COMMENT_DEPTH,
    cast_vue_comments,
    cast_vue_cover,
    cast_vue_cover_url,
    cast_vue_people,
    cast_vue_pictures,
    cast_vue_place_pictures,
    comment_tree,
    download_source,
    length_label,
)

# Page HTML


@pytest.mark.parametrize(
    ("body", "level", "expected"),
    [
        ("<h3>a</h3><h4>b</h4>", 2, "<h2>a</h2><h3>b</h3>"),
        ('<h1 id="x">a</h1><h2>b</h2>', 2, '<h2 id="x">a</h2><h3>b</h3>'),
        ("<h2>a</h2><h5>b</h5><h2>c</h2>", 2, "<h2>a</h2><h3>b</h3><h2>c</h2>"),
        ("<h4>a</h4><h2>b</h2>", 3, "<h3>a</h3><h3>b</h3>"),
        ("<h2>a</h2><h6>b</h6>", 6, "<h6>a</h6><h6>b</h6>"),
        ("<p>no heading, <hr> only</p>", 2, "<p>no heading, <hr> only</p>"),
    ],
)
def test_headings_follow_the_heading_above_without_a_gap(body, level, expected):
    assert nest_headings(body, level) == expected


def test_only_the_first_image_of_an_opening_body_loads_at_once():
    body = '<img src="a"><img src="b"><img src="c" loading="eager"><iframe src="d"></iframe><video poster="e"></video>'
    assert load_images(body, first_is_prominent=True) == (
        '<img fetchpriority="high" src="a"><img loading="lazy" decoding="async" src="b">'
        '<img src="c" loading="eager"><iframe loading="lazy" src="d"></iframe>'
        '<video loading="lazy" poster="e"></video>'
    )
    below = f"<p>{'word ' * 100}</p><img src='a'>"
    assert "fetchpriority" not in load_images(below, first_is_prominent=True)
    assert load_images('<img src="a" width="300" height="200">', first_is_prominent=True) == (
        '<img fetchpriority="high" style="--cv-ratio: 1.5000" src="a" width="300" height="200">'
    )
    assert 'sizes="(max-width: 600px) calc(75vw - 2.625rem), 493px"' in load_images(
        '<source sizes="(max-width: 600px) 555px, 493px">', first_is_prominent=True
    )
    # A video at the start of the text is not kept waiting, an image after it is.
    film = '<iframe src="d"></iframe><video poster="e"></video><img src="b">'
    assert load_images(film, first_is_prominent=True) == (
        '<iframe loading="lazy" src="d"></iframe><video poster="e"></video>'
        '<img loading="lazy" decoding="async" src="b">'
    )
    assert load_images(film, first_is_prominent=False).count('loading="lazy"') == 3
    assert load_images('<img src="a">', first_is_prominent=False) == '<img loading="lazy" decoding="async" src="a">'


# Pages


@pytest.fixture
def root(db, settings, tmp_path):
    settings.MEDIA_ROOT = tmp_path
    cache.clear()
    root = Page.get_first_root_node()
    Site.objects.filter(is_default_site=True).update(hostname="testserver", root_page=root)
    return root


@pytest.fixture
def owner(db):
    return get_user_model().objects.create_user(username="synthetic-editor")


@pytest.fixture
def make_audio(owner, root):
    def make(title):
        audio = Audio(user=owner, title=title, duration=timedelta(seconds=754))
        audio.mp3.save("sample.mp3", ContentFile(b"synthetic media"), save=False)
        audio.save(duration=False)
        return audio

    return make


def body(*overview, detail=()):
    return json.dumps(
        [
            {"type": "overview", "value": [{"type": kind, "value": value} for kind, value in overview]},
            {"type": "detail", "value": [{"type": kind, "value": value} for kind, value in detail]},
        ]
    )


@pytest.fixture
def podcast(root):
    return root.add_child(instance=Podcast(title="Synthetic show", slug="show", description="<p>About it</p>"))


@pytest.fixture
def blog(root):
    return root.add_child(instance=Blog(title="Synthetic blog", slug="blog"))


def test_a_link_with_only_an_unnamed_image_gets_a_name():
    unnamed = '<a href="/a.jpg"><picture><img src="a" alt=""></picture></a>'
    assert name_image_links(unnamed, "Open") == unnamed.replace("<a ", '<a aria-label="Open" ')
    for named in (
        '<a href="/a.jpg"><img src="a" alt="A cat"></a>',
        '<a href="/a.jpg"><img src="a" alt=""> Text</a>',
        '<a href="/a.jpg" title="A cat"><img src="a" alt=""></a>',
        '<a href="/a.jpg">Text</a>',
    ):
        assert name_image_links(named, "Open") == named


def test_embedded_pages_have_a_name():
    name = "From %(host)s"
    frame = '<iframe src="https://www.example.com/a?b&amp;c" width="1">'
    assert name_frames(frame, name) == frame.replace("<iframe ", '<iframe title="From example.com" ')
    for kept in ('<iframe title="Film" src="https://example.com/">', '<iframe src="/own/">', '<iframe src="//[">'):
        assert name_frames(kept, name) == kept


def test_code_is_reachable_by_keyboard():
    assert scrollable_code('<pre class="shell">a</pre><pre>b</pre><pre tabindex="-1">c</pre>') == (
        '<pre tabindex="0" class="shell">a</pre><pre tabindex="0">b</pre><pre tabindex="-1">c</pre>'
    )


def get_page(client, url, **params):
    response = client.get(url, {"theme": "vue", **params})
    assert response.status_code == 200
    return response.content.decode()


def islands(content, name):
    found = re.findall(rf'data-cv-island="{name}" data-cv-props="([^"]*)"', content)
    return [json.loads(html.unescape(props)) for props in found]


def headings(content):
    return [int(level) for level in re.findall(r"<h([1-6])[\s>]", content)]


def assert_no_heading_gap(content):
    levels = headings(content)
    assert levels.count(1) == 1
    assert all(new <= old + 1 for old, new in zip([0, *levels], levels))


def test_episode_page_brings_player_chapters_and_show_notes(client, podcast, owner, make_audio):
    audio = make_audio("Synthetic audio")
    audio.chaptermarks.create(start="00:00:00", title="Intro")
    audio.chaptermarks.create(start="00:06:40", title="Second <b>part</b>")
    other = make_audio("Bonus")
    episode = podcast.add_child(
        instance=Episode(
            title="Synthetic episode",
            slug="episode",
            owner=owner,
            podcast_audio=audio,
            body=body(
                ("paragraph", "<h3>Topics</h3>"),
                ("audio", audio.pk),
                detail=[("paragraph", "<h5>Links</h5>"), ("audio", other.pk)],
            ),
        )
    )
    content = get_page(client, episode.url)

    main, bonus = islands(content, "player")  # the episode's own audio block is not a second player
    assert main["apiUrl"] == audio.get_podlove_url(episode.pk)
    assert main["url"] == f"{episode.url}?theme=vue"
    assert main["episode"]["duration"] == 754
    assert main["episode"]["chapters"][1] == {"start": 400.0, "title": "Second <b>part</b>"}
    assert main["episode"]["transcript"] is False
    assert bonus["apiUrl"] == other.get_podlove_url(episode.pk)
    assert "Second &lt;b&gt;part&lt;/b&gt;" in content
    assert "6:40" in content and "12:34" in content
    assert (
        content.index("Synthetic episode</h1>")
        < content.index('data-cv-island="player"')
        < content.index("Topics</h2>")
    )
    assert_no_heading_gap(content)
    assert "podlove-player" not in content


def test_list_renders_posts_with_play_buttons_and_no_full_player(client, podcast, owner, make_audio):
    audio = make_audio("Synthetic audio")
    episode = podcast.add_child(
        instance=Episode(
            title="Synthetic episode",
            slug="episode",
            owner=owner,
            podcast_audio=audio,
            body=body(("paragraph", "<h2>Topics</h2>"), detail=[("paragraph", "<p>Only on the page</p>")]),
        )
    )
    post = podcast.add_child(
        instance=Post(title="Synthetic post", slug="post", owner=owner, body=body(("audio", audio.pk)))
    )
    post.save(sync_media=True)
    content = get_page(client, podcast.url)

    buttons = {button["title"]: button for button in islands(content, "play")}
    assert buttons["Synthetic episode"] == {
        "apiUrl": audio.get_podlove_url(episode.pk),
        "title": "Synthetic episode",
        "url": f"{episode.url}?theme=vue",
        "duration": 754,
    }
    assert set(buttons) == {"Synthetic episode", "Synthetic post"}
    assert islands(content, "player") == []
    assert "No episodes found." in get_page(client, podcast.url, search="nothing")
    assert "Topics" in content and "About it" in content
    assert "Only on the page" not in content
    assert f'<h3 class="cv-entry__title"><a href="{episode.url}?theme=vue">' in content  # a preview stays one
    assert_no_heading_gap(content)
    assert f'<link rel="canonical" href="{podcast.full_url}">' in content


def test_further_audio_of_a_listed_post_carries_its_own_name(client, podcast, owner, make_audio):
    main, bonus = make_audio("Main"), make_audio("Bonus")
    episode = podcast.add_child(
        instance=Episode(
            title="Two",
            slug="two",
            owner=owner,
            podcast_audio=main,
            body=body(("audio", main.pk), ("audio", bonus.pk)),
        )
    )
    episode.save(sync_media=True)
    content = get_page(client, podcast.url)
    assert [button["title"] for button in islands(content, "play")] == ["Two", "Bonus"]
    assert content.count('class="cv-entry__actions"') == content.count('class="cv-entry__audio"') == 1


def test_people_of_an_episode_read_as_a_sentence():
    people = [SimpleNamespace(display_name=name) for name in ("Ada", "Ben", "Cleo <b>")]
    assert cast_vue_people([]) == cast_vue_people(None) == ""
    assert cast_vue_people(people[:1]) == "With Ada"
    assert cast_vue_people(people) == "With Ada, Ben and Cleo <b>"  # a plain string, the template escapes it
    with translation.override("de"):
        assert cast_vue_people(people[:2]) == "Mit Ada und Ben"


def test_a_podcast_counts_episodes_and_a_blog_posts(client, podcast, blog):
    assert "0 episodes" in get_page(client, podcast.url)
    empty = get_page(client, blog.url, search="nothing")
    assert "0 posts" in empty and 'class="cv-end"' in empty and "Clear all filters" in empty


def test_feed_keeps_django_casts_own_markup(client, podcast, owner, make_audio):
    podcast.add_child(
        instance=Post(title="Post", slug="post", owner=owner, body=body(("audio", make_audio("Audio").pk)))
    )
    content = client.get(reverse("cast:latest_entries_feed", kwargs={"slug": podcast.slug})).content.decode()
    assert "data-cv-island" not in content


def test_search_filters_and_archive_are_links_that_keep_each_other(client, blog, owner):
    for title, month, tag in [("One", 3, "python"), ("Two", 3, "css"), ("Three", 5, "python")]:
        post = blog.add_child(
            instance=Post(
                title=title, slug=title.lower(), owner=owner, visible_date=datetime(2024, month, 2, tzinfo=tz.utc)
            )
        )
        post.tags.add(tag)
        post.save()
    content = get_page(client, blog.url, tag_facets="python", page="1")

    links = [html.unescape(link) for link in re.findall(r'href="([^"]*)"', content)]
    assert f"{blog.url}?theme=vue&tag_facets=python&date_facets=2024-03" in links
    assert f"{blog.url}?theme=vue&tag_facets=python&o=visible_date" in links
    assert f"{blog.url}?theme=vue" in links  # the active filter links to the list without it
    assert '<input type="hidden" name="tag_facets" value="python">' in content
    assert "2 posts" in content
    assert ">One</a>" in content and ">Two</a>" not in content


def test_an_empty_result_offers_the_way_back(client, blog):
    content = get_page(client, blog.url, search="nothing-at-all")
    assert "No posts found." in content
    assert f'class="cv-active__clear" href="{blog.url}?theme=vue"' in content


def test_further_pages_are_their_own_canonical_address(client, blog, owner, settings, monkeypatch):
    from cast import appsettings

    monkeypatch.setattr(appsettings, "POST_LIST_PAGINATION", 1, raising=False)
    for number in range(3):
        blog.add_child(instance=Post(title=f"Post {number}", slug=f"post-{number}", owner=owner))
    content = get_page(client, blog.url, page="2")
    assert f'<link rel="canonical" href="{blog.full_url}?page=2">' in content
    assert 'rel="next" href="?page=3&amp;theme=vue"' in content


def test_comments_are_nested_in_the_page_and_handed_to_the_component(client, blog, owner, settings):
    from django.contrib.contenttypes.models import ContentType
    from django_comments import get_model

    settings.CAST_COMMENTS_ENABLED = True
    blog.comments_enabled = True
    blog.save()
    post = blog.add_child(instance=Post(title="Post", slug="post", owner=owner, comments_enabled=True))
    target = {"content_type": ContentType.objects.get_for_model(Post), "object_pk": str(post.pk), "site_id": 1}
    first = get_model().objects.create(user_name="Ada", comment="<i>First</i>", **target)
    get_model().objects.create(user_name="Bob", comment="Answer", parent=first, **target)
    content = get_page(client, post.url)

    [props] = islands(content, "comments")
    assert [(comment["user"], comment["parent"]) for comment in props["comments"]] == [
        ("Ada", None),
        ("Bob", first.pk),
    ]
    assert props["commentMeta"]["commentsAreEnabled"] is True
    assert props["commentMeta"]["object_pk"] == str(post.pk)
    assert props["commentMeta"]["security_hash"]
    assert "&lt;i&gt;First&lt;/i&gt;</div>" in content
    assert content.index("cv-comment__children") < content.index("Answer</div>")

    answer = client.get(props["apiUrl"]).json()["items"]
    assert [comment["user"] for comment in answer[0]["comments"]] == ["Ada", "Bob"]


def test_a_missing_or_foreign_post_shows_no_comment_section(client, blog, owner):
    post = blog.add_child(instance=Post(title="Post", slug="post", owner=owner, comments_enabled=False))
    assert 'data-cv-island="comments"' not in get_page(client, post.url)


def test_the_csp_hash_covers_the_only_inline_script(client, blog):
    content = get_page(client, blog.url)
    scripts = re.findall(r"<script(?![^>]*(?:src=|application/))[^>]*>(.*?)</script>", content, re.S)
    [script] = [script for script in scripts if script.strip()]
    assert COLOR_SCHEME_SCRIPT_HASH == f"'sha256-{b64encode(sha256(script.encode()).digest()).decode()}'"


def test_the_theme_can_be_changed_without_javascript(client, blog):
    content = get_page(client, blog.url)
    assert f'action="{reverse("cast:select-theme")}"' in content
    assert '<option value="vue" selected>' in content
    response = client.post(reverse("cast:select-theme"), {"template_base_dir": "plain", "next": blog.url})
    assert response.status_code == 302
    assert 'id="cv-app"' not in client.get(blog.url).content.decode()


@pytest.mark.parametrize("saved", [True, False])
def test_the_editor_preview_shows_unsaved_content(podcast, owner, make_audio, saved):
    audio = make_audio("Synthetic audio")
    podcast.template_base_dir = "vue"
    podcast.save()
    episode = Episode(title="Before", slug="draft", owner=owner, podcast_audio=audio, body=body(("audio", audio.pk)))
    if saved:
        podcast.add_child(instance=episode)
    else:  # as in Wagtail's preview of a page that is being created
        episode.set_url_path(podcast)
        episode.depth = podcast.depth + 1
        episode.path = Page._get_children_path_interval(podcast.path)[1]
    episode.title = "Not saved yet"
    response = episode.make_preview_request()
    assert response.status_code == 200
    content = response.content.decode()
    assert 'id="cv-app"' in content
    assert "Not saved yet</h1>" in content


def test_choosing_a_theme_leaves_the_preview(client, blog):
    content = get_page(client, blog.url, search="django")
    assert f'name="next" value="{blog.url}?search=django"' in content


@pytest.mark.parametrize("cover", [False, True])
def test_an_image_that_opens_the_post_loads_at_once(client, blog, owner, cover):
    from wagtail.images.tests.utils import get_test_image_file

    image = get_image_model().objects.create(title="Synthetic image", file=get_test_image_file(size=(800, 600)))
    post = blog.add_child(
        instance=Post(
            title="Post",
            slug="post",
            owner=owner,
            cover_image=image if cover else None,
            body=body(("paragraph", "<p>Short.</p>"), ("image", image.pk), ("image", image.pk)),
        )
    )
    post.save(sync_media=True)
    before, text = get_page(client, post.url).split('class="cv-post__body', 1)
    # The real size, so that the text below does not move when the cover arrives.
    assert ('width="512" height="384"' in before) == cover
    assert text.count("<img") == 2
    assert text.count('fetchpriority="high"') == (0 if cover else 1)
    assert text.count('loading="lazy"') == (2 if cover else 1)


def test_an_upright_cover_is_as_wide_as_the_others(client, blog, owner):
    from wagtail.images.tests.utils import get_test_image_file

    image = get_image_model().objects.create(title="Synthetic image", file=get_test_image_file(size=(600, 900)))
    post = blog.add_child(instance=Post(title="Post", slug="post", owner=owner, cover_image=image))
    assert 'width="512" height="768"' in get_page(client, post.url)


@pytest.mark.parametrize("cover", [False, True])
def test_the_first_pictures_of_a_post_come_from_the_site(client, blog, owner, cover):
    pytest.importorskip("cast.page_pictures")
    from cast.models import Video
    from wagtail.images.tests.utils import get_test_image_file

    image = get_image_model().objects.create(title="Synthetic image", file=get_test_image_file(size=(800, 600)))
    video = Video(user=owner, title="Video", original="cast_videos/a.mp4", poster="cast_videos/poster/a.jpg")
    video.save(poster=False)
    post = blog.add_child(
        instance=Post(
            title="Post",
            slug="post",
            owner=owner,
            cover_image=image if cover else None,
            body=body(("paragraph", "<p>Short.</p>"), ("image", image.pk), ("video", video.pk)),
        )
    )
    post.save(sync_media=True)
    before, text = get_page(client, post.url).split('class="cv-post__body', 1)
    assert (f'class="cv-post__cover" src="/page-pictures/picture/{image.pk}/' in before) == cover
    # Below a cover the picture of the text can wait; the storage has it in more sizes.
    assert (f'<source media="(max-width: 480px)" srcset="/page-pictures/picture/{image.pk}/' in text) != cover
    assert f'poster="/page-pictures/poster/{video.pk}/' in text
    assert "/page-pictures/" not in get_page(client, blog.url)
    assert "/page-pictures/" not in client.get(f"{blog.url}feed/rss.xml").content.decode()


def test_a_gallery_links_its_large_images_with_captions(client, blog, owner):
    from cast.models import Gallery
    from wagtail.images.tests.utils import get_test_image_file

    image = get_image_model().objects.create(title="Synthetic image", file=get_test_image_file(size=(800, 600)))
    gallery = Gallery.objects.create()
    gallery.images.add(image)
    value = {"layout": "default", "gallery": [{"type": "item", "value": image.pk}]}
    post = blog.add_child(instance=Post(title="Post", slug="post", owner=owner, body=body(("gallery", value))))
    post.save(sync_media=True, create_renditions=True)
    content = get_page(client, post.url)
    assert re.search(r'<a class="cv-photo" href="[^"]+" data-cv-image>', content)


def test_pages_work_with_an_older_django_cast(monkeypatch):
    monkeypatch.setattr("cast_vue.templatetags.cast_vue_page.page_pictures", None)
    cover = SimpleNamespace(url="/cover.webp", width=2, height=1)
    page = SimpleNamespace(cover_image_id=1, cover_image=SimpleNamespace(get_rendition=lambda spec: cover))
    assert cast_vue_cover(page, from_site=True)["url"] == "/cover.webp"
    assert cast_vue_pictures(page, lead=True) == {}
    assert cast_vue_place_pictures("<img>", {}) == "<img>"


@pytest.mark.parametrize("content", [None, b"not an image", "cut off"])
def test_a_broken_cover_breaks_no_list(client, blog, owner, content):
    from wagtail.images.tests.utils import get_test_image_file

    image = get_image_model().objects.create(title="Synthetic image", file=get_test_image_file(size=(800, 600)))
    for slug, cover in (("broken", image), ("other", None)):
        blog.add_child(
            instance=Post(
                title=f"Post {slug}",
                slug=slug,
                owner=owner,
                cover_image=cover,
                body=body(("paragraph", "<p>Short.</p>")),
            )
        )
    if content is None:
        image.file.storage.delete(image.file.name)
    else:
        if content == "cut off":
            with image.file.open("rb") as file:
                content = file.read()[:60]
        with open(image.file.path, "wb") as file:
            file.write(content)

    html = get_page(client, blog.url)
    assert "Post broken" in html and "Post other" in html
    assert "cv-post__cover" not in html


def test_a_cover_without_its_original_falls_back_to_the_poster():
    def missing(spec):
        raise SourceImageIOError

    page = SimpleNamespace(
        cover_image_id=1,
        cover_image=SimpleNamespace(get_rendition=missing),
        get_cover_image_poster_url=lambda request, blog: "/poster.webp",
    )
    assert cast_vue_cover_url(page) == "/poster.webp"


# Lists and players in detail


def test_the_cover_of_a_podcast_stands_on_its_list_and_may_be_broken(client, podcast):
    from wagtail.images.tests.utils import get_test_image_file

    image = get_image_model().objects.create(title="Synthetic image", file=get_test_image_file(size=(800, 800)))
    podcast.cover_image = image
    podcast.save()
    assert 'class="cv-masthead__cover" src="/' in get_page(client, podcast.url)

    image.renditions.all().delete()
    cache.clear()
    image.file.storage.delete(image.file.name)
    content = get_page(client, podcast.url)
    assert "cv-masthead__cover" not in content and "Synthetic show" in content


@pytest.fixture
def dated_posts(blog, owner):
    for number, (year, month) in enumerate([(2024, 3), (2024, 5), (2023, 5)]):
        post = blog.add_child(
            instance=Post(
                title=f"Post {number}",
                slug=f"post-{number}",
                owner=owner,
                visible_date=datetime(year, month, 2, tzinfo=tz.utc),
            )
        )
        post.tags.add(*(["python"] if number else [f"tag-{index:02}" for index in range(12)]))
        post.save()


def active_filters(content):
    """The filters in use, as {label: address of the list without the filter}."""
    [block] = re.findall(r'<(?:ul|div|p)[^>]*class="cv-active".*?cv-active__clear', content, re.DOTALL)
    links = re.findall(r'<a[^>]*href="([^"]*)"[^>]*>(.*?)</a>', block, re.DOTALL)
    return {" ".join(re.sub(r"<[^>]+>", " ", label).split()): html.unescape(url) for url, label in links}


@pytest.mark.parametrize(
    ("query", "label"),
    [
        ({"date_facets": "2024-03"}, "March 2024"),
        ({"date_after": "2024-01-01", "date_before": "2024-12-31"}, "2024"),
        ({"o": "visible_date"}, "Oldest first"),
        ({"tag_facets": "python"}, "Tag: python"),
    ],
)
def test_a_filter_in_use_is_named_and_can_be_dropped(client, blog, dated_posts, query, label):
    filters = active_filters(get_page(client, blog.url, search="Post", **query))
    [(text, url)] = [(text, url) for text, url in filters.items() if label in text]
    assert url == f"{blog.url}?theme=vue&search=Post"


def test_a_whole_year_can_be_chosen_and_dropped(client, blog, dated_posts):
    year = f"{blog.url}?theme=vue&date_after=2024-01-01&date_before=2024-12-31"
    links = [html.unescape(link) for link in re.findall(r'href="([^"]*)"', get_page(client, blog.url))]
    assert year in links
    content = client.get(year).content.decode()
    assert "2 posts" in content
    [chosen] = re.findall(r'<a[^>]*href="([^"]*)"[^>]*aria-current="true"[^>]*>\s*2024', content)
    assert html.unescape(chosen) == f"{blog.url}?theme=vue"
    assert "1 post<" in " ".join(get_page(client, blog.url, date_facets="2024-03").split()).replace(" <", "<")


def test_many_tags_bring_a_field_to_narrow_them(client, blog, dated_posts):
    assert "data-cv-finder-field" in get_page(client, blog.url)  # 13 tags
    post = Post.objects.get(slug="post-0")
    post.tags.clear()
    post.save()
    cache.clear()
    assert "data-cv-finder-field" not in get_page(client, blog.url)


def test_the_player_marks_chapters_and_offers_the_mp3(client, podcast, owner, make_audio):
    from cast.models import Transcript

    audio = make_audio("Synthetic audio")
    audio.m4a.save("sample.m4a", ContentFile(b"synthetic media"), save=False)
    audio.save(duration=False)
    for start, title in (("00:00:00", "Intro"), ("00:06:17", "Middle"), ("01:00:00", "Beyond the end")):
        audio.chaptermarks.create(start=start, title=title)
    transcript = Transcript(audio=audio)
    transcript.podlove.save("transcript.json", ContentFile(b'{"transcripts": []}'), save=False)
    transcript.save()
    episode = podcast.add_child(instance=Episode(title="Episode", slug="episode", owner=owner, podcast_audio=audio))
    content = get_page(client, episode.url)
    [player] = islands(content, "player")
    assert player["episode"]["transcript"] is True
    assert re.findall(r"cv-seek__stop[^>]*--cv-at: ([\d.]+)%", content) == ["50.00"]
    [download] = re.findall(r"<a[^>]* download>", content)
    assert ".mp3" in download


@pytest.mark.parametrize(
    "language, size, label", [("en", 2831155, "2.7 MB"), ("de", 2831155, "2,7 MB"), ("de", 82418073, "79 MB")]
)
def test_the_size_of_a_download_is_written_in_the_language_of_the_page(language, size, label):
    with translation.override(language):
        assert download_source([{"url": "/a.mp3", "mimeType": "audio/mpeg", "size": str(size)}])["size"] == label


@pytest.mark.parametrize(
    ("seconds", "label"),
    [(0, ""), (20, "1 min"), (89, "1 min"), (90, "2 min"), (3570, "1 h"), (3600, "1 h"), (4663, "1 h 18 min")],
)
def test_lengths_are_rounded_to_minutes(seconds, label):
    assert length_label(seconds) == label


def test_replies_nest_no_deeper_than_the_limit():
    comments = [{"id": number, "parent": number - 1 if number > 1 else None} for number in range(1, 40)]
    depth, level = 0, comment_tree(comments)
    while level:
        depth, level = depth + 1, level[0]["children"]
    assert depth == MAX_COMMENT_DEPTH


def test_the_time_of_a_comment_is_local(settings):
    settings.TIME_ZONE = "Europe/Berlin"
    page = SimpleNamespace(
        pk=1,
        slug="post",
        page_type="cast.Post",
        comments=[{"id": 1, "parent": None, "date": datetime(2024, 6, 30, 22, 30, tzinfo=tz.utc)}],
    )
    blog = SimpleNamespace(pk=2, comment_post_url="/post/", wagtail_api_pages_url="/api/")
    with timezone.override("Europe/Berlin"):
        [comment] = cast_vue_comments({"page": page, "blog": blog})["props"]["comments"]
    assert comment["dateLabel"].startswith("July 1, 2024")


def test_code_and_script_of_a_finished_page(client, blog, owner):
    code = {"language": "python", "source": "print(1)"}
    post = blog.add_child(instance=Post(title="Post", slug="post", owner=owner, body=body(("code", code))))
    content = get_page(client, post.url)
    assert re.search(r'<(?:pre|div)[^>]*tabindex="0"', content)
    assert re.search(
        r'<script[^>]*type="module"[^>]*fetchpriority="low"|fetchpriority="low"[^>]*type="module"', content
    )
