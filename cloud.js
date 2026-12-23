// Conta Google e sincronização. Sem bibliotecas externas: fala direto com o Google por HTTPS.
const Cloud = (() => {
  const C = CONFIG, P = 'habitos.', L = Logic, enabled = !!(C.clientId && C.apiKey && C.projectId);
  const get = k => { try { return JSON.parse(localStorage.getItem(P + k)) } catch { return null } };
  const put = (k, v) => { try { v == null ? localStorage.removeItem(P + k) : localStorage.setItem(P + k, JSON.stringify(v)) } catch {} };
  const rnd = () => [...crypto.getRandomValues(new Uint8Array(32))].map(b => b.toString(16).padStart(2, '0')).join('');
  const sha = async t => [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(t)))].map(b => b.toString(16).padStart(2, '0')).join('');
  const NAME = `projects/${C.projectId}/databases/(default)/documents`, ROOT = 'https://firestore.googleapis.com/v1/' + NAME, doc = uid => `${ROOT}/usuarios/${uid}`;
  let host, given = '', idToken = null, exp = 0, status = '', busy = null, again = false, timer = 0;
  const set = s => { status = s; host?.onStatus() };
  class Expired extends Error {}

  async function call(url, opt) {
    const r = await fetch(url, { ...opt, cache: 'no-store', signal: AbortSignal.timeout(20000) });
    return { status: r.status, ok: r.ok, body: await r.json().catch(() => ({})) };
  }
  const post = (url, o) => call(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(o) });

  // ---------- login: vai ao Google na própria janela e volta com um comprovante assinado ----------
  async function login() {
    const raw = rnd(), state = rnd(); put('login', { raw, state, at: Date.now() });
    location.assign('https://accounts.google.com/o/oauth2/v2/auth?' + new URLSearchParams({ client_id: C.clientId, redirect_uri: new URL('./', location.href).href,
      response_type: 'id_token', scope: 'openid email profile', state, nonce: await sha(raw), prompt: 'select_account' }));
  }
  // Volta do Google. Devolve null (não era uma volta), 'ok' ou o motivo da falha.
  async function finish() {
    const h = new URLSearchParams(location.hash.slice(1)); if (!h.has('id_token') && !h.has('error')) return null;
    history.replaceState(null, '', location.pathname); // tira o comprovante do endereço na hora
    const p = get('login'); put('login', null);
    if (!p || h.get('state') !== p.state || Date.now() - p.at > 6e5) return 'O login expirou. Tente de novo.';
    if (h.has('error')) return 'Login cancelado.';
    const jwt = h.get('id_token'), nonce = await sha(p.raw); let c;
    try { c = JSON.parse(new TextDecoder().decode(Uint8Array.from(atob(jwt.split('.')[1].replace(/-/g, '+').replace(/_/g, '/')), x => x.charCodeAt(0)))) } catch { return 'Resposta inválida do Google.' }
    if (c.nonce !== nonce || c.aud !== C.clientId) return 'Resposta inválida do Google.';
    try {
      const swap = n => post('https://identitytoolkit.googleapis.com/v1/accounts:signInWithIdp?key=' + encodeURIComponent(C.apiKey), {
        postBody: new URLSearchParams({ id_token: jwt, providerId: 'google.com', nonce: n }).toString(), requestUri: 'http://localhost', /* mesmo valor que o SDK oficial usa neste tipo de login */ returnSecureToken: true });
      let r = await swap(p.raw); if (/NONCE/i.test(r.body.error?.message || '')) r = await swap(nonce);
      if (!r.ok) return /ADMIN_ONLY|DISABLED/.test(r.body.error?.message || '') ? 'Esta conta não tem acesso.' : 'O login falhou. Tente de novo.';
      const b = r.body; given = String(c.given_name || String(c.name || '').split(' ')[0]).trim().slice(0, 30); idToken = b.idToken; exp = Date.now() + (b.expiresIn - 60) * 1000;
      const owner = get('dono'); if (owner && owner !== b.localId) { put('base', null); put('nomeGoogle', null); host.reset() } // outra conta: não mistura os dados
      put('dono', b.localId); put('sessao', { uid: b.localId, email: b.email || '', refresh: b.refreshToken }); return 'ok';
    } catch { return 'Sem conexão. Tente de novo.' }
  }
  async function token() {
    if (idToken && Date.now() < exp) return idToken;
    const s = get('sessao'), r = await call('https://securetoken.googleapis.com/v1/token?key=' + encodeURIComponent(C.apiKey), { method: 'POST', body: new URLSearchParams({ grant_type: 'refresh_token', refresh_token: s.refresh }) });
    if (r.status === 400 || r.status === 401 || r.status === 403) throw new Expired();
    if (!r.ok) throw new Error('token ' + r.status);
    if (get('sessao')) put('sessao', { ...s, refresh: r.body.refresh_token }); exp = Date.now() + (r.body.expires_in - 60) * 1000;
    return idToken = r.body.id_token;
  }
  // Usa o primeiro nome da conta Google, sem passar por cima de um nome escolhido em Ajustes.
  // 'Thais' era o nome fixo das primeiras versões.
  function adoptName() {
    const s = host.get(), last = get('nomeGoogle'); if (!given) return;
    if (!s.name || s.name === last || (!last && s.name === 'Thais')) { host.set({ ...s, name: given }); later(300) }
    put('nomeGoogle', given); given = '';
  }
  function logout() { idToken = null; clearTimeout(timer); put('sessao', null); set('') }

  // ---------- sincronização ----------
  async function round() {
    const uid = get('sessao').uid;
    for (let i = 0; i < 5; i++) {
      const auth = { Authorization: 'Bearer ' + await token() }, r = await call(doc(uid), { headers: auth });
      if (r.status === 401 || r.status === 403) throw new Expired();
      if (!r.ok && r.status !== 404) throw new Error('leitura ' + r.status);
      const mine = host.get(), base = L.parse(JSON.stringify(get('base'))), theirs = r.ok ? L.parse(r.body.fields?.dados?.stringValue || '') : null;
      if (r.ok && !theirs) throw new Error('nuvem ilegível'); // nunca sobrescreve o que não entende
      if (!r.ok && base) { put('base', null); logout(); host.toast('Os dados da nuvem foram apagados. Os deste aparelho continuam aqui.'); return }
      const next = !theirs ? mine : base ? L.merge(base, mine, theirs) : L.pristine(mine) ? theirs : L.merge(null, mine, theirs);
      if (!theirs || L.canon(next) !== L.canon(theirs)) {
        // a gravação só vale se ninguém mudou o documento desde a leitura
        const w = await call(`${ROOT}:commit`, { method: 'POST', headers: { ...auth, 'Content-Type': 'application/json' }, body: JSON.stringify({ writes: [{
          update: { name: `${NAME}/usuarios/${uid}`, fields: { dados: { stringValue: L.canon(next) } } }, currentDocument: r.ok ? { updateTime: r.body.updateTime } : { exists: false } }] }) });
        if ([400, 404, 409].includes(w.status)) continue; // outro aparelho gravou antes: relê e junta
        if (!w.ok) throw w.status === 401 || w.status === 403 ? new Expired() : new Error('gravação ' + w.status);
      }
      if (get('sessao')?.uid !== uid) return; // saiu durante a espera
      const now = host.get(), merged = L.merge(mine, now, next); // o que foi tocado durante a espera
      put('base', next); host.set(merged); if (L.canon(merged) !== L.canon(next)) again = true; return;
    }
    throw new Error('conflito');
  }
  function sync() {
    if (!enabled || !get('sessao')) return Promise.resolve();
    if (busy) { again = true; return busy }
    clearTimeout(timer); again = false; set('Sincronizando');
    return busy = round().then(() => { if (get('sessao')) set('Sincronizado') }, e => {
      if (e instanceof Expired) { logout(); host.toast('Sua sessão terminou. Entre de novo em Ajustes.') } else set(navigator.onLine ? 'Não sincronizou, vou tentar de novo' : 'Sem internet, sincroniza depois');
    }).finally(() => { busy = null; if (again) later(300) });
  }
  function later(ms = 1500) { if (!enabled || !get('sessao')) return; clearTimeout(timer); timer = setTimeout(sync, ms) }
  async function erase() {
    const s = get('sessao'); await busy; const r = await call(doc(s.uid), { method: 'DELETE', headers: { Authorization: 'Bearer ' + await token() } });
    if (!r.ok) throw new Error('apagar ' + r.status); put('base', null); logout();
  }
  function start(h) {
    host = h; if (!enabled) return;
    document.addEventListener('visibilitychange', () => sync()); addEventListener('online', () => sync());
    setInterval(() => { if (!document.hidden) sync() }, 60000); sync().then(adoptName);
  }
  return { enabled, login, finish, logout, erase, sync, later, start, user: () => enabled ? get('sessao') : null, status: () => status, bind: h => { host = h } };
})();
