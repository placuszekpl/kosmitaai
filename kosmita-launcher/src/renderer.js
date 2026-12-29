const $ = (id) => document.getElementById(id);
async function loadSkLauncher() {
  const info = await window.kosmita.getSkLauncher();
  $("skLauncherPath").textContent = info?.exePath || "Nie wybrano SKLaunchera";
}
$("chooseSkLauncher").addEventListener("click", async () => {
  try {
    const result = await window.kosmita.chooseSkLauncher();
    if (result) $("skLauncherPath").textContent = result.exePath;
  } catch (e) { alert(e.message || "Nie udało się zapisać SKLaunchera."); }
});
$("openSkLauncher").addEventListener("click", async () => {
  const button = $("openSkLauncher"); button.disabled = true;
  try {
    const result = await window.kosmita.openSkLauncher();
    alert("Otworzono SKLauncher. Wybierz tam swoją instalację i konto.");
  } catch (e) { alert(e.message || "Nie udało się otworzyć SKLaunchera."); }
  finally { button.disabled = false; }
});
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
    const actions = document.createElement("div"); actions.className = "profileActions";
    const tag = document.createElement("span"); tag.className = "pill purple"; tag.textContent = p.status === "installed" ? "ZAINSTALOWANY" : (p.status || "UTWORZONY").toUpperCase(); actions.append(tag);
    if (p.loader === "Fabric") { const install = document.createElement("button"); install.className = "secondary"; install.textContent = p.status === "installed" ? "Napraw / zainstaluj ponownie" : "Instaluj Fabric"; install.dataset.installId = p.id; actions.append(install); }
    card.append(actions);
    host.append(card);
  }
}
async function loadOfflineAccount() {
  const account = await window.kosmita.getOfflineAccount();
  if (account?.username) {
    $("offlineUsername").value = account.username;
    $("offlineAccountState").textContent = account.username;
  } else {
    $("offlineAccountState").textContent = "Nie ustawiono profilu";
  }
}
$("offlineAccountForm").addEventListener("submit", async (event) => {
  event.preventDefault();
  const button = $("offlineAccountForm").querySelector("button");
  button.disabled = true;
  try {
    const account = await window.kosmita.setOfflineAccount({username:$("offlineUsername").value});
    $("offlineUsername").value = account.username;
    $("offlineAccountState").textContent = account.username;
    alert("Zapisano lokalny profil offline: " + account.username);
  } catch (e) { alert(e.message || "Nie udało się zapisać profilu offline."); }
  finally { button.disabled = false; }
});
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
$("profilesList").addEventListener("click", async (event) => {
  const button = event.target.closest("[data-install-id]");
  if (!button) return;
  button.disabled = true; button.textContent = "Instalowanie…";
  try {
    await window.kosmita.installProfile(button.dataset.installId);
    renderProfiles(await window.kosmita.listProfiles());
    alert("Fabric i pliki Minecraft zostały zainstalowane w osobnym folderze profilu.");
  } catch (e) { alert(e.message || "Instalacja nie powiodła się."); }
  finally { button.disabled = false; }
});
$("modSearchForm").addEventListener("submit", async (event) => {
  event.preventDefault();
  const profile = (await window.kosmita.listProfiles()).find(p => p.id === $("modProfile").value);
  if (!profile) { alert("Najpierw utwórz profil Fabric."); return; }
  const button = $("modSearchForm").querySelector("button"); button.disabled = true;
  $("modResults").textContent = "Szukam modów na Modrinth…";
  try {
    const mods = await window.kosmita.searchMods({query:$("modQuery").value,version:profile.version,loader:profile.loader});
    const host = $("modResults"); host.replaceChildren();
    if (!mods.length) { host.textContent = "Nie znaleziono modów zgodnych z tą wersją i loaderem."; return; }
    for (const mod of mods) {
      const row = document.createElement("div"); row.className = "profileCard";
      const info = document.createElement("div"); const title = document.createElement("strong"); title.textContent = mod.title;
      const desc = document.createElement("small"); desc.textContent = mod.description || "";
      info.append(title,desc); row.append(info);
      const add = document.createElement("button"); add.className = "secondary"; add.textContent = "Dodaj"; add.addEventListener("click", async () => {
        add.disabled = true; add.textContent = "Pobieranie…";
        try { const result = await window.kosmita.installMod({profileId:profile.id,projectId:mod.id}); add.textContent = "Dodano ✓"; alert("Pobrano " + result.filename); }
        catch(e) { add.disabled = false; add.textContent = "Dodaj"; alert(e.message || "Nie udało się pobrać moda."); }
      });
      row.append(add); host.append(row);
    }
  } catch(e) { $("modResults").textContent = e.message || "Błąd wyszukiwania."; }
  finally { button.disabled = false; }
});
$("modProfile").addEventListener("focus", async () => {
  const select = $("modProfile"); const selected = select.value;
  select.replaceChildren();
  for (const p of await window.kosmita.listProfiles()) { const option = document.createElement("option"); option.value=p.id; option.textContent=p.name+" · "+p.version+" ("+p.loader+")"; select.append(option); }
  if ([...select.options].some(o=>o.value===selected)) select.value=selected;
});
$("modsTab").addEventListener("click", () => $("modSearchForm").scrollIntoView({behavior:"smooth"}));
$("settingsTab").addEventListener("click", () => alert("Ustawienia konta i launchera pojawią się w kolejnym etapie."));
scan();
loadSkLauncher();
window.kosmita.listProfiles().then(items => { renderProfiles(items); const select = $("modProfile"); for (const p of items) { const option = document.createElement("option"); option.value=p.id; option.textContent=p.name+" · "+p.version+" ("+p.loader+")"; select.append(option); } }).catch(() => {});
