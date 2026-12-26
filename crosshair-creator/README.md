# Crosshair Creator

Client-side Fabric mod for Minecraft Java 26.2.

## Features
- Press **C** to open the crosshair menu.
- Import a custom PNG crosshair.
- Draw your own crosshair in the built-in 15×15 pixel editor.
- Choose simple presets, change scale, enable/disable, and reset.
- Your crosshair is saved locally in `config/crosshaircreator/crosshair.png`.

The mod replaces only the vanilla crosshair HUD layer. It does not send anything to a server and does not require server-side installation.

## Build
Requires JDK 25 and Gradle 9.7.1:
```sh
gradle build
```
The JAR is created in `build/libs/`.

## Install
Put `crosshair-creator-1.0.0.jar` into your Minecraft instance's `mods` folder. Use Fabric Loader and Fabric API for Minecraft 26.2.
