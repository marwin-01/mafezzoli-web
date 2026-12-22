# mafezzoli.ch

Statische Seite, ohne Build-Schritt. Wird über Cloudflare (wrangler.jsonc) ausgeliefert.

- `index.html` – Startseite: 3D-Druck nach Mass (Leistungen, Arbeiten, Ablauf, Anfrage)
- `start.html` – frühere Portfolio-Startseite, nicht verlinkt und auf noindex
- `flyer/` – A4-Aushang mit acht Abreisszetteln: `aushang.pdf` zum Drucken, `aushang.html` zum Anpassen
- `projekte/vorlage.html` – Vorlage für eine Projektseite
- `assets/style.css` – alle Styles
- `assets/img/` – Bilder. Zahnrad, Halterung, Ersatzteil und Gehäuse sind gerenderte Beispielteile und können durch eigene Fotos mit gleichem Dateinamen ersetzt werden. Die Dateien mit `-dunkel` erscheinen im Dunkelmodus. Gibt es davon keine eigene Version, die `<source>`-Zeile mit `prefers-color-scheme: dark` in `index.html` löschen.
- `assets/fonts/hanken-grotesk/` – Schrift Hanken Grotesk (OFL)
- `bruno/` – „Bruno und der Hut“, gezeichnete Scroll-Geschichte (Canvas, Schrift Caveat unter OFL in `assets/fonts/caveat/`)
- `mz-1/` – Produktseite für den erfundenen Timer mz-1 (three.js, funktionierender Timer, Explosionszeichnung beim Scrollen)
- `3d/` – 3D-Szene „Wellenfeld“, frühere Startseite (three.js, lokal in `assets/vendor/three/`, MIT-Lizenz)

## Neues Projekt

1. Foto nach `assets/img/` legen.
2. In `index.html` im Bereich „Arbeiten“ das `<img>` in eine Kachel setzen und Titel und Text ersetzen. Die Anleitung steht dort als Kommentar.

Mit eigener Projektseite zusätzlich: `projekte/vorlage.html` kopieren, Texte ersetzen, die Zeile `<meta name="robots" content="noindex">` entfernen, die Kachel verlinken und die Seite in `sitemap.xml` eintragen.

## Kontakt

Zurzeit steht bewusst keine Mailadresse auf der Seite. Die fertige Variante mit Anfrage-Knopf, vorbereiteter Mail und „Adresse kopieren“ ist im Commit vor „Mailadresse vorerst entfernt“ und lässt sich mit `git revert` zurückholen.

## Aushang drucken

`flyer/aushang.pdf` auf A4 mit 100 % (tatsächliche Grösse) drucken und unten entlang der gestrichelten Linien bis zum Querstrich einschneiden.

Telefon oder Mail ergänzen: in `flyer/aushang.html` ganz unten bei `KONTAKT` eintragen, die Datei im Browser öffnen (über den lokalen Server, siehe unten) und als PDF speichern. Der Ordner `flyer/` wird nicht auf der Webseite veröffentlicht, ebenso wenig alles andere, was in `.assetsignore` steht.

Lokal ansehen: `python3 -m http.server` im Ordner starten und http://localhost:8000 öffnen.
