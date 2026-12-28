"""Texts that the Vue components show, translated by the theme's catalog.

The JavaScript carries the English texts itself (`t("…")` in `helpers/texts.ts`)
and uses them as keys. A page in another language hands its translations over
as JSON; an English page has none. This is the way of django-cast's own audio
player (`cast.player_texts`).

All messages have the context "cast-vue": the catalogs of all apps are merged,
and a plain "Reply" or "Title" would also replace the texts of Wagtail.
"""

from django.utils import translation

CONTEXT = "cast-vue"


def pgettext(context: str, message: str) -> str:
    """Mark a message for the catalog and return the English text unchanged."""
    return message


TEXTS = (
    pgettext("cast-vue", "Appearance"),
    pgettext("cast-vue", "Light"),
    pgettext("cast-vue", "Dark"),
    pgettext("cast-vue", "System"),
    pgettext("cast-vue", "Appearance: %(scheme)s"),
    pgettext("cast-vue", "Audio player: %(title)s"),
    pgettext("cast-vue", "Audio player"),
    pgettext("cast-vue", "Pause"),
    pgettext("cast-vue", "Play"),
    pgettext("cast-vue", "Back 15 seconds"),
    pgettext("cast-vue", "Forward 30 seconds"),
    pgettext("cast-vue", "Seek"),
    pgettext("cast-vue", "%(time)s of %(duration)s"),
    pgettext("cast-vue", "Playback speed"),
    pgettext("cast-vue", "Unmute"),
    pgettext("cast-vue", "Mute"),
    pgettext("cast-vue", "Chapter %(number)s/%(total)s"),
    pgettext("cast-vue", "Loading player..."),
    pgettext("cast-vue", "Retry"),
    pgettext("cast-vue", "Chapters"),
    pgettext("cast-vue", "Transcript"),
    pgettext("cast-vue", "Download"),
    pgettext("cast-vue", "Keyboard shortcuts"),
    pgettext("cast-vue", "Play or pause"),
    pgettext("cast-vue", "Back 15 s, forward 30 s"),
    pgettext("cast-vue", "Back or forward 5 s"),
    pgettext("cast-vue", "Shortcuts work while the focus is inside the player."),
    pgettext("cast-vue", "Could not load the player. Please retry."),
    pgettext("cast-vue", "Pause %(title)s"),
    pgettext("cast-vue", "Pause episode"),
    pgettext("cast-vue", "Play %(title)s"),
    pgettext("cast-vue", "Play episode"),
    pgettext("cast-vue", "Loading…"),
    pgettext("cast-vue", "Resume at %(time)s"),
    pgettext("cast-vue", "Reply"),
    pgettext("cast-vue", "Leave a comment"),
    pgettext("cast-vue", "Name"),
    pgettext("cast-vue", "Email"),
    pgettext("cast-vue", "(not published)"),
    pgettext("cast-vue", "Title"),
    pgettext("cast-vue", "(optional)"),
    pgettext("cast-vue", "Comment"),
    pgettext("cast-vue", "Sending…"),
    pgettext("cast-vue", "Send reply"),
    pgettext("cast-vue", "Send comment"),
    pgettext("cast-vue", "Comments could not be displayed."),
    pgettext("cast-vue", "No comments yet. Start the conversation."),
    pgettext("cast-vue", "No comments."),
    pgettext("cast-vue", "Could not save your comment. Please retry."),
    pgettext("cast-vue", "Thank you. Your comment appears once it has been approved."),
    pgettext("cast-vue", "Your comment was saved but is not public."),
    pgettext("cast-vue", "Your comment was moderated: %(errors)s"),
    pgettext("cast-vue", "Some other error occurred saving comment: %(errors)s"),
    pgettext("cast-vue", "Now playing"),
    pgettext("cast-vue", "Close player"),
    pgettext("cast-vue", "Episode"),
    pgettext("cast-vue", "Image viewer"),
    pgettext("cast-vue", "Close image viewer"),
    pgettext("cast-vue", "Previous image"),
    pgettext("cast-vue", "Next image"),
    pgettext("cast-vue", "Full-sized image"),
    pgettext("cast-vue", "Search the transcript"),
    pgettext("cast-vue", "1 match"),
    pgettext("cast-vue", "%(count)s matches"),
    pgettext("cast-vue", "Nothing in the transcript matches “%(query)s”."),
    pgettext("cast-vue", "Play from %(time)s"),
    pgettext("cast-vue", "1 hour"),
    pgettext("cast-vue", "%(count)s hours"),
    pgettext("cast-vue", "1 minute"),
    pgettext("cast-vue", "%(count)s minutes"),
    pgettext("cast-vue", "1 second"),
    pgettext("cast-vue", "%(count)s seconds"),
    pgettext("cast-vue", "The audio could not be played."),
    pgettext("cast-vue", "Could not load the episode. Please retry."),
    pgettext("cast-vue", "Could not load the transcript. Please retry."),
)


def translated_texts() -> dict[str, str]:
    """The texts that differ from English in the active language."""
    translations = {english: translation.pgettext(CONTEXT, english) for english in TEXTS}
    return {english: text for english, text in translations.items() if text != english}
