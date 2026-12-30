const $ = id => document.getElementById(id);
let currentWorkDir = "";
async function loadSkLauncher() {
  const detection = await window.kosmita.autoDetectGame();
  const info = await window.kosmita.getSkLauncher();
  $("skLauncherPath").textContent = info?.exePath || "Nie wybrano SKLaunchera — wskaż plik EXE";
  $("workDirPath").textContent = info?.workDir || "Nie wybrano folderu danych";
  currentWorkDir = detection?.gameDir || info?.gameDir || info?.workDir || "";
  $("gamePath").textContent = currentWorkDir || "Nie wybrano folderu instalacji";
  await scan(currentWorkDir);
}
async function chooseLauncher() {
  try { const info = await window.kosmita.chooseSkLauncher(); if (info) { $("skLauncherPath").textContent = info.exePath; $("workDirPath").textContent = info.workDir; currentWorkDir = info.gameDir || info.workDir; $("gamePath").textContent = currentWorkDir; await scan(currentWorkDir); } }
  catch (e) { alert(e.message || "Nie udało się wybrać SKLaunchera."); }
}
async function openLauncher() {
  try {
    const result = await window.kosmita.openSkLauncher();
    alert("SKLauncher został uruchomiony. Wybierz w nim instalację i naciśnij Graj.\nFolder danych: " + result.workDir);
  } catch (e) { alert(e.message || "Nie udało się uruchomić SKLaunchera."); }
}
async function scan(dir) {
  const result = await window.kosmita.inspectGame(dir);
  currentWorkDir = result.path;
  $("gamePath").textContent = result.path;
  $("gameStatus").textContent = result.exists ? "WYKRYTO" : "FOLDER NIE ISTNIEJE";
  $("gameStatus").style.color = result.exists ? "#a8e6bf" : "#ffb0b0";
  $("versionCount").textContent = result.exists ? result.versions.length : "—";
  $("modCount").textContent = result.exists ? result.mods.length : "—";
  $("worldCount").textContent = result.exists ? result.worlds.length : "—";
}
$("chooseSkLauncher").addEventListener("click", chooseLauncher);
$("openSkLauncher").addEventListener("click", openLauncher);
$("openSkLauncher2").addEventListener("click", openLauncher);
$("choose").addEventListener("click", async () => {
  try { const result = await window.kosmita.chooseFolder(); if (result) { currentWorkDir = result.gameDir || result.workDir; $("gamePath").textContent = currentWorkDir; await scan(currentWorkDir); } }
  catch (e) { alert(e.message || "Nie udało się wybrać folderu."); }
});
$("scan").addEventListener("click", () => scan(currentWorkDir || undefined));
$("modSearchForm").addEventListener("submit", async event => {
  event.preventDefault();
  const button = $("modSearchForm").querySelector("button"); button.disabled = true;
  const host = $("modResults"); host.textContent = "Szukam zgodnych modów…";
  const request = { query: $("modQuery").value, version: $("modVersion").value, loader: $("modLoader").value };
  try {
    const mods = await window.kosmita.searchMods(request);
    host.replaceChildren();
    if (!mods.length) { host.textContent = "Nie znaleziono modów dla tej wersji i loadera."; return; }
    for (const mod of mods) {
      const row = document.createElement("div"); row.className = "profileCard";
      const info = document.createElement("div");
      const title = document.createElement("strong"); title.textContent = mod.title;
      const desc = document.createElement("small"); desc.textContent = mod.description || "";
      const downloads = document.createElement("small"); downloads.textContent = Number(mod.downloads || 0).toLocaleString("pl-PL") + " pobrań";
      info.append(title, desc, downloads); row.append(info);
      const actions = document.createElement("div"); actions.className = "profileActions";
      const link = document.createElement("button"); link.className = "secondary"; link.textContent = "Strona moda"; link.addEventListener("click", () => window.kosmita.openExternal(mod.url));
      const add = document.createElement("button"); add.className = "primary"; add.textContent = "Dodaj do gry"; add.addEventListener("click", async () => {
        add.disabled = true; add.textContent = "Pobieranie…";
        try {
          const result = await window.kosmita.installMod({ projectId: mod.id, version: request.version, loader: request.loader });
          add.textContent = "Dodano ✓"; alert("Dodano " + result.filename + " do " + result.workDir + "\\mods");
          await scan(currentWorkDir);
        } catch (e) { add.disabled = false; add.textContent = "Dodaj do gry"; alert(e.message || "Nie udało się pobrać moda."); }
      });
      actions.append(link, add); row.append(actions); host.append(row);
    }
  } catch (e) { host.textContent = e.message || "Błąd wyszukiwania."; }
  finally { button.disabled = false; }
});
$("chooseWorkDir").addEventListener("click", async () => {
  try {
    const info = await window.kosmita.chooseWorkDir();
    if (info) {
      $("workDirPath").textContent = info.workDir;
      currentWorkDir = info.gameDir || info.workDir;
      $("gamePath").textContent = currentWorkDir;
      await scan(currentWorkDir);
    }
  } catch (e) { alert(e.message || "Nie udało się wybrać folderu danych."); }
});
$("curseForgeSearch").addEventListener("click", async () => {
  const query = $("curseForgeQuery").value.trim();
  try {
    if (!query) { $("curseForgeStatus").textContent = "Wpisz nazwę moda."; return; }
    await window.kosmita.searchCurseForge(query);
    $("curseForgeStatus").textContent = "Otworzyłem wyniki CurseForge. Pobierz zgodny plik .jar, a potem zaimportuj go tutaj.";
  } catch (e) { $("curseForgeStatus").textContent = e.message || "Nie udało się otworzyć CurseForge."; }
});
$("curseForgeImport").addEventListener("click", async () => {
  try {
    const result = await window.kosmita.importCurseForgeJar();
    if (result) {
      $("curseForgeStatus").textContent = "Dodano " + result.filename + " do " + result.gameDir + "\\mods";
      await scan(currentWorkDir);
    }
  } catch (e) { $("curseForgeStatus").textContent = e.message || "Nie udało się zaimportować moda."; }
});
$("modsTab").addEventListener("click", () => $("modsPanel").scrollIntoView({ behavior: "smooth" }));
$("settingsTab").addEventListener("click", () => $("launcherPanel").scrollIntoView({ behavior: "smooth" }));
$("homeTab").addEventListener("click", () => window.scrollTo({ top: 0, behavior: "smooth" }));
loadSkLauncher().catch(e => alert(e.message || "Nie udało się wczytać ustawień SKLaunchera."));

