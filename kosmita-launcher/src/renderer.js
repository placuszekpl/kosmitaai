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
function renderProfiles(items) {
  $("profileCount").textContent = items.length + (items.length === 1 ? " PROFIL" : " PROFILI");
  const host = $("profilesList");
  host.replaceChildren();
  if (!items.length) { host.textContent = "Nie masz jeszcze profili. Utwórz pierwszy powyżej."; host.className = "profilesEmpty"; return; }
  host.className = "profileList";
  for (const p of items) {
    const card = document.createElement("div"); card.className = "profileCard";
    const info = document.createElement("div");
    const title = document.createElement("strong"); title.textContent = p.name || p.id;
    const sub = document.createElement("small"); sub.textContent = (p.loader || "Vanilla") + " · Minecraft " + (p.version || "—");
    const path = document.createElement("small"); path.textContent = p.gameDir || "Nieprawidłowy profil"; path.className = "profilePath";
    info.append(title, sub, path); card.append(info);
    const tag = document.createElement("span"); tag.className = "pill purple"; tag.textContent = "UTWORZONY"; card.append(tag);
    host.append(card);
  }
}
$("scan").addEventListener("click", () => scan());
$("choose").addEventListener("click", async () => { const dir = await window.kosmita.chooseFolder(); if (dir) scan(dir); });
$("profileForm").addEventListener("submit", async (event) => {
  event.preventDefault();
  const button = $("profileForm").querySelector("button");
  button.disabled = true;
  try {
    await window.kosmita.createProfile({name:$("profileName").value,version:$("profileVersion").value,loader:$("profileLoader").value});
    $("profileName").value = "";
    renderProfiles(await window.kosmita.listProfiles());
  } catch (e) { alert(e.message || "Nie udało się utworzyć profilu."); }
  finally { button.disabled = false; }
});
$("modsTab").addEventListener("click", () => alert("Przeglądarka Modrinth i CurseForge pojawi się w kolejnym etapie."));
$("settingsTab").addEventListener("click", () => alert("Ustawienia konta i launchera pojawią się w kolejnym etapie."));
scan();
window.kosmita.listProfiles().then(renderProfiles).catch(() => {});
