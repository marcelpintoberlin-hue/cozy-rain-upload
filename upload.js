'use strict';
// Owner-only page. The access token lives in this function's memory and is never shown, stored or sent anywhere except Google.
(() => {
  const CHANNEL = 'UCBycR8gJzBIWs48JScYupXg', API = 'https://www.googleapis.com';
  const SCOPES = ['https://www.googleapis.com/auth/youtube.readonly', 'https://www.googleapis.com/auth/youtube.upload'];
  const C = CONFIG, $ = i => document.getElementById(i), say = t => { $('st').textContent = t; };
  const b64 = b => btoa(String.fromCharCode(...new Uint8Array(b))), un = s => Uint8Array.from(atob(s), c => c.charCodeAt(0));
  let used = false, saved = false;
  const ask = cb => {
    const c = google.accounts.oauth2.initTokenClient({
      client_id: C.clientId, scope: SCOPES.join(' '), include_granted_scopes: false, prompt: 'select_account',
      callback: r => r.error ? say('Não autorizado. Nada foi enviado.') : cb(r).catch(() => say('PARADO: o Google não aceitou o pedido. Nada foi enviado.')),
      error_callback: () => say('Janela fechada. Nada foi enviado.')
    });
    c.requestAccessToken();
  };
  const revoke = t => new Promise(ok => google.accounts.oauth2.revoke(t, r => ok(!r || r.successful !== false)));
  const rightChannel = async t => {
    const r = await fetch(API + '/youtube/v3/channels?part=id&mine=true', { headers: { Authorization: 'Bearer ' + t }, cache: 'no-store' });
    if (!r.ok) throw 0;
    const i = (await r.json()).items || [];
    return i.length === 1 && i[0].id === CHANNEL;
  };
  const seal = async text => {
    const pub = await crypto.subtle.importKey('spki', un(C.cloudKey), { name: 'RSA-OAEP', hash: 'SHA-256' }, false, ['encrypt']);
    const k = await crypto.subtle.generateKey({ name: 'AES-GCM', length: 256 }, true, ['encrypt']), iv = crypto.getRandomValues(new Uint8Array(12));
    const c = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, k, new TextEncoder().encode(text));
    const w = await crypto.subtle.encrypt({ name: 'RSA-OAEP' }, pub, await crypto.subtle.exportKey('raw', k));
    return JSON.stringify({ k: b64(w), iv: b64(iv), c: b64(c) });
  };
  const prepare = async r => {
    const t = r.access_token, got = (r.scope || '').split(' ').filter(Boolean).sort().join(' ');
    if (got !== SCOPES.join(' ')) { await revoke(t); return say('PARADO: as permissões não são exatamente as duas previstas. Acesso revogado.'); }
    if (!await rightChannel(t)) { await revoke(t); return say('PARADO: o canal escolhido não é o Cozy Rain Window. Acesso revogado.'); }
    if (used) return say('Este pedido já foi preparado nesta página.');
    if (C.video.status.privacyStatus !== 'private') return say('PARADO: o envio precisa ser privado.');
    used = true; $('go').disabled = true;
    const s = await fetch(API + '/upload/youtube/v3/videos?uploadType=resumable&part=snippet,status&notifySubscribers=false', {
      method: 'POST', cache: 'no-store', body: JSON.stringify(C.video),
      headers: { Authorization: 'Bearer ' + t, 'Content-Type': 'application/json; charset=UTF-8', 'X-Upload-Content-Length': String(C.bytes), 'X-Upload-Content-Type': 'video/mp4' }
    });
    const u = s.headers.get('Location');
    if (!s.ok || !u || !u.startsWith(API + '/upload/youtube/v3/videos?')) throw 0;
    $('ou').value = await seal(JSON.stringify({ session: u, bytes: C.bytes, made: Date.now() }));
    $('dl').disabled = false;
    say('PRONTO: canal conferido e pedido de envio privado preparado. Clique em "Baixar pedido cifrado" e salve em D:\\1 - Cozy Rain.');
  };
  addEventListener('DOMContentLoaded', async () => {
    $('ti').textContent = C.video.snippet.title;
    $('di').textContent = [...new Uint8Array(await crypto.subtle.digest('SHA-256', un(C.cloudKey)))].slice(0, 8).map(x => x.toString(16).padStart(2, '0')).join('');
    $('go').onclick = () => { say('Aguardando a janela do Google...'); ask(prepare); };
    $('dl').onclick = () => {
      // Only the sealed envelope is written, straight from this page to the owner's disk.
      const u = URL.createObjectURL(new Blob([$('ou').value], { type: 'text/plain' })), a = document.createElement('a');
      a.href = u; a.download = 'pedido.txt'; a.click(); setTimeout(() => URL.revokeObjectURL(u), 1000); saved = true;
      say('Baixado: pedido.txt. Se não foi para D:\\1 - Cozy Rain, mova o arquivo para lá.');
    };
    addEventListener('beforeunload', e => { if (used && !saved) e.preventDefault(); });
    $('rv').onclick = () => { say('Aguardando a janela do Google...'); ask(async r => say(await revoke(r.access_token) ? 'Acesso revogado no Google.' : 'Não confirmado. Revogue em myaccount.google.com/permissions.')); };
  });
})();
