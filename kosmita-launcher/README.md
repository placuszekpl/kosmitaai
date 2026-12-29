# Kosmita Launcher

Windows desktop companion for SKlauncher. It does not replace SKlauncher account handling or game authentication.

## Features
- Select the SKlauncher.exe executable.
- Select and remember the SKlauncher data directory (\`--workDir\`).
- Open SKlauncher using the selected data directory.
- Inspect versions, mods and worlds in that directory.
- Search Modrinth for mods compatible with a chosen Minecraft version and loader.
- Download mod JARs into the selected directory's \`mods\` folder, verifying SHA-512 when provided.

## Important
- SKlauncher remains responsible for accounts, sign-in, installation profiles, Minecraft versions and starting the game.
- The selected \`--workDir\` is SKlauncher's Minecraft data root, not necessarily a per-installation Game Directory. If you use a custom Game Directory inside SKlauncher, make sure you install mods into that installation's actual mods folder.
- CurseForge browsing/installation is handled by SKlauncher 4.0 where supported; this companion currently integrates Modrinth only.
- No existing worlds or mods are moved or deleted by this app.
- This project does not bypass authentication or license checks.

## Development
- Node.js 22+
- \`npm install\`
- \`npm start\`

## Build
- \`npm run dist\`
- Output: \`dist/\`
