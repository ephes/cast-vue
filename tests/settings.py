from pathlib import Path

from cast import CAST_APPS, CAST_MIDDLEWARE

SECRET_KEY = "synthetic-tests"
ALLOWED_HOSTS = ["testserver"]
ROOT_URLCONF = "tests.urls"
SITE_ID = 1
USE_TZ = True
STATIC_URL = "/static/"
STATIC_ROOT = Path(__file__).parent / "static"
MEDIA_URL = "/media/"
DEFAULT_AUTO_FIELD = "django.db.models.BigAutoField"
DATABASES = {"default": {"ENGINE": "django.db.backends.sqlite3", "NAME": ":memory:"}}
INSTALLED_APPS = [
    "django.contrib.auth",
    "django.contrib.contenttypes",
    "django.contrib.sessions",
    "django.contrib.messages",
    "django.contrib.staticfiles",
    "django.contrib.sites",
    *CAST_APPS,
    "cast_vue",
]
MIDDLEWARE = [
    "django.contrib.sessions.middleware.SessionMiddleware",
    "django.contrib.auth.middleware.AuthenticationMiddleware",
    *CAST_MIDDLEWARE,
]
TEMPLATES = [
    {
        "BACKEND": "django.template.backends.django.DjangoTemplates",
        "APP_DIRS": True,
        "OPTIONS": {"context_processors": ["django.template.context_processors.request"]},
    },
]
DJANGO_VITE = {"cast_vue": {"dev_mode": True}, "cast": {"dev_mode": True}}
COMMENTS_APP = "cast.comments"
