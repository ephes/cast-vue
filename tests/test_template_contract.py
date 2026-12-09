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
