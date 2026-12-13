(() => {
  'use strict';
  const API_URL = 'https://kosmitaai.mazurkazimierz17.workers.dev';
  const TOKEN_KEY = 'kosmitaai_auth_token_v1';
  const USER_KEY = 'kosmitaai_auth_user_v1';
  const $ = id => document.getElementById(id);

  const historyNav = $('historyNav');
  if (!historyNav || $('sharedChatNav')) return;
  const nav = document.createElement('div');
  nav.className = 'nav-item';
  nav.id = 'sharedChatNav';
  nav.textContent = '👥  Wspólne rozmowy';
  historyNav.insertAdjacentElement('afterend', nav);

  const style = document.createElement('style');
  style.textContent = '.shared-overlay{position:fixed;inset:0;z-index:90;display:none;align-items:center;justify-content:center;padding:clamp(8px,2vw,24px);background:rgba(5,4,10,.82);backdrop-filter:blur(9px)}.shared-overlay.open{display:flex}.shared-dialog{width:min(1120px,100%);height:min(820px,94dvh);min-height:450px;display:flex;flex-direction:column;overflow:hidden;background:#191723;border:1px solid #443653;border-radius:20px;color:#f4f0fa;box-shadow:0 24px 90px #0008}.shared-header{height:64px;flex:0 0 64px;display:flex;align-items:center;justify-content:space-between;padding:0 20px;border-bottom:1px solid #302a3b}.shared-header h2{margin:0;font-size:17px}.shared-header p{margin:4px 0 0;color:#9992a9;font-size:11px}.shared-close{width:36px;height:36px;border:0;border-radius:9px;background:#282333;color:#ddd5e8;font-size:22px;cursor:pointer}.shared-workspace{display:grid;grid-template-columns:290px minmax(0,1fr);flex:1;min-height:0}.shared-sidebar{min-height:0;display:flex;flex-direction:column;gap:12px;padding:16px;background:#171520;border-right:1px solid #302a3b}.shared-form{display:flex;gap:7px}.shared-form input{width:100%;min-width:0;background:#252130;border:1px solid #49365f;border-radius:9px;padding:10px;color:#f4f0fa;outline:none}.shared-form input:focus{border-color:#a77bf2}.shared-btn{border:1px solid #594476;background:#302644;color:#fff;border-radius:9px;padding:9px 11px;font-size:12px;font-weight:700;cursor:pointer;white-space:nowrap}.shared-btn:hover{background:#493664}.shared-btn:disabled{opacity:.55;cursor:default}.shared-btn.secondary{background:#252130;border-color:#393146}.shared-form-title{font-size:10px;font-weight:800;letter-spacing:1px;color:#9992a9;margin:2px 0 7px}.shared-room-list{display:flex;flex-direction:column;gap:5px;overflow:auto;min-height:0}.shared-room-item{width:100%;text-align:left;border:1px solid transparent;background:transparent;color:#d0c9dc;border-radius:10px;padding:11px;cursor:pointer}.shared-room-item:hover,.shared-room-item.active{background:#24202f;border-color:#49365f}.shared-room-item strong{display:block;font-size:12px;overflow-wrap:anywhere}.shared-room-item small{display:block;color:#9992a9;font-size:10px;margin-top:4px}.shared-note{color:#9992a9;font-size:11px;line-height:1.55}.shared-banner{padding:10px 12px;border:1px solid #49365f;background:#211d2b;border-radius:10px;color:#c5a5ff;font-size:11px;line-height:1.5}.shared-main{display:flex;flex-direction:column;min-width:0;min-height:0}.shared-empty{margin:auto;padding:28px;text-align:center;color:#9992a9;line-height:1.6}.shared-empty strong{display:block;color:#e8dfff;font-size:18px;margin-bottom:8px}.shared-room-head{display:flex;align-items:center;gap:12px;padding:15px 18px;border-bottom:1px solid #302a3b}.shared-room-head>div{min-width:0;flex:1}.shared-room-head strong{display:block;overflow-wrap:anywhere}.shared-room-head small{display:block;color:#9992a9;margin-top:4px;font-size:10px}.shared-messages{flex:1;min-height:0;overflow:auto;padding:18px;display:flex;flex-direction:column;gap:10px}.shared-message{max-width:min(82%,660px);padding:11px 13px;border:1px solid #302a3b;border-radius:12px;background:#211e2a;align-self:flex-start;overflow-wrap:anywhere}.shared-message.mine{align-self:flex-end;background:#302644;border-color:#49365f}.shared-message.bot{border-color:#6a4b91;background:#241d32}.shared-message-head{font-size:10px;font-weight:800;color:#c5a5ff;margin-bottom:5px}.shared-message-body{white-space:pre-wrap;line-height:1.5;font-size:12px}.shared-message-time{font-size:9px;color:#9992a9;margin-top:6px;text-align:right}.shared-compose{padding:12px 16px 16px;border-top:1px solid #302a3b}.shared-compose form{display:flex;gap:8px;align-items:flex-end}.shared-compose textarea{flex:1;min-width:0;min-height:42px;max-height:130px;resize:vertical;background:#252130;border:1px solid #49365f;border-radius:10px;padding:11px;color:#f4f0fa;outline:none}.shared-compose textarea:focus{border-color:#a77bf2}.shared-compose-actions{display:flex;gap:7px}.shared-status{min-height:16px;color:#9992a9;font-size:10px;padding:6px 2px 0}.shared-hidden{display:none!important}@media(max-width:700px){.shared-overlay{padding:0;align-items:stretch}.shared-dialog{height:100dvh;min-height:0;border:0;border-radius:0}.shared-workspace{grid-template-columns:1fr;grid-template-rows:215px minmax(0,1fr)}.shared-sidebar{padding:10px;gap:8px;border-right:0;border-bottom:1px solid #302a3b}.shared-forms-row{display:grid;grid-template-columns:1fr 1fr;gap:8px}.shared-room-list{flex-direction:row;overflow-x:auto;overflow-y:hidden}.shared-room-item{flex:0 0 175px}.shared-room-head{padding:10px}.shared-messages{padding:12px}.shared-message{max-width:92%}.shared-compose{padding:8px 10px max(10px,env(safe-area-inset-bottom))}.shared-compose form{gap:5px}.shared-compose-actions{flex-direction:column}.shared-btn{padding:9px 8px;font-size:11px}}';
  document.head.append(style);

  const overlay = document.createElement('div');
  overlay.className = 'shared-overlay';
  overlay.id = 'sharedChatOverlay';
  overlay.innerHTML = '<section class="shared-dialog" role="dialog" aria-modal="true" aria-labelledby="sharedTitle"><header class="shared-header"><div><h2 id="sharedTitle">👥 Wspólne rozmowy</h2><p>Pokoje, w których rozmawiacie razem z KosmitaAI</p></div><button class="shared-close" id="sharedClose" type="button" aria-label="Zamknij">×</button></header><div class="shared-workspace"><aside class="shared-sidebar"><div id="sharedAuthHint" class="shared-banner">Zaloguj się przez Google lub Snapchat, aby tworzyć pokoje i dołączać do znajomych.</div><div class="shared-forms-row"><div><div class="shared-form-title">NOWY POKÓJ</div><form class="shared-form" id="sharedCreateForm"><input id="sharedRoomName" maxlength="60" placeholder="Nazwa pokoju" aria-label="Nazwa pokoju"><button class="shared-btn" type="submit">＋</button></form></div><div><div class="shared-form-title">DOŁĄCZ KODEM</div><form class="shared-form" id="sharedJoinForm"><input id="sharedInviteInput" maxlength="20" placeholder="Kod zaproszenia" aria-label="Kod zaproszenia"><button class="shared-btn secondary" type="submit">Dołącz</button></form></div></div><div class="shared-form-title">TWOJE POKOJE</div><div class="shared-room-list" id="sharedRoomList"></div><div class="shared-note">Każdy pokój ma własny kod zaproszenia. Udostępnij go osobom, które mają konto KosmitaAI.</div></aside><section class="shared-main"><div class="shared-empty" id="sharedEmpty"><strong>✦ Zacznij wspólną rozmowę</strong>Utwórz pokój lub dołącz do istniejącego kodem zaproszenia.</div><div id="sharedActiveRoom" class="shared-hidden" style="display:flex;flex-direction:column;min-height:0;flex:1"><header class="shared-room-head"><div><strong id="sharedActiveTitle"></strong><small id="sharedActiveMeta"></small></div><button class="shared-btn secondary" id="sharedCopyInvite" type="button">🔗 Zaproś</button></header><div class="shared-messages" id="sharedMessages" aria-live="polite"></div><div class="shared-compose"><form id="sharedMessageForm"><textarea id="sharedMessageInput" maxlength="4000" rows="1" placeholder="Napisz do wszystkich..." aria-label="Wiadomość do pokoju"></textarea><div class="shared-compose-actions"><button class="shared-btn secondary" id="sharedAskAI" type="button">✦ Zapytaj AI</button><button class="shared-btn" id="sharedSend" type="submit">Wyślij ➤</button></div></form><div class="shared-status" id="sharedStatus" role="status"></div></div></div></section></div></section>';
  document.body.append(overlay);

  let rooms = [];
  let activeRoom = null;
  let pollTimer = null;
  let loading = false;
  const token = () => localStorage.getItem(TOKEN_KEY) || '';
  const currentUser = () => { try { return JSON.parse(localStorage.getItem(USER_KEY) || 'null'); } catch (_) { return null; } };
  const setStatus = text => { $('sharedStatus').textContent = text || ''; };
  const api = async (path, options = {}) => {
    const auth = token();
    if (!auth) throw new Error('Najpierw zaloguj się przez Google lub Snapchat.');
    const headers = { Authorization: 'Bearer ' + auth };
    if (options.body) headers['Content-Type'] = 'application/json';
    const response = await fetch(API_URL + path, { method: options.method || 'GET', headers, body: options.body });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(data.error || 'Błąd serwera (' + response.status + ').');
    return data;
  };
  const formatTime = timestamp => {
    const date = new Date(Number(timestamp) || Date.now());
    return date.toLocaleTimeString('pl-PL', { hour: '2-digit', minute: '2-digit' });
  };
  function showRoom(room) {
    activeRoom = room;
    $('sharedEmpty').classList.add('shared-hidden');
    $('sharedActiveRoom').classList.remove('shared-hidden');
    $('sharedActiveTitle').textContent = room.title;
    $('sharedActiveMeta').textContent = (room.member_count || 1) + ' uczestników · kod: ' + room.invite_code;
    renderRoomList();
    loadMessages();
    if (pollTimer) clearInterval(pollTimer);
    pollTimer = setInterval(loadMessages, 2500);
  }
  function renderRoomList() {
    const list = $('sharedRoomList');
    list.replaceChildren();
    if (!rooms.length) {
      const empty = document.createElement('div');
      empty.className = 'shared-note';
      empty.textContent = 'Nie masz jeszcze pokoi.';
      list.append(empty);
      return;
    }
    rooms.forEach(room => {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'shared-room-item' + (activeRoom && room.id === activeRoom.id ? ' active' : '');
      const title = document.createElement('strong');
      title.textContent = room.title;
      const meta = document.createElement('small');
      meta.textContent = (room.member_count || 1) + ' uczestników' + (room.last_message ? ' · ' + room.last_message : '');
      button.append(title, meta);
      button.addEventListener('click', () => showRoom(room));
      list.append(button);
    });
  }
  function renderAuthHint(message, needsLogin) {
    const hint = $('sharedAuthHint');
    hint.replaceChildren();
    const label = document.createElement('div');
    label.textContent = message;
    hint.append(label);
    if (!needsLogin) return;
    const actions = document.createElement('div');
    actions.style.cssText = 'display:flex;gap:6px;flex-wrap:wrap;margin-top:8px';
    [['googleNav', 'Konto Google'], ['snapchatNav', 'Konto Snapchat']].forEach(([id, text]) => {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'shared-btn secondary';
      button.textContent = text;
      button.addEventListener('click', () => {
        close();
        $(id)?.click();
      });
      actions.append(button);
    });
    hint.append(actions);
  }
  async function loadRooms() {
    if (!token()) {
      renderAuthHint('Zaloguj się, aby tworzyć wspólne pokoje i dołączać do znajomych.', true);
      rooms = [];
      activeRoom = null;
      $('sharedRoomList').replaceChildren();
      $('sharedMessages').replaceChildren();
      $('sharedActiveRoom').classList.add('shared-hidden');
      $('sharedEmpty').classList.remove('shared-hidden');
      if (pollTimer) clearInterval(pollTimer);
      pollTimer = null;
      return;
    }
    try {
      renderAuthHint('Konto połączone. Możesz tworzyć pokoje lub dołączać kodem.', false);
      const data = await api('/rooms');
      rooms = Array.isArray(data.rooms) ? data.rooms : [];
      renderRoomList();
      if (activeRoom) {
        const updated = rooms.find(room => room.id === activeRoom.id);
        if (updated) {
          activeRoom = updated;
          $('sharedActiveMeta').textContent = (updated.member_count || 1) + ' uczestników · kod: ' + updated.invite_code;
        } else {
          activeRoom = null;
          $('sharedActiveRoom').classList.add('shared-hidden');
          $('sharedEmpty').classList.remove('shared-hidden');
          if (pollTimer) clearInterval(pollTimer);
          pollTimer = null;
        }
      }
      if (!activeRoom && rooms.length) showRoom(rooms[0]);
    } catch (error) {
      $('sharedAuthHint').textContent = error.message || 'Nie udało się pobrać pokoi.';
    }
  }
  async function loadMessages() {
    if (!activeRoom || !overlay.classList.contains('open') || loading) return;
    loading = true;
    const container = $('sharedMessages');
    const nearBottom = container.scrollHeight - container.scrollTop - container.clientHeight < 70;
    try {
      const data = await api('/rooms/' + encodeURIComponent(activeRoom.id) + '/messages');
      const messages = Array.isArray(data.messages) ? data.messages : [];
      container.replaceChildren();
      const me = currentUser();
      if (!messages.length) {
        const empty = document.createElement('div');
        empty.className = 'shared-empty';
        empty.textContent = 'To początek rozmowy. Napisz pierwszą wiadomość!';
        container.append(empty);
      }
      messages.forEach(message => {
        const item = document.createElement('article');
        item.className = 'shared-message' + (message.role === 'assistant' ? ' bot' : '') + (me && message.user_id === me.id ? ' mine' : '');
        const head = document.createElement('div');
        head.className = 'shared-message-head';
        head.textContent = message.role === 'assistant' ? '✦ KOSMITAAI' : (message.display_name || 'Użytkownik');
        const body = document.createElement('div');
        body.className = 'shared-message-body';
        body.textContent = message.content;
        const time = document.createElement('div');
        time.className = 'shared-message-time';
        time.textContent = formatTime(message.created_at);
        item.append(head, body, time);
        container.append(item);
      });
      if (nearBottom) container.scrollTop = container.scrollHeight;
    } catch (error) {
      setStatus(error.message || 'Nie udało się odświeżyć wiadomości.');
    } finally {
      loading = false;
    }
  }

  async function createRoom(event) {
    event.preventDefault();
    const name = $('sharedRoomName').value.trim();
    if (!name) return;
    const button = event.submitter || $('sharedCreateForm').querySelector('button');
    button.disabled = true;
    try {
      const data = await api('/rooms', { method: 'POST', body: JSON.stringify({ title: name }) });
      $('sharedRoomName').value = '';
      await loadRooms();
      const room = rooms.find(item => item.id === data.room.id) || data.room;
      showRoom(room);
      setStatus('Pokój utworzony. Udostępnij kod zaproszenia!');
    } catch (error) { setStatus(error.message || 'Nie udało się utworzyć pokoju.'); }
    finally { button.disabled = false; }
  }
  async function joinRoom(event) {
    event.preventDefault();
    const inviteCode = $('sharedInviteInput').value.trim().toUpperCase();
    if (!inviteCode) return;
    const button = event.submitter || $('sharedJoinForm').querySelector('button');
    button.disabled = true;
    try {
      const data = await api('/rooms/join', { method: 'POST', body: JSON.stringify({ inviteCode }) });
      $('sharedInviteInput').value = '';
      await loadRooms();
      const room = rooms.find(item => item.id === data.room.id) || data.room;
      showRoom(room);
      setStatus('Dołączono do pokoju!');
    } catch (error) { setStatus(error.message || 'Nie udało się dołączyć.'); }
    finally { button.disabled = false; }
  }
  async function sendMessage(event) {
    event.preventDefault();
    if (!activeRoom) return;
    const input = $('sharedMessageInput');
    const content = input.value.trim();
    if (!content) return;
    const button = $('sharedSend');
    button.disabled = true;
    try {
      await api('/rooms/' + encodeURIComponent(activeRoom.id) + '/messages', { method: 'POST', body: JSON.stringify({ content }) });
      input.value = '';
      await loadMessages();
      setStatus('Wiadomość wysłana.');
    } catch (error) { setStatus(error.message || 'Nie udało się wysłać wiadomości.'); }
    finally { button.disabled = false; input.focus(); }
  }
  async function askAI() {
    if (!activeRoom) return;
    $('sharedAskAI').disabled = true;
    setStatus('KosmitaAI czyta wspólną rozmowę i przygotowuje odpowiedź…');
    try {
      await api('/rooms/' + encodeURIComponent(activeRoom.id) + '/ask', { method: 'POST', body: JSON.stringify({}) });
      await loadMessages();
      setStatus('KosmitaAI odpowiedział wszystkim.');
    } catch (error) { setStatus(error.message || 'KosmitaAI nie mógł teraz odpowiedzieć.'); }
    finally { $('sharedAskAI').disabled = false; }
  }
  async function copyInvite() {
    if (!activeRoom) return;
    const value = 'Dołącz do mojego pokoju KosmitaAI! Kod zaproszenia: ' + activeRoom.invite_code;
    try {
      if (navigator.clipboard && window.isSecureContext) await navigator.clipboard.writeText(value);
      else window.prompt('Skopiuj i wyślij znajomemu:', value);
      setStatus('Kod zaproszenia gotowy do udostępnienia.');
    } catch (_) { window.prompt('Skopiuj i wyślij znajomemu:', value); }
  }
  function open() {
    overlay.classList.add('open');
    document.querySelectorAll('.nav-item').forEach(item => item.classList.remove('active'));
    nav.classList.add('active');
    loadRooms();
    if (!token()) setStatus('Zaloguj się przez konto Google lub Snapchat.');
    else setStatus('');
  }
  function close() {
    overlay.classList.remove('open');
    nav.classList.remove('active');
    $('assistantNav')?.classList.add('active');
    if (pollTimer) clearInterval(pollTimer);
    pollTimer = null;
  }

  nav.addEventListener('click', open);
  $('sharedClose').addEventListener('click', close);
  overlay.addEventListener('click', event => { if (event.target === overlay) close(); });
  $('sharedCreateForm').addEventListener('submit', createRoom);
  $('sharedJoinForm').addEventListener('submit', joinRoom);
  $('sharedMessageForm').addEventListener('submit', sendMessage);
  $('sharedAskAI').addEventListener('click', askAI);
  $('sharedCopyInvite').addEventListener('click', copyInvite);
  $('sharedMessageInput').addEventListener('keydown', event => {
    if (event.key === 'Enter' && !event.shiftKey) { event.preventDefault(); $('sharedMessageForm').requestSubmit(); }
  });
  window.addEventListener('kosmita-auth-changed', () => { if (overlay.classList.contains('open')) loadRooms(); });
})();