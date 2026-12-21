# mafezzoli.ch

Statische Seite, ohne Build-Schritt. Wird über Cloudflare (wrangler.jsonc) ausgeliefert.

- `index.html` – Startseite (Arbeiten, Über mich, Kontakt)
- `projekte/vorlage.html` – Vorlage für eine Projektseite
- `assets/style.css` – alle Styles
- `assets/img/` – Bilder
- `3d/` – interaktive 3D-Szene „Wellenfeld“ (three.js, lokal in `assets/vendor/three/`, MIT-Lizenz)

## Neues Projekt

1. `projekte/vorlage.html` kopieren, z. B. nach `projekte/mein-projekt.html`, Texte ersetzen und die Zeile `<meta name="robots" content="noindex">` entfernen.
2. Bilder nach `assets/img/` legen und in den `<div class="tile-media">` als `<img>` einsetzen.
3. In `index.html` eine Kachel im Bereich „Arbeiten“ kopieren und auf die neue Seite verlinken.
4. Die neue Seite in `sitemap.xml` eintragen.

Lokal ansehen: `python3 -m http.server` im Ordner starten und http://localhost:8000 öffnen.
