# Kosmita Launcher — standalone engine work

This branch starts the migration from a SKLauncher companion to an independent Minecraft Java launcher. The existing companion branch is preserved unchanged.

## Current milestone: foundation only
- Reads Mojang's official version manifest and resolves official version metadata.
- Creates isolated per-instance folders under the launcher's own user-data directory.
- Detects a Java executable and reports its version.
- Includes Node.js tests for path validation and instance layout.

## Not implemented yet
This milestone does **not** install or launch Minecraft. A complete launcher still needs verified downloads for client JARs, libraries, natives and assets; Java runtime selection; Fabric/Forge/NeoForge installation; Microsoft/Xbox/Minecraft account authentication; and the final JVM/game argument builder. The game must use legitimate account authentication and cannot bypass entitlement checks.

## Data safety
Existing SKLauncher/Minecraft folders are not moved, deleted, or modified by this foundation. New standalone instances are created in Kosmita Launcher's own user-data folder.

## Development
- Node.js 22+
- `npm install`
- `npm test`
- `npm start`
