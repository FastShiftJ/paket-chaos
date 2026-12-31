# Paket-Chaos

3D-Lieferspiel im Comic-Stil. Three.js, Rapier, TypeScript, Vite. Kein Server, kein Konto.

    npm install
    npm run dev       # lokal, auch im WLAN erreichbar (iPad)
    npm test          # Physik-Tests ohne Browser
    npm run build     # erzeugt dist/
    npm run deploy    # Cloudflare (einmalig vorher: npx wrangler login)

- `src/sim`: komplette Spielphysik ohne Grafik, läuft auch in Node
- `src/sim/tuning.ts`: alle Stellschrauben für Fahrgefühl und Pakete
- `src/sim/town.ts`: Stadtplan, Kunden, Hindernisse, Navi
- `src/sim/jobs.ts`: alle 50 Level (5 Kapitel), Zeiten, Löhne und die Sterne-Wertung. Neue Level sind je eine Zeile:
  Startort, Kunden mit Paketen, Texte, Zeit, Lohn, nötige Sterne, Zünder, Wetter
- `src/render/weather.ts`: Regen, Sturm und Nacht
- `src/render`, `src/ui`: Cel-Shading, Modelle, Kamera, Anzeige, Eingabe
- `tests/probe.sh`, `tests/townProbe.ts`: Testfahrer verschiedener Temperamente, geben Messwerte aus

- `src/sim/upgrades.ts`: Upgrades, Preise, Lackierungen und ihre Wirkung
- `src/audio`: Motor, Geräusche und Musik, alles im Code erzeugt
- `src/save.ts`: Spielstand in localStorage

Zeiten neuer Level messen: `npx tsx tests/townProbe.ts sanft 0 all 10-20` (Fahrer, Ausbaustufe, Teile, Level von-bis).
