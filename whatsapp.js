(() => {
  "use strict";
  const API_URL = "https://kosmitaai.mazurkazimierz17.workers.dev";
  let adminToken = "";
  let enabled = false;

  const translations = {
    pl: { nav:"WhatsApp", title:"Integracja WhatsApp", info:"Połącz WhatsApp Business Cloud API z KosmitaAI. Klucz administratora jest używany tylko w tej karcie i nie jest zapisywany.", token:"Token administratora", tokenHint:"Wpisz WHATSAPP_ADMIN_TOKEN z ustawień Cloudflare.", check:"Sprawdź połączenie", on:"Włącz KosmitaAI na WhatsApp", off:"Wyloguj / odłącz WhatsApp", active:"Integracja włączona", inactive:"Integracja wyłączona", configured:"Dane API są skonfigurowane.", missing:"Brakuje konfiguracji API w Cloudflare.", needToken:"Wpisz token administratora.", badToken:"Nieprawidłowy token albo serwer nie odpowiada.", error:"Nie udało się połączyć z serwerem.", close:"Zamknij", note:"Wylogowanie zatrzymuje automatyczne odpowiedzi. Nie usuwa tokenu API z Cloudflare — aby całkowicie cofnąć dostęp, usuń tam sekret WHATSAPP_ACCESS_TOKEN." },
    en: { nav:"WhatsApp", title:"WhatsApp integration", info:"Connect WhatsApp Business Cloud API to KosmitaAI. The admin key is used only in this tab and is not saved.", token:"Admin token", tokenHint:"Enter WHATSAPP_ADMIN_TOKEN from Cloudflare settings.", check:"Check connection", on:"Enable KosmitaAI on WhatsApp", off:"Sign out / disconnect WhatsApp", active:"Integration enabled", inactive:"Integration disabled", configured:"API credentials are configured.", missing:"API configuration is missing in Cloudflare.", needToken:"Enter the admin token.", badToken:"Invalid token or server unavailable.", error:"Could not connect to the server.", close:"Close", note:"Disconnecting stops automatic replies. It does not remove the API token from Cloudflare — to revoke access completely, remove the WHATSAPP_ACCESS_TOKEN secret there." },
    de: { nav:"WhatsApp", title:"WhatsApp-Integration", info:"Verbinde die WhatsApp Business Cloud API mit KosmitaAI. Der Admin-Schlüssel wird nur in diesem Tab verwendet und nicht gespeichert.", token:"Admin-Token", tokenHint:"WHATSAPP_ADMIN_TOKEN aus den Cloudflare-Einstellungen eingeben.", check:"Verbindung prüfen", on:"KosmitaAI auf WhatsApp aktivieren", off:"WhatsApp abmelden / trennen", active:"Integration aktiviert", inactive:"Integration deaktiviert", configured:"API-Zugangsdaten sind konfiguriert.", missing:"API-Konfiguration fehlt in Cloudflare.", needToken:"Admin-Token eingeben.", badToken:"Ungültiger Token oder Server nicht erreichbar.", error:"Serververbindung fehlgeschlagen.", close:"Schließen", note:"Beim Trennen werden automatische Antworten gestoppt. Das API-Token wird nicht aus Cloudflare gelöscht." },
    es: { nav:"WhatsApp", title:"Integración de WhatsApp", info:"Conecta WhatsApp Business Cloud API con KosmitaAI. La clave de administrador solo se usa en esta pestaña y no se guarda.", token:"Token de administrador", tokenHint:"Introduce WHATSAPP_ADMIN_TOKEN de Cloudflare.", check:"Comprobar conexión", on:"Activar KosmitaAI en WhatsApp", off:"Cerrar sesión / desconectar WhatsApp", active:"Integración activada", inactive:"Integración desactivada", configured:"Las credenciales API están configuradas.", missing:"Falta la configuración API en Cloudflare.", needToken:"Introduce el token de administrador.", badToken:"Token no válido o servidor no disponible.", error:"No se pudo conectar con el servidor.", close:"Cerrar", note:"Al desconectar se detienen las respuestas automáticas. El token API no se elimina de Cloudflare." },
    ru: { nav:"WhatsApp", title:"Интеграция WhatsApp", info:"Подключите WhatsApp Business Cloud API к KosmitaAI. Ключ администратора используется только в этой вкладке и не сохраняется.", token:"Токен администратора", tokenHint:"Введите WHATSAPP_ADMIN_TOKEN из Cloudflare.", check:"Проверить подключение", on:"Включить KosmitaAI в WhatsApp", off:"Выйти / отключить WhatsApp", active:"Интеграция включена", inactive:"Интеграция выключена", configured:"Данные API настроены.", missing:"В Cloudflare отсутствует настройка API.", needToken:"Введите токен администратора.", badToken:"Неверный токен или сервер недоступен.", error:"Не удалось подключиться к серверу.", close:"Закрыть", note:"Отключение останавливает автоматические ответы. Токен API в Cloudflare не удаляется." }
  };

  const style = document.createElement("style");
  style.textContent = ".wa-overlay{position:fixed;inset:0;z-index:80;display:none;align-items:center;justify-content:center;padding:18px;background:#05040acc;backdrop-filter:blur(8px)}.wa-overlay.open{display:flex}.wa-dialog{width:min(520px,100%);background:var(--panel,#191723);color:var(--white,#f4f0fa);border:1px solid var(--line,#302a3b);border-radius:18px;padding:22px;box-shadow:0 20px 70px #0008}.wa-head{display:flex;align-items:center;justify-content:space-between;gap:12px}.wa-head h2{margin:0;font-size:19px}.wa-close{border:0;border-radius:8px;padding:7px 11px;background:var(--sidebar,#171520);color:inherit;cursor:pointer}.wa-copy{font-size:12px;line-height:1.55;color:var(--muted,#9992a9);margin:12px 0}.wa-label{display:block;font-size:12px;margin:14px 0 6px}.wa-input{width:100%;padding:11px 12px;border:1px solid var(--line,#302a3b);border-radius:10px;background:var(--sidebar,#171520);color:inherit}.wa-actions{display:flex;gap:9px;flex-wrap:wrap;margin-top:12px}.wa-action{border:1px solid #7650b6;border-radius:10px;padding:10px 13px;background:#6940ad;color:#fff;font-weight:700;cursor:pointer}.wa-action.secondary{background:transparent;color:inherit;border-color:var(--line,#302a3b)}.wa-status{font-size:12px;line-height:1.5;margin:13px 0 0;color:var(--muted,#9992a9)}.wa-status.good{color:#55bd86}.wa-status.bad{color:#e77d89}.wa-note{font-size:11px;line-height:1.55;color:var(--muted,#9992a9);border-top:1px solid var(--line,#302a3b);padding-top:13px;margin-top:16px}";
  document.head.append(style);

  const nav = document.createElement("div");
  nav.className = "nav-item";
  nav.id = "whatsappNav";
  nav.textContent = "🟢 WhatsApp";
  const settingsNav = document.getElementById("settingsNav");
  if (settingsNav) settingsNav.insertAdjacentElement("afterend", nav);

  const overlay = document.createElement("div");
  overlay.className = "wa-overlay";
  overlay.innerHTML = '<section class="wa-dialog" role="dialog" aria-modal="true" aria-labelledby="waTitle"><header class="wa-head"><h2 id="waTitle">Integracja WhatsApp</h2><button class="wa-close" id="waClose" type="button">×</button></header><p class="wa-copy" id="waInfo"></p><label class="wa-label" for="waToken" id="waTokenLabel"></label><input class="wa-input" id="waToken" type="password" autocomplete="off" spellcheck="false"><div class="wa-actions"><button class="wa-action" id="waCheck" type="button"></button><button class="wa-action secondary" id="waToggle" type="button" hidden></button></div><p class="wa-status" id="waStatus" role="status"></p><p class="wa-note" id="waNote"></p></section>';
  document.body.append(overlay);
  const $ = id => document.getElementById(id);
  const lang = () => translations[String(window.kosmitaLanguage || "pl").slice(0,2)] || translations.pl;
  function localize() {
    const t = lang();
    nav.textContent = "🟢 " + t.nav;
    $("waTitle").textContent = t.title;
    $("waInfo").textContent = t.info;
    $("waTokenLabel").textContent = t.token;
    $("waToken").placeholder = t.tokenHint;
    $("waCheck").textContent = t.check;
    $("waToggle").textContent = enabled ? t.off : t.on;
    $("waClose").title = t.close;
    $("waNote").textContent = t.note;
  }
  function status(message, kind = "") {
    $("waStatus").textContent = message;
    $("waStatus").className = "wa-status " + kind;
  }
  async function request(path, method = "GET", body) {
    const response = await fetch(API_URL + path, {
      method,
      headers: { "Authorization": "Bearer " + adminToken, ...(body ? { "Content-Type":"application/json" } : {}) },
      ...(body ? { body: JSON.stringify(body) } : {})
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(data.error || lang().error);
    return data;
  }
  async function refresh() {
    if (!adminToken) { status(lang().needToken, "bad"); return; }
    try {
      const data = await request("/whatsapp/admin/status");
      enabled = !!data.enabled;
      localize();
      $("waToggle").hidden = false;
      status(enabled ? lang().active : lang().inactive, enabled ? "good" : "");
      status((enabled ? lang().active : lang().inactive) + " · " + (data.configured ? lang().configured : lang().missing), data.configured ? (enabled ? "good" : "") : "bad");
    } catch (error) {
      $("waToggle").hidden = true;
      status(error.message === "Unauthorized." ? lang().badToken : error.message, "bad");
    }
  }
  async function toggle() {
    try {
      const data = await request("/whatsapp/admin/toggle", "POST", { enabled: !enabled });
      enabled = !!data.enabled;
      localize();
      status(enabled ? lang().active : lang().inactive, enabled ? "good" : "");
    } catch (error) {
      status(error.message || lang().error, "bad");
    }
  }
  function open() {
    overlay.classList.add("open");
    document.querySelectorAll(".nav-item").forEach(item => item.classList.remove("active"));
    nav.classList.add("active");
    localize();
    if (adminToken) refresh();
    else status(lang().needToken);
  }
  function close() {
    overlay.classList.remove("open");
    nav.classList.remove("active");
    document.getElementById("assistantNav")?.classList.add("active");
  }
  nav.addEventListener("click", open);
  $("waClose").addEventListener("click", close);
  overlay.addEventListener("click", event => { if (event.target === overlay) close(); });
  $("waCheck").addEventListener("click", async () => {
    adminToken = $("waToken").value.trim();
    await refresh();
  });
  $("waToggle").addEventListener("click", toggle);
  window.addEventListener("kosmita-language-changed", localize);
  localize();
})();
