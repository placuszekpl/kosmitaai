# Kosmita Launcher (alpha)

Pierwszy etap: desktopowy interfejs Electron dla Windows, wykrywanie folderu gry i odczyt listy wersji, modów oraz światów. Launcher nie modyfikuje istniejącej instalacji.

## Uruchomienie developerskie
- Node.js 22+
- `npm install`
- `npm start`

## Budowanie instalatora Windows
- `npm run dist`
- Plik instalatora pojawi się w `dist/`.

## Bezpieczeństwo i zakres
Uruchamianie Minecraft Java wymaga oficjalnego uwierzytelnienia Microsoft dla kont posiadających grę. Ten projekt nie obchodzi licencji ani logowania. Kolejne etapy: oficjalne logowanie, izolowane profile, instalatory Fabric/Forge/NeoForge oraz integracje Modrinth/CurseForge i KosmitaAI.
