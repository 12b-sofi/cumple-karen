(function () {
  const C = window.CONFIG || {};
  const LLAVE = 'cuaderno_sesion';
  let sesion = localStorage.getItem(LLAVE) || '';
  let abrir, puerta = new Promise(r => { abrir = r; });
  if (sesion) abrir();

  function pedirEntrada() {
    sesion = ''; localStorage.removeItem(LLAVE); localStorage.removeItem('cuaderno_rapido');
    puerta = new Promise(r => { abrir = r; });
    document.documentElement.classList.add('sin-sesion');
  }
  if (!sesion) document.documentElement.classList.add('sin-sesion');

  async function post(cuerpo, keepalive) {
    const res = await fetch(C.API_URL, {
      method: 'POST', redirect: 'follow', keepalive: !!keepalive,
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify(cuerpo),
    });
    return res.json();
  }

  async function llamar(fn, args) {
    for (let intento = 0; intento < 3; intento++) {
      await puerta;
      const j = await post({ fn, args, sesion });
      if (j.ok) return j.r;
      if (j.error === 'sesion') { pedirEntrada(); continue; }
      throw new Error(j.error || 'Error');
    }
    throw new Error('No se pudo entrar');
  }

  function corredor(ok, ko) {
    return new Proxy({}, {
      get(_, nombre) {
        if (nombre === 'withSuccessHandler') return f => corredor(f, ko);
        if (nombre === 'withFailureHandler') return f => corredor(ok, f);
        return (...args) => {
          llamar(nombre, args).then(r => ok && ok(r)).catch(e => ko && ko(e));
        };
      },
    });
  }

  const SCRIPT = {
    get run() { return corredor(); },
    history: { replace(_, p) { try { history.replaceState(null, '', '?' + new URLSearchParams(p || {}).toString()); } catch (e) {} } },
    url: { getLocation(cb) { cb({ parameter: Object.fromEntries(new URLSearchParams(location.search)) }); } },
  };
  window.google = window.google || {};
  window.google.script = SCRIPT;

  window.enviarAlCerrar = (fn, args) => { if (sesion) post({ fn, args, sesion }, true).catch(() => {}); };

  async function alEntrar(resp) {
    const msj = document.getElementById('entrar-msj');
    msj.textContent = 'Entrando…';
    try {
      const j = await post({ fn: 'entrar', credencial: resp.credential });
      if (!j.ok) { msj.textContent = j.error || 'No se pudo entrar'; return; }
      sesion = j.sesion; localStorage.setItem(LLAVE, sesion);
      document.documentElement.classList.remove('sin-sesion');
      msj.textContent = '';
      abrir();
    } catch (e) { msj.textContent = 'No hay conexión, intenta de nuevo'; }
  }
  window.iniciarGoogle = function () {
    if (!window.google.script) window.google.script = SCRIPT;
    google.accounts.id.initialize({ client_id: C.CLIENT_ID, callback: alEntrar, auto_select: true, ux_mode: 'popup' });
    google.accounts.id.renderButton(document.getElementById('btn-google'), { theme: 'outline', size: 'large', shape: 'pill', text: 'signin_with', locale: 'es' });
  };
  window.salirCuaderno = function () {
    const s = sesion; pedirEntrada();
    if (s) post({ fn: 'salir', sesion: s }).catch(() => {});
    try { google.accounts.id.disableAutoSelect(); } catch (e) {}
  };
})();
