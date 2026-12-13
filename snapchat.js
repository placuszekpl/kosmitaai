(() => {
  'use strict';

  // Public Snap Kit Client ID shared by all KosmitaAI users.
  const SNAP_CLIENT_ID = '2edd7bee-5066-40f9-8de0-50f56e477575';
  const PROFILE_KEY = 'kosmitaai_snap_profile_v1';
  const HANDOFF_KEY = 'kosmitaai_snap_pending_profile_v1';
  const REDIRECT_URI = window.location.origin + '/snapchat/callback/';

  const style = document.createElement('style');
  style.textContent = [
    '.snap-settings-overlay{position:fixed;inset:0;z-index:50;display:none;align-items:center;justify-content:center;padding:18px;background:rgba(5,4,10,.76);backdrop-filter:blur(8px)}',
    '.snap-settings-overlay.open{display:flex}',
    '.snap-settings-dialog{width:min(520px,100%);max-height:min(88vh,760px);overflow:auto;background:#191723;border:1px solid #443653;border-radius:20px;box-shadow:0 24px 80px #0009;padding:24px;color:#f4f0fa}',
    '.snap-settings-header{display:flex;align-items:center;justify-content:space-between;gap:12px;margin-bottom:18px}',
    '.snap-settings-header h2{margin:0;font-size:19px}',
    '.snap-close{width:34px;height:34px;border:0;border-radius:9px;background:#282333;color:#ddd5e8;font-size:20px;cursor:pointer}',
    '.snap-account-row{display:flex;align-items:center;gap:13px;padding:15px;background:#211d2b;border:1px solid #352b43;border-radius:14px}',
    '.snap-ghost{width:44px;height:44px;display:grid;place-items:center;border-radius:13px;background:#fff;color:#111;font-size:25px}',
    '.snap-account-row strong{display:block;font-size:14px}',
    '.snap-account-row small,.snap-muted{display:block;color:#a89fb5;font-size:12px;line-height:1.55;margin-top:4px}',
    '.snap-profile{display:flex;align-items:center;gap:12px;margin-top:14px;padding:13px;background:#211d2b;border:1px solid #514066;border-radius:13px}',
    '.snap-profile img{width:48px;height:48px;object-fit:cover;border-radius:50%;background:#302644}',
    '.snap-profile strong{display:block;overflow-wrap:anywhere}',
    '.snap-profile small{display:block;color:#a89fb5;font-size:11px;margin-top:4px}',
    '.snap-section{margin-top:19px}',
    '.snap-section label{display:block;font-size:12px;font-weight:700;margin-bottom:8px}',
    '.snap-config-row{display:flex;gap:8px}',
    '.snap-config-row input{min-width:0;flex:1;background:#100e16;border:1px solid #41354f;border-radius:10px;padding:11px 12px;color:#f4f0fa;outline:none}',
    '.snap-config-row input:focus{border-color:#a77bf2}',
    '.snap-action{border:1px solid #594476;background:#302644;color:#fff;border-radius:10px;padding:10px 13px;font-weight:700;cursor:pointer;white-space:nowrap}',
    '.snap-action:hover{background:#493664}',
    '.snap-action.secondary{background:transparent;border-color:#51485c;color:#ddd5e8}',
    '.snap-action.danger{background:#392229;border-color:#75414b;color:#ffc2c9}',
    '.snap-status{font-size:12px;color:#b9a2dd;line-height:1.5;margin:10px 0 0}',
    '.snap-login-slot{margin-top:13px;min-height:44px}',
    '.snap-redirect{display:block;padding:9px 10px;margin-top:7px;background:#100e16;border:1px solid #352b43;border-radius:9px;color:#d4c8e5;font-size:11px;overflow-wrap:anywhere}',
    '.snap-help{font-size:11px;color:#8f879c;line-height:1.55;margin:9px 0 0}',
    '.snap-footer{margin-top:20px;padding-top:14px;border-top:1px solid #302a3b;font-size:11px;color:#8f879c;line-height:1.55}',
    '.share-answer{display:block;margin-top:10px;padding:6px 10px;border:1px solid #49365f;border-radius:8px;background:#24202f;color:#c5a5ff;font-size:11px;font-weight:700;cursor:pointer}',
    '.share-answer:hover{background:#302644}',
    '@media(max-width:520px){.snap-settings-dialog{padding:18px}.snap-config-row{flex-direction:column}.snap-config-row .snap-action{width:100%}}'
  ].join('');
  document.head.append(style);

  const historyNav = document.getElementById('historyNav');
  if (historyNav && !document.getElementById('snapchatNav')) {
    const nav = document.createElement('div');
    nav.className = 'nav-item';
    nav.id = 'snapchatNav';
    nav.textContent = '👻  Połącz Snapchat';
    historyNav.insertAdjacentElement('afterend', nav);
  }

  const overlay = document.createElement('div');
  overlay.className = 'snap-settings-overlay';
  overlay.id = 'snapSettingsOverlay';
  overlay.innerHTML = [
    '<section class="snap-settings-dialog" role="dialog" aria-modal="true" aria-labelledby="snapSettingsTitle">',
    '<header class="snap-settings-header"><h2 id="snapSettingsTitle">Połączone konto</h2><button class="snap-close" id="snapCloseSettings" type="button" aria-label="Zamknij">×</button></header>',
    '<div class="snap-account-row"><div class="snap-ghost" aria-hidden="true">👻</div><div><strong>Snapchat</strong><small>Logowanie przez oficjalny Snap Kit</small></div></div>',
    '<div class="snap-profile" id="snapProfile" hidden><img id="snapAvatar" alt="Bitmoji" hidden><div><strong id="snapDisplayName"></strong><small>Połączono w tej karcie przeglądarki</small></div><button class="snap-action danger" id="snapDisconnect" type="button">Odłącz</button></div>',
    '<div class="snap-section" id="snapConnectSection">',
  '<p class="snap-muted">Połącz swoje konto Snapchat, aby wyświetlać nazwę użytkownika i Bitmoji. Każdy użytkownik łączy własne konto.</p>',
  '<div class="snap-section"><label>Adres powrotu po logowaniu (dodaj go w Snap Kit)</label><code class="snap-redirect" id="snapRedirectUri"></code></div>',
  '<div class="snap-login-slot" id="snapLoginButton"></div><p class="snap-status" id="snapStatus" role="status">Ładowanie logowania Snapchat…</p>',
    '</div>',
    '<div class="snap-footer">KosmitaAI prosi wyłącznie o nazwę wyświetlaną i Bitmoji. Token logowania nie jest zapisywany. Przyciski „Udostępnij” przy odpowiedziach otwierają systemowy panel udostępniania — na telefonie możesz wybrać Snapchat, jeśli jest dostępny.</div>',
    '</section>'
  ].join('');
  document.body.append(overlay);

  const byId = id => document.getElementById(id);
  const getClientId = () => SNAP_CLIENT_ID;
  const setStatus = message => {
    const node = byId('snapStatus');
    if (node) node.textContent = message;
  };

  function readProfile() {
    try {
      const value = JSON.parse(sessionStorage.getItem(PROFILE_KEY) || 'null');
      return value && typeof value === 'object' ? value : null;
    } catch (_) {
      return null;
    }
  }

  function renderProfile() {
    const profile = readProfile();
    const profileBox = byId('snapProfile');
    const connectSection = byId('snapConnectSection');
    const avatar = byId('snapAvatar');
    if (!profileBox || !connectSection) return;

    profileBox.hidden = !profile;
    connectSection.hidden = Boolean(profile);

    if (profile) {
      byId('snapDisplayName').textContent = profile.displayName || 'Użytkownik Snapchata';
      if (profile.avatar && /^https:\/\//i.test(profile.avatar)) {
        avatar.src = profile.avatar;
        avatar.hidden = false;
      } else {
        avatar.removeAttribute('src');
        avatar.hidden = true;
      }
    } else {
      byId('snapRedirectUri').textContent = REDIRECT_URI;
    }
  }


  function receiveSnapProfile(profile) {
    if (!profile || typeof profile !== 'object') return;
    const safeProfile = {
      displayName: typeof profile.displayName === 'string' ? profile.displayName.slice(0, 120) : '',
      avatar: typeof profile.avatar === 'string' && /^https:\/\//i.test(profile.avatar) ? profile.avatar : ''
    };
    if (!safeProfile.displayName && !safeProfile.avatar) return;
    try { sessionStorage.setItem(PROFILE_KEY, JSON.stringify(safeProfile)); } catch (_) {}
    renderProfile();
    setStatus('Konto Snapchat zostało połączone.');
  }

  window.addEventListener('message', event => {
    if (event.origin !== window.location.origin) return;
    if (!event.data || event.data.type !== 'KOSMITAAI_SNAP_AUTH_SUCCESS') return;
    receiveSnapProfile(event.data.profile);
  });

  if ('BroadcastChannel' in window) {
    const snapAuthChannel = new BroadcastChannel('kosmitaai-snap-auth-v1');
    snapAuthChannel.addEventListener('message', event => {
      if (event.data && event.data.type === 'KOSMITAAI_SNAP_AUTH_SUCCESS') {
        receiveSnapProfile(event.data.profile);
      }
    });
  }

  function consumeSnapHandoff(raw) {
    if (!raw) return;
    try {
      const pending = typeof raw === 'string' ? JSON.parse(raw) : raw;
      if (!pending || pending.expiresAt < Date.now() || !pending.profile) return;
      receiveSnapProfile(pending.profile);
      try { localStorage.removeItem(HANDOFF_KEY); } catch (_) {}
    } catch (error) {
      console.warn('Could not read Snapchat handoff.', error);
    }
  }

  window.addEventListener('storage', event => {
    if (event.key === HANDOFF_KEY && event.newValue) consumeSnapHandoff(event.newValue);
  });

  try { consumeSnapHandoff(localStorage.getItem(HANDOFF_KEY)); } catch (_) {}

  function mountSnapLoginButton() {
    const clientId = getClientId();
    const target = byId('snapLoginButton');
    if (!target || !clientId) return;

    if (!window.snap || !window.snap.loginkit) {
      setStatus('Nie udało się załadować Snap Kit. Sprawdź połączenie z internetem i odśwież stronę.');
      return;
    }

    target.innerHTML = '';
    try {
      window.snap.loginkit.mountButton('snapLoginButton', {
        clientId: clientId,
        redirectURI: REDIRECT_URI,
        scopeList: ['user.display_name', 'user.bitmoji.avatar'],
        handleResponseCallback: function () {
          setStatus('Pobieram podstawowe dane profilu…');
          window.snap.loginkit.fetchUserInfo().then(function (result) {
            const me = result && result.data && result.data.me ? result.data.me : {};
            const profile = {
              displayName: typeof me.displayName === 'string' ? me.displayName : '',
              avatar: me.bitmoji && typeof me.bitmoji.avatar === 'string' ? me.bitmoji.avatar : ''
            };
            if (!profile.displayName && !profile.avatar) {
              throw new Error('Snapchat nie zwrócił danych profilu. Sprawdź przyznane uprawnienia.');
            }
            receiveSnapProfile(profile);
          }).catch(function (error) {
            console.error('Snapchat Login Kit:', error);
            setStatus(error && error.message ? error.message : 'Nie udało się pobrać profilu Snapchat.');
          });
        }
      });
      setStatus('Kliknij oficjalny przycisk Snapchata, aby połączyć konto.');
    } catch (error) {
      console.error('Snapchat Login Kit:', error);
      setStatus('Nie udało się uruchomić logowania. Sprawdź Client ID i adres przekierowania.');
    }
  }

  function loadSnapSdk() {
    if (!getClientId()) {
      setStatus('Dodaj Client ID, aby włączyć logowanie Snapchata.');
      return;
    }
    if (window.snap && window.snap.loginkit) {
      mountSnapLoginButton();
      return;
    }
    if (document.getElementById('snap-login-kit-sdk')) return;

    window.snapKitInit = function () {
      mountSnapLoginButton();
    };
    const script = document.createElement('script');
    script.id = 'snap-login-kit-sdk';
    script.src = 'https://sdk.snapkit.com/js/v1/login.js';
    script.async = true;
    script.onerror = function () {
      setStatus('Nie można załadować Snap Kit. Sprawdź dostęp do sdk.snapkit.com.');
    };
    document.head.append(script);
    setStatus('Ładowanie oficjalnego logowania Snapchata…');
  }

  function openSettings() {
    overlay.classList.add('open');
    overlay.setAttribute('aria-hidden', 'false');
    document.querySelectorAll('.nav-item').forEach(item => item.classList.remove('active'));
    if (byId('snapchatNav')) byId('snapchatNav').classList.add('active');
    renderProfile();
    if (!readProfile()) loadSnapSdk();
  }

  function closeSettings() {
    overlay.classList.remove('open');
    overlay.setAttribute('aria-hidden', 'true');
    if (byId('snapchatNav')) byId('snapchatNav').classList.remove('active');
    if (byId('assistantNav')) byId('assistantNav').classList.add('active');
  }

  if (byId('snapchatNav')) byId('snapchatNav').addEventListener('click', openSettings);
  byId('snapCloseSettings').addEventListener('click', closeSettings);
  overlay.addEventListener('click', event => {
    if (event.target === overlay) closeSettings();
  });
  document.addEventListener('keydown', event => {
    if (event.key === 'Escape' && overlay.classList.contains('open')) closeSettings();
  });

  byId('snapDisconnect').addEventListener('click', () => {
    try { sessionStorage.removeItem(PROFILE_KEY); } catch (_) {}
    renderProfile();
    setStatus('Usunięto zapisany profil z tej karty. Zgodę aplikacji możesz cofnąć w ustawieniach połączonych aplikacji na Snapchacie.');
  });

  window.kosmitaShareAnswer = async function (text) {
    const value = String(text || '').trim();
    if (!value) return;
    try {
      if (navigator.share) {
        await navigator.share({ title: 'Odpowiedź z KosmitaAI', text: value });
        return;
      }
      if (navigator.clipboard && navigator.clipboard.writeText) {
        await navigator.clipboard.writeText(value);
        if (typeof window.setStatus === 'function') window.setStatus('Odpowiedź skopiowana — możesz wkleić ją na Snapchacie.', 'good');
        else setStatus('Odpowiedź skopiowana — możesz wkleić ją na Snapchacie.');
        return;
      }
      window.prompt('Skopiuj odpowiedź i wklej ją na Snapchacie:', value);
    } catch (error) {
      if (error && error.name !== 'AbortError') {
        setStatus('Nie udało się udostępnić odpowiedzi.');
      }
    }
  };
})();
