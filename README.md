# Paket-Chaos

3D-Lieferspiel im Comic-Stil. Three.js, Rapier, TypeScript, Vite. Kein Server, kein Konto.

    npm install
    npm run dev       # lokal, auch im WLAN erreichbar (iPad)
    npm test          # Physik-Tests ohne Browser
    npm run build     # erzeugt dist/
    npm run deploy    # Cloudflare (einmalig vorher: npx wrangler login)

- `src/sim`: komplette Spielphysik ohne Grafik, läuft auch in Node
- `src/sim/tuning.ts`: alle Stellschrauben für Fahrgefühl und Pakete
- `src/render`, `src/ui`: Cel-Shading, Modelle, Kamera, Anzeige, Eingabe
- `tests/probe.sh`: Testfahrer verschiedener Temperamente, gibt Messwerte aus

Stand: Schritt 1 von 3 (Fahrgefühl und Paketphysik auf der Teststrecke).
