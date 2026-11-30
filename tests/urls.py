from django.urls import include, path
from wagtail import urls as wagtail_urls

urlpatterns = [
    path("cast/", include("cast.urls", namespace="cast")),
    path("comments/", include("cast.comments.urls")),
    path("", include(wagtail_urls)),
]
