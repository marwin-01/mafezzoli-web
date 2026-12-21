# mafezzoli.ch

Statische Seite, ohne Build-Schritt. Wird über Cloudflare (wrangler.jsonc) ausgeliefert.

- `index.html` – zurzeit die 3D-Szene „Wellenfeld“ (Script in `3d/scene.js`)
- `start.html` – Portfolio-Startseite (Arbeiten, Über mich, Kontakt), vorübergehend nicht verlinkt und auf noindex.
  Zurückwechseln: `start.html` wieder zu `index.html` machen, canonical statt noindex setzen.
- `projekte/vorlage.html` – Vorlage für eine Projektseite
- `assets/style.css` – alle Styles
- `assets/img/` – Bilder
- `bruno/` – „Bruno und der Hut“, gezeichnete Scroll-Geschichte (Canvas, Schrift Caveat unter OFL in `assets/fonts/caveat/`)
- `mz-1/` – Produktseite für den erfundenen Timer mz-1 (three.js, funktionierender Timer, Explosionszeichnung beim Scrollen)
- `mz-2/` – Entwurf für den Open-Source-Wecker mz-2 (three.js, minimalistisches 3D-Modell, noch nicht verlinkt)
- `3d/scene.js` – 3D-Szene (three.js, lokal in `assets/vendor/three/`, MIT-Lizenz)

## Neues Projekt

1. `projekte/vorlage.html` kopieren, z. B. nach `projekte/mein-projekt.html`, Texte ersetzen und die Zeile `<meta name="robots" content="noindex">` entfernen.
2. Bilder nach `assets/img/` legen und in den `<div class="tile-media">` als `<img>` einsetzen.
3. In der Portfolio-Startseite eine Kachel im Bereich „Arbeiten“ kopieren und auf die neue Seite verlinken.
4. Die neue Seite in `sitemap.xml` eintragen.

Lokal ansehen: `python3 -m http.server` im Ordner starten und http://localhost:8000 öffnen.
