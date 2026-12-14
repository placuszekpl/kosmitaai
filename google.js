(() => {
  'use strict';
  const API_URL = 'https://kosmitaai.mazurkazimierz17.workers.dev';
  const TOKEN_KEY = 'kosmitaai_auth_token_v1';
  const USER_KEY = 'kosmitaai_auth_user_v1';
  const tr = value => window.kosmitaTranslateText ? window.kosmitaTranslateText(value) : value;
  const style = document.createElement('style');
  style.textContent = '.google-overlay{position:fixed;inset:0;z-index:60;display:none;align-items:center;justify-content:center;padding:18px;background:rgba(5,4,10,.78);backdrop-filter:blur(8px)}.google-overlay.open{display:flex}.google-dialog{width:min(440px,100%);padding:25px;background:#191723;border:1px solid #443653;border-radius:20px;color:#f4f0fa}.google-head{display:flex;justify-content:space-between;align-items:center;margin-bottom:18px}.google-head h2{margin:0;font-size:19px}.google-close{width:34px;height:34px;border:0;border-radius:9px;background:#282333;color:#ddd5e8;font-size:20px;cursor:pointer}.google-card{display:flex;align-items:center;gap:12px;padding:14px;background:#211d2b;border:1px solid #352b43;border-radius:13px}.google-g{width:44px;height:44px;display:grid;place-items:center;background:#fff;border-radius:12px;color:#4285f4;font-size:30px;font-weight:800}.google-muted{color:#aaa1b7;font-size:12px;line-height:1.55}.google-status{color:#c5a5ff;font-size:12px;line-height:1.5;margin-top:12px}.google-profile{display:flex;align-items:center;gap:12px;padding:14px;background:#211d2b;border-radius:13px}.google-profile img{width:46px;height:46px;border-radius:50%;object-fit:cover}.google-profile strong,.google-profile small{display:block}.google-profile small{color:#aaa1b7;margin-top:4px}.google-logout{margin-left:auto;border:1px solid #75414b;background:#392229;color:#ffc2c9;border-radius:9px;padding:9px 11px;cursor:pointer}';
  document.head.append(style);
  const historyNav = document.getElementById('historyNav');
  if (historyNav && !document.getElementById('googleNav')) {
    const nav = document.createElement('div');
    nav.className = 'nav-item'; nav.id = 'googleNav'; nav.textContent = tr('G  Konto Google');
    historyNav.insertAdjacentElement('afterend', nav);
  }
  const overlay = document.createElement('div');
  overlay.className = 'google-overlay'; overlay.id = 'googleOverlay';
  overlay.innerHTML = '<section class="google-dialog" role="dialog" aria-modal="true"><header class="google-head"><h2>Konto Google</h2><button class="google-close" id="googleClose" type="button">×</button></header><div class="google-card"><div class="google-g">G</div><div><strong>Logowanie przez Google</strong><div class="google-muted">Połącz konto Google, aby synchronizować historię rozmów.</div></div></div><div id="googleLoginArea" style="margin-top:18px"><p class="google-muted">Możesz korzystać z KosmitaAI bez logowania. Połączenie konta jest opcjonalne.</p><div id="googleButton"></div></div><div class="google-profile" id="googleProfile" hidden style="margin-top:14px"><img id="googleAvatar" alt=""><div style="min-width:0"><strong id="googleName"></strong><small>Konto Google połączone</small></div><button class="google-logout" id="googleLogout" type="button">Wyloguj</button></div><p class="google-status" id="googleStatus" role="status"></p></section>';
  document.body.append(overlay);
  function localizeGoogle() {\n    $('googleNav').textContent=tr('G  Konto Google');\n    overlay.querySelector('h2').textContent=tr('Konto Google');\n    overlay.querySelector('.google-card strong').textContent=tr('Logowanie przez Google');\n    overlay.querySelector('.google-muted').textContent=tr('Połącz konto Google, aby synchronizować historię rozmów.');\n    overlay.querySelector('#googleLoginArea p').textContent=tr('Możesz korzystać z KosmitaAI bez logowania. Połączenie konta jest opcjonalne.');\n    overlay.querySelector('#googleProfile small').textContent=tr('Konto Google połączone');\n    overlay.querySelector('#googleAvatar').alt=tr('Bitmoji');\n    $('googleLogout').textContent=tr('Wyloguj');\n  }
  const $ = id => document.getElementById(id);
  function profile() { try { return JSON.parse(localStorage.getItem(USER_KEY) || 'null'); } catch (_) { return null; } }
  function render() {
    localizeGoogle();
    const p = profile();
    const isGoogle = p && (p.provider === 'google' || String(p.id || '').startsWith('google:'));
    $('googleProfile').hidden = !isGoogle;
    $('googleLoginArea').hidden = !!isGoogle;
    if (isGoogle) {
      $('googleName').textContent = p.displayName || tr('Użytkownik Google');
      $('googleAvatar').src = p.avatar || '';
      $('googleAvatar').hidden = !p.avatar;
    }
  }
  function open() {
    overlay.classList.add('open'); render();
    document.querySelectorAll('.nav-item').forEach(x => x.classList.remove('active'));
    $('googleNav').classList.add('active');
    initializeGoogle();
  }
  function close() {
    overlay.classList.remove('open');
    $('googleNav').classList.remove('active');
    $('assistantNav')?.classList.add('active');
  }
  $('googleNav').addEventListener('click', open);
  $('googleClose').addEventListener('click', close);
  overlay.addEventListener('click', e => { if (e.target === overlay) close(); });
  $('googleLogout').addEventListener('click', async () => {
    const token = localStorage.getItem(TOKEN_KEY) || '';
    try { if (token) await fetch(API_URL + '/auth/logout', { method: 'POST', headers: { Authorization: 'Bearer ' + token } }); } catch (_) {}
    localStorage.removeItem(TOKEN_KEY); localStorage.removeItem(USER_KEY);
    render(); $('googleStatus').textContent = tr('Wylogowano z KosmitaAI.');
    window.dispatchEvent(new Event('kosmita-auth-changed'));
  });
  let initialized = false;
  async function initializeGoogle() {
    if (initialized || profile()?.provider === 'google') return;
    $('googleStatus').textContent = tr('Ładowanie logowania Google…');
    try {
      const configResponse = await fetch(API_URL + '/auth/google/config');
      const config = await configResponse.json().catch(() => ({}));
      if (!configResponse.ok || !config.clientId) throw new Error(config.error || tr('Brak konfiguracji Google Client ID.'));
      await new Promise((resolve, reject) => {
        if (window.google?.accounts?.id) return resolve();
        const script = document.createElement('script');
        script.src = 'https://accounts.google.com/gsi/client';
        script.async = true; script.defer = true;
        script.onload = resolve; script.onerror = () => reject(new Error(tr('Nie udało się załadować logowania Google.')));
        document.head.append(script);
      });
      window.google.accounts.id.initialize({
        client_id: config.clientId,
        callback: async response => {
          $('googleStatus').textContent = tr('Weryfikuję konto Google…');
          try {
            const result = await fetch(API_URL + '/auth/google/complete', {
              method: 'POST', headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ credential: response.credential })
            });
            const data = await result.json().catch(() => ({}));
            if (!result.ok || !data.token || !data.user) throw new Error(data.error || tr('Nie udało się zalogować przez Google.'));
            localStorage.setItem(TOKEN_KEY, data.token);
            localStorage.setItem(USER_KEY, JSON.stringify(data.user));
            $('googleStatus').textContent = tr('Konto Google połączone!');
            render(); window.dispatchEvent(new Event('kosmita-auth-changed'));
          } catch (error) { $('googleStatus').textContent = error.message || tr('Błąd logowania Google.'); }
        }
      });
      $('googleButton').innerHTML = '';
      window.google.accounts.id.renderButton($('googleButton'), { theme: 'filled_black', size: 'large', shape: 'pill', text: 'signin_with', locale: window.kosmitaLanguage || 'pl', width: 280 });
      initialized = true; $('googleStatus').textContent = '';
    } catch (error) { $('googleStatus').textContent = error.message || tr('Nie udało się uruchomić logowania Google.'); }
  }
  window.addEventListener('kosmita-language-changed', localizeGoogle);
  render();
})();