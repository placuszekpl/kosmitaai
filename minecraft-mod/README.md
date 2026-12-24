# KosmitaAI Minecraft Mod

Client-side Fabric mod for Minecraft Java 26.2.

## Features
- `/kosmita` opens the in-game chat screen.
- `/kosmita <message>` asks KosmitaAI directly and posts the answer in chat.
- Uses the existing KosmitaAI Cloudflare Worker endpoint: `https://kosmitaai.mazurkazimierz17.workers.dev/chat`.
- Conversation context is kept locally in memory for the current game session.

## Build
Requires JDK 25 and Gradle 9.7.1:
```sh
gradle build
```
The JAR is created in `build/libs/`.

## Install
Copy the built JAR into the Minecraft instance's `mods` folder. Install Fabric Loader 0.20.x and Fabric API 0.161.2+26.2.
