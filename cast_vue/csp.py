"""Content-Security-Policy source for the theme's only inline script.

``base.html`` includes ``_color_scheme.js`` verbatim, so the hash of that file
is the hash browsers compute. Add it to ``script-src``; no nonce is needed,
which keeps cached pages working.
"""

from base64 import b64encode
from hashlib import sha256
from pathlib import Path

_COLOR_SCHEME_SCRIPT = Path(__file__).parent / "templates" / "cast" / "vue" / "_color_scheme.js"

COLOR_SCHEME_SCRIPT_HASH = f"'sha256-{b64encode(sha256(_COLOR_SCHEME_SCRIPT.read_bytes()).digest()).decode()}'"
