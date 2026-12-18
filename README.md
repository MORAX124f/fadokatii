# فدوكاتيي ♡ — *A little universe made for you.*

A small romantic website for Fadak: an animated bouquet of pink & white lilies with a blue
butterfly, a floating vinyl player playing **Floating in Reverie**, and a letter that opens
from an envelope.

It is a real Flask app: Python serves the page, the words (from `app.py`), the fonts and the song.
Everything is local — no CDN, no external music, works offline once loaded.

## What's inside

```
fadokatii/
├── app.py               Flask app — edit the message and titles at the top
├── requirements.txt     Flask + gunicorn
├── Procfile             start command for Heroku-style hosts
├── templates/index.html
├── static/
│   ├── css/style.css    layout, vinyl, envelope, letter
│   ├── css/fonts.css    self-hosted Aref Ruqaa, Amiri, Cormorant Garamond (OFL)
│   ├── js/bouquet.js    browser port of lily_bouquet.py (the 3D point-cloud bouquet)
│   ├── js/main.js       opening, sky particles, music player, letter
│   ├── audio/music.m4a  the original song file, byte-for-byte
│   └── fonts/
└── assets/              untouched originals: lily_bouquet.py and the song
```

### About the bouquet
`static/js/bouquet.js` rebuilds the scene of `assets/lily_bouquet.py` in the browser with the
same geometry, colours and lights: 9 lilies (freckles, dew drops, stamens) in two rings, pink and
cream roses, a leafy dome, a two-layer pink paper cone, a ribbon with a bow, and a morpho
butterfly orbiting it. The intro is the original's too: glowing dust flies in along the
butterfly's spiral, the wrap forms from the bottom up and the lilies open from buds.
Instead of ASCII glyphs it is drawn as a soft, glowing point cloud. Drag it to turn it.

### About the song
The supplied file is AAC audio in an `.m4a` container (not MP3), so it is kept exactly as it
is — same bytes — as `static/audio/music.m4a` and served as `audio/mp4`, which plays in Chrome,
Android and iPhone Safari. The server supports range requests, which Safari needs for audio.

## Edit the words
Open `app.py` and change `MESSAGE` (and `LETTER_GREETING`, `LETTER_SIGNATURE`, `FOOTER` if you like).
Restart the server; that's it.

## Run it locally

```bash
python -m pip install -r requirements.txt
```

```bash
python app.py
```

Then open http://localhost:5000. To see it on your phone on the same Wi-Fi, open
`http://<your computer's IP>:5000`.

## Put it online (Render, free)

1. Put this `fadokatii` folder in a GitHub repository (it must be the repository root, or set
   *Root Directory* to `fadokatii` in Render).
2. Go to https://dashboard.render.com → **New** → **Web Service**, connect GitHub and pick the
   repository. Fill in:
   - **Runtime:** Python 3
   - **Build Command:** `pip install -r requirements.txt`
   - **Start Command:** `gunicorn app:app --bind 0.0.0.0:$PORT --workers 2 --threads 4 --timeout 60`
   - **Instance Type:** Free
   Then click **Create Web Service**.
3. Wait for the deploy to turn green. Your link is `https://fadokatii.onrender.com`
   (or similar, shown at the top of the service page). Send that link to Fadak ♡

Notes: on Render's free plan the site sleeps after ~15 minutes without visits, and the first
visit after that takes up to a minute to wake. Open the link yourself shortly before sending it,
or use a paid instance to keep it always on.

Other hosts work the same way: any Python host that runs `gunicorn app:app` and sets `$PORT`
(Railway, Fly.io, Heroku, PythonAnywhere with WSGI pointing at `app:app`).

## Music and autoplay
The page tries to start the music as soon as it opens. Most browsers block sound until the
visitor taps something, so the opening screen's button ("افتحي هديتچ ♡") also starts it.
If it is still blocked, the record pulses and says *tap the record to play*. Tap the record
any time to pause or play; it spins only while the music plays.
