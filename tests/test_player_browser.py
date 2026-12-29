"""The built player with audio files that are missing, damaged or break off, in Chromium and WebKit.

CAST_RUN_BROWSER=1 python -m pytest tests/test_player_browser.py
"""

import html
import json
import mimetypes
import os
import re
import threading
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import urlsplit

import pytest
from cast.models import Episode
from django.contrib.staticfiles import finders

from .test_pages import body, get_page, make_audio, owner, podcast, root  # noqa: F401 (fixtures)

if os.environ.get("CAST_RUN_BROWSER") != "1":
    pytest.skip("opt-in: CAST_RUN_BROWSER=1", allow_module_level=True)
playwright_api = pytest.importorskip("playwright.sync_api")
expect = playwright_api.expect

DURATION = 754  # of the episode in `make_audio`
BREAK = 200  # seconds of /breaking.mp3 that arrive
FAILED = "The audio could not be played."


def silence() -> bytes:
    """An MP3 file of silent frames (128 kbit/s, 44.1 kHz), long enough that no browser reads all of it at once."""
    return bytes.fromhex("fffb9000").ljust(417, b"\0") * (DURATION * 44100 // 1152)


class Site(ThreadingHTTPServer):
    """Serves pages, static files and audio. WebKit only plays audio from a server that knows ranges."""

    daemon_threads = True

    def __init__(self) -> None:
        super().__init__(("127.0.0.1", 0), Handler)
        self.url = f"http://127.0.0.1:{self.server_port}"
        self.good = silence()
        self.files = {"/good.mp3": self.good, "/damaged.mp3": b"damaged" * 1000}
        self.broken_off = threading.Event()  # until then /breaking.mp3 stops at BREAK, but the connection holds


class Handler(BaseHTTPRequestHandler):
    server: Site

    def log_message(self, *args: object) -> None:
        pass

    def do_GET(self) -> None:
        path = urlsplit(self.path).path
        content = self.server.files.get(path)
        start, breaks = 0, False
        if content is None and path == "/interrupted.mp3":
            self.close_connection = True
            return
        if content is None and path == "/breaking.mp3" and not self.server.broken_off.is_set():
            content, breaks = self.server.good, True
        if content is None and path.startswith("/static/") and (found := finders.find(path.removeprefix("/static/"))):
            content = Path(found).read_bytes()
        content_type = mimetypes.guess_type(path)[0] or "text/html; charset=utf-8"
        requested = re.fullmatch(r"bytes=(\d+)-(\d*)", self.headers.get("Range", ""))
        if content is None:
            self.send_response(404)
            content = b"missing"
        elif requested:
            start, total = int(requested[1]), len(content)
            end = min(int(requested[2] or total), total - 1)
            self.send_response(206)
            self.send_header("Content-Range", f"bytes {start}-{end}/{total}")
            content = content[start : end + 1]
        else:
            self.send_response(200)
        self.send_header("Accept-Ranges", "bytes")
        self.send_header("Content-Type", content_type)
        self.send_header("Content-Length", str(len(content)))
        self.end_headers()
        try:
            if breaks:
                self.close_connection = True
                arrives = max(0, len(self.server.good) * BREAK // DURATION - start)
                self.wfile.write(content[:arrives])
                if len(content) > arrives:
                    self.server.broken_off.wait(60)
            else:
                self.wfile.write(content)
        except OSError:
            pass  # The browser has read enough.


@pytest.fixture
def media_site():
    server = Site()
    threading.Thread(target=server.serve_forever, daemon=True).start()
    yield server
    server.broken_off.set()
    server.shutdown()
    server.server_close()


@pytest.fixture
def open_player(client, podcast, owner, make_audio, media_site):  # noqa: F811
    """Puts the page of an episode with the named files on the site. The database is only needed here."""
    audio = make_audio("Synthetic audio")
    audio.chaptermarks.create(start="00:00:00", title="Intro")
    audio.chaptermarks.create(start="00:00:07", title="Second part")
    audio.chaptermarks.create(start="00:03:10", title="Third part")
    episode = podcast.add_child(
        instance=Episode(title="Synthetic episode", slug="episode", owner=owner, podcast_audio=audio, body=body())
    )
    content = get_page(client, episode.url)
    api_url = audio.get_podlove_url(episode.pk)
    api = client.get(api_url).json()
    manifest = json.loads(Path(finders.find("cast_vue/manifest.json")).read_text())["js/cast_vue/main.ts"]
    built = f'<link rel="stylesheet" href="/static/cast_vue/{manifest["css"][0]}">'
    built += f'<script type="module" src="/static/cast_vue/{manifest["file"]}"></script>'

    def with_files(match: re.Match, files: list[dict]) -> str:
        props = json.loads(html.unescape(match[1]))
        props["episode"]["audio"] = files
        return f'data-cv-island="player" data-cv-props="{html.escape(json.dumps(props))}"'

    def show(page, *names: str) -> None:
        files = [{"url": f"/{name}.mp3", "mimeType": "audio/mpeg", "size": 1, "title": name} for name in names]
        shown, players = re.subn(
            r'data-cv-island="player" data-cv-props="([^"]*)"', lambda match: with_files(match, files), content
        )
        assert players == 1
        media_site.files["/episode/"] = shown.replace("</head>", f"{built}</head>").encode()
        media_site.files[urlsplit(api_url).path] = json.dumps({**api, "audio": files}).encode()
        page.goto(f"{media_site.url}/episode/")

    return show


# Django refuses the ORM once Playwright runs, so `open_player` has to come first.
@pytest.fixture(params=["chromium", "webkit"])
def page(request, open_player, media_site):
    with playwright_api.sync_playwright() as playwright:
        browser_type = getattr(playwright, request.param)
        if not Path(browser_type.executable_path).exists():
            pytest.skip(f"playwright install {request.param}")
        browser = browser_type.launch()
        try:
            page = browser.new_page()
            # Vite's development server, which the test settings name.
            page.route(lambda url: not url.startswith(media_site.url), lambda route: route.abort())
            # The audio element of the player is not in the page.
            page.add_init_script(
                "{ const Native = Audio; Audio = function () { return (window.audio = new Native()); }; }"
            )
            yield page
        finally:
            browser.close()


def play_button(page):
    return page.locator(".cv-player__controls .cv-player__play")


def expect_failure(page) -> None:
    alert = page.locator(".cv-player [role=alert]")
    expect(alert).to_contain_text(FAILED, timeout=15000)
    expect(alert).to_be_visible()
    expect(play_button(page)).to_have_attribute("aria-label", "Play")
    expect(page.locator(".cv-player .cv-spinner")).to_have_count(0)


def expect_playback(page, file: str, *, after: float = 0) -> float:
    page.wait_for_function("after => window.audio?.currentTime > after", arg=after, timeout=15000)
    expect(play_button(page)).to_have_attribute("aria-label", "Pause")
    expect(page.locator(".cv-player [role=alert]")).to_have_count(0)
    expect(page.locator(".cv-player .cv-spinner")).to_have_count(0)
    assert page.evaluate("audio.src").endswith(f"/{file}.mp3")
    return page.evaluate("audio.currentTime")


@pytest.mark.parametrize("names", [["missing"], ["damaged"], ["damaged", "interrupted", "missing"]])
def test_the_player_says_that_no_file_plays_and_tries_again(page, open_player, media_site, names):
    open_player(page, *names)
    page.get_by_role("button", name="Second part").click()
    expect_failure(page)
    play_button(page).click()
    expect_failure(page)

    media_site.files[f"/{names[-1]}.mp3"] = media_site.good  # the file is back
    play_button(page).click()
    assert expect_playback(page, names[-1], after=7) < 12


@pytest.mark.parametrize("broken", ["missing", "damaged", "interrupted"])
def test_the_player_goes_on_with_the_second_file(page, open_player, broken):
    open_player(page, broken, "good")
    page.get_by_role("button", name="Second part").click()
    assert expect_playback(page, "good", after=7) < 12

    play_button(page).click()
    expect(play_button(page)).to_have_attribute("aria-label", "Play")
    assert page.evaluate("audio.paused")


@pytest.mark.parametrize("skip", [0, 30])
def test_the_player_goes_on_where_a_file_broke_off(page, open_player, media_site, skip):
    open_player(page, "breaking", "good")
    page.get_by_role("button", name="Third part").click()
    expect_playback(page, "breaking", after=190)
    media_site.broken_off.set()
    expect_failure(page)
    assert page.evaluate("audio.src").endswith("/breaking.mp3")
    position = page.evaluate("audio.currentTime")
    assert 190 < position <= BREAK

    media_site.files["/breaking.mp3"] = media_site.good
    if skip:
        # Further than the browser can go with the part that it has.
        page.locator(".cv-player__controls").get_by_role("button", name="Forward 30 seconds").click()
        position += skip
    play_button(page).click()
    page.wait_for_function("audio.error === null && !audio.paused")
    assert expect_playback(page, "breaking", after=position) < position + 5
