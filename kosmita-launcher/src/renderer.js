const $ = (id) => document.getElementById(id);
async function scan(dir) {
  const result = await window.kosmita.inspectGame(dir);
  $("gamePath").textContent = result.path;
  $("gameStatus").textContent = result.exists ? "WYKRYTO" : "NIE ZNALEZIONO";
  $("gameStatus").style.color = result.exists ? "#a8e6bf" : "#ffb0b0";
  $("versionCount").textContent = result.exists ? result.versions.length : "—";
  $("modCount").textContent = result.exists ? result.mods.length : "—";
  $("worldCount").textContent = result.exists ? result.worlds.length : "—";
}
$("scan").addEventListener("click", () => scan());
$("choose").addEventListener("click", async () => { const dir = await window.kosmita.chooseFolder(); if (dir) scan(dir); });
$("modsTab").addEventListener("click", () => alert("Przeglądarka modów Modrinth i CurseForge pojawi się w kolejnym etapie."));
$("settingsTab").addEventListener("click", () => alert("Ustawienia profili i kont pojawią się w kolejnym etapie."));
scan();