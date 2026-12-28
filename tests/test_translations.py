"""The theme's German catalog: complete, compiled, and used by the templates and the app."""

import gettext
import json
import re
from pathlib import Path

import pytest
from cast.models import Podcast
from django.template import Context, Template
from django.template.loader import render_to_string
from django.urls import reverse
from django.utils import translation
from wagtail.models import Page, Site

from cast_vue.texts import CONTEXT, TEXTS

PACKAGE = Path(__file__).parents[1] / "cast_vue"
CATALOG = PACKAGE / "locale" / "de" / "LC_MESSAGES" / "django.mo"
APP = PACKAGE / "static" / "src" / "js" / "cast_vue"
# t('…') and t("…"); a text that is no literal could not be translated.
TEXT_CALL = re.compile(r"""(?<![\w.$])t\(\s*(?:'([^'\n]*)'|"([^"\n]*)"|(?!english))""")
PLACEHOLDER = re.compile(r"%\(\w+\)s")


def app_texts() -> set[str]:
    sources = [path for path in APP.rglob("*") if path.suffix in {".vue", ".ts"}]
    return {match[1] or match[2] for path in sources for match in TEXT_CALL.finditer(path.read_text("utf-8"))}


def test_every_text_of_the_app_is_listed_for_translation():
    assert app_texts() == set(TEXTS)


def test_every_text_of_the_app_has_a_german_translation_with_the_same_placeholders():
    with CATALOG.open("rb") as handle:
        messages = gettext.GNUTranslations(handle)._catalog
    for text in TEXTS:
        german = messages.get(f"{CONTEXT}\x04{text}")
        assert german, f"no translation: {text}"
        assert sorted(PLACEHOLDER.findall(german)) == sorted(PLACEHOLDER.findall(text))


def test_no_message_of_the_theme_is_left_untranslated():
    assert 'msgstr ""\n\n' not in CATALOG.with_suffix(".po").read_text("utf-8").split("\n\n", 1)[1] + "\n"


def render_texts() -> str:
    return Template("{% load cast_vue_filters %}{% cast_vue_texts %}").render(Context())


@pytest.mark.parametrize("language", ["en", "en-gb"])
def test_an_english_page_hands_over_no_texts(language, settings):
    settings.LANGUAGE_CODE = "de"
    with translation.override(language):
        assert render_texts() == ""


def test_a_german_page_hands_its_texts_to_the_app():
    with translation.override("de"):
        html = render_texts()
    texts = json.loads(re.fullmatch(r'<script id="cast-vue-texts" type="application/json">(.*)</script>', html)[1])
    assert texts["Reply"] == "Antworten"
    assert "System" not in texts  # the same in both languages


@pytest.mark.django_db
@pytest.mark.parametrize(
    ("language", "expected", "absent"),
    [
        ("de", ["Abonnieren", "Zum Inhalt springen", "Blog-Feeds"], ["Subscribe", "Skip to content"]),
        ("en", ["Subscribe", "Skip to content", "Blog feeds"], ["Abonnieren", "cast-vue-texts"]),
    ],
)
def test_feed_page_in_the_language_of_the_site(client, settings, language, expected, absent):
    settings.LANGUAGE_CODE = language
    root = Page.get_first_root_node()
    Site.objects.filter(is_default_site=True).update(hostname="testserver", root_page=root)
    root.add_child(instance=Podcast(title="Synthetic show", slug="show", template_base_dir="vue"))
    with translation.override(language):
        html = client.get(reverse("cast:feed_detail", kwargs={"slug": "show"})).content.decode()
    assert f'<html lang="{language}">' in html
    for text in expected:
        assert text in html
    for text in absent:
        assert text not in re.sub(r'<script id="cast-vue-texts".*?</script>', "", html)


@pytest.mark.django_db
@pytest.mark.parametrize(
    ("template", "german", "english"),
    [
        ("400.html", "Ungültige Anfrage", "Bad request"),
        ("403.html", "Zugriff verweigert", "Permission denied"),
        ("403_csrf.html", "Verboten (403)", "Forbidden (403)"),
        ("404.html", "Seite nicht gefunden", "Page not found"),
        ("500.html", "Serverfehler", "Server error"),
    ],
)
def test_error_pages_are_translated(template, german, english):
    with translation.override("de"):
        assert f">{german}</h1>" in render_to_string(f"cast/vue/{template}")
    with translation.override("en"):
        assert f">{english}</h1>" in render_to_string(f"cast/vue/{template}")
