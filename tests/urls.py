from importlib.util import find_spec

from django.urls import include, path
from wagtail import urls as wagtail_urls

urlpatterns = [
    path("cast/", include("cast.urls", namespace="cast")),
    path("comments/", include("cast.comments.urls")),
    path("", include(wagtail_urls)),
]
if find_spec("cast.picture_urls"):  # django-cast 0.2.71
    urlpatterns.insert(0, path("page-pictures/", include("cast.picture_urls")))
