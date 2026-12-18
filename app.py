"""فدوكاتيي ♡ — a little universe made for Fadak.

Run locally:   python app.py            -> http://localhost:5000
Production:    gunicorn app:app         (Render / any Python host)
"""
import mimetypes
import os

from flask import Flask, render_template

# The song is AAC in an .m4a container; make sure every host serves the right type.
mimetypes.add_type("audio/mp4", ".m4a")

# ---- Edit the words here --------------------------------------------------
SITE_TITLE = "فدوكاتيي ♡"
SUBTITLE = "A little universe made for you."
LETTER_GREETING = "إلى فدك ♡"
MESSAGE = (
    "مثل هذه الزهور، أتمنى أن تبقى أيامچ مزهرة، وقلبچ مرتاح، "
    "وابتسامتچ ما تفارق وجهچ. مهما مرّت الأيام، تبقين أجمل تفاصيلها بالنسبة إليّ. "
    "أحبچ، أكثر مما توصفه الكلمات."
)
LETTER_SIGNATURE = "— لكِ وحدكِ"
SONG_TITLE = "Floating in Reverie"
SONG_ARTIST = "Moayad Aljabal"
FOOTER = "Made with love, just for Fadak ♡"
# ---------------------------------------------------------------------------

app = Flask(__name__)
app.config["SEND_FILE_MAX_AGE_DEFAULT"] = 60 * 60 * 24 * 7  # a week; assets are versioned below


@app.route("/")
def index():
    return render_template(
        "index.html",
        title=SITE_TITLE,
        subtitle=SUBTITLE,
        greeting=LETTER_GREETING,
        message=MESSAGE,
        signature=LETTER_SIGNATURE,
        song_title=SONG_TITLE,
        song_artist=SONG_ARTIST,
        footer=FOOTER,
        v=ASSET_VERSION,
    )


@app.route("/healthz")
def healthz():
    return "ok"


def _asset_version() -> str:
    """Newest mtime of the static files, so browsers refetch after an edit."""
    root = os.path.join(app.root_path, "static")
    newest = max(os.path.getmtime(os.path.join(d, f)) for d, _, files in os.walk(root) for f in files)
    return str(int(newest))


ASSET_VERSION = _asset_version()

if __name__ == "__main__":
    port = int(os.environ.get("PORT", 5000))
    app.run(host="0.0.0.0", port=port, debug=os.environ.get("FLASK_DEBUG") == "1")
