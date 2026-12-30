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

Stand: Schritt 2 von 3 (Stadt mit 5 Kunden, 10 Aufträge, Sterne, Geld, Spielstand).
Es folgen Upgrades, Sounds, Menüs und Feinschliff.
