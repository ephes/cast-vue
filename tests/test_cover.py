from types import SimpleNamespace

import pytest
from django.template import Context, Template


@pytest.mark.parametrize(("first_block", "marked"), [("audio", True), ("paragraph", False)])
def test_cover_detection_matches_the_first_visible_body_block(first_block, marked):
    blocks = [
        SimpleNamespace(block_type=first_block, value=1),
        SimpleNamespace(block_type="image", value=7),
    ]
    page = SimpleNamespace(cover_image_id=7, body=[SimpleNamespace(block_type="overview", value=blocks)])
    template = Template("{% load cast_vue_filters %}{% cast_vue_leads_with_cover %}")
    assert template.render(Context({"page": page})) == str(marked)
