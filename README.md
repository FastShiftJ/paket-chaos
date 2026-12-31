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
- `src/sim/jobs.ts`: alle Aufträge, Zeiten, Löhne und die Sterne-Wertung
- `src/render`, `src/ui`: Cel-Shading, Modelle, Kamera, Anzeige, Eingabe
- `tests/probe.sh`, `tests/townProbe.ts`: Testfahrer verschiedener Temperamente, geben Messwerte aus

- `src/sim/upgrades.ts`: Upgrades, Preise, Lackierungen und ihre Wirkung
- `src/audio`: Motor, Geräusche und Musik, alles im Code erzeugt
- `src/save.ts`: Spielstand in localStorage

Stand: alle drei Schritte umgesetzt (Teststrecke, Stadt mit Aufträgen, Upgrades, Ton und Menüs).