async function loadStandaloneVersions() {
  const select = $("standaloneVersion");
  const status = $("standaloneStatus");
  try {
    status.textContent = "Pobieram oficjalny katalog wersji Mojang…";
    const manifest = await window.kosmita.getMinecraftVersions();
    select.replaceChildren();
    const groups = [
      ["release", "Wydania stabilne"],
      ["snapshot", "Snapshoty"],
      ["old_beta", "Stare beta"],
      ["old_alpha", "Stare alpha"]
    ];
    for (const [type, label] of groups) {
      const entries = manifest.versions.filter(v => v.type === type);
      if (!entries.length) continue;
      const group = document.createElement("optgroup"); group.label = label;
      for (const entry of entries) {
        const option = document.createElement("option"); option.value = entry.id; option.textContent = entry.id;
        group.append(option);
      }
      select.append(group);
    }
    const latest = manifest.latest?.release;
    if (latest) select.value = latest;
    status.textContent = "Załadowano " + manifest.versions.length + " oficjalnych wersji. Najnowsze wydanie: " + (latest || "brak danych") + ".";
  } catch (error) {
    status.textContent = error.message || "Nie udało się pobrać katalogu wersji.";
    select.replaceChildren(new Option("Błąd pobierania wersji", ""));
  }
}
$("refreshVersions").addEventListener("click", loadStandaloneVersions);
$("prepareInstance").addEventListener("click", async () => {
  const version = $("standaloneVersion").value;
  const name = $("instanceName").value.trim();
  if (!version || !name) { $("standaloneStatus").textContent = "Wybierz wersję i wpisz nazwę instalacji."; return; }
  try {
    const button = $("prepareInstance"); button.disabled = true; button.textContent = "Pobieranie plików…";
    const instance = await window.kosmita.installVanillaVersion({ version, name });
    $("standaloneStatus").textContent = "Zainstalowano Minecraft " + instance.version + ". Pobrano " + instance.downloadedLibraries + " bibliotek i " + instance.downloadedAssets + " zasobów. Folder: " + instance.gameDir + ". Do uruchomienia potrzebne jest jeszcze logowanie Microsoft.";
    button.textContent = "Zainstalowano ✓";
  } catch (error) { $("standaloneStatus").textContent = error.message || "Nie udało się zainstalować Minecrafta."; const button = $("prepareInstance"); button.disabled = false; button.textContent = "Pobierz i zainstaluj Minecraft"; }
});
$("checkJava").addEventListener("click", async () => {
  const result = await window.kosmita.detectJava();
  $("standaloneStatus").textContent = result.available ? "Wykryto Javę " + (result.version || "") + " (" + result.executable + ")." : "Nie wykryto Javy. " + (result.error || "Może być potrzebna osobna instalacja Java Runtime.");
});
loadStandaloneVersions();


async function loadLauncherProfile() {
  try {
    const profile = await window.kosmita.getLauncherProfile();
    if (profile?.mode === "offline" && profile.username) {
      $("offlineUsername").value = profile.username;
      $("offlineProfileStatus").textContent = "Zapisany profil lokalny: " + profile.username + ".";
    }
  } catch (error) { $("offlineProfileStatus").textContent = error.message || "Nie udało się odczytać profilu."; }
}
$("saveOfflineProfile").addEventListener("click", async () => {
  const username = $("offlineUsername").value.trim();
  const status = $("offlineProfileStatus");
  try {
    const profile = await window.kosmita.saveOfflineProfile(username);
    status.textContent = "Zapisano lokalny profil: " + profile.username + ". Pamiętaj: to nie jest logowanie Microsoft i nie daje dostępu do serwerów wymagających autoryzacji.";
  } catch (error) { status.textContent = error.message || "Nie udało się zapisać profilu."; }
});
loadLauncherProfile();
