const DIAS_SESION = 30;

const PERMITIDAS = [
  'getTodo', 'agregarPendiente', 'marcarPendiente', 'borrarPendiente', 'limpiarPendientesHechos',
  'getEventos', 'crearEvento', 'editarEvento', 'moverEvento', 'borrarEvento',
  'guardarRegistro', 'borrarRegistro', 'agregarNino',
  'guardarEntrada', 'borrarEntrada', 'getFoto',
  'agregarWish', 'editarWish', 'borrarWish',
  'buscarCanciones', 'guardarCancion',
];

function doPost(e) {
  let pedido = {};
  try { pedido = JSON.parse(e.postData.contents); } catch (x) { return json_({ ok: false, error: 'Pedido inválido' }); }
  try {
    if (pedido.fn === 'entrar') return json_(entrar_(pedido.credencial));
    const email = sesionValida_(pedido.sesion);
    if (!email) return json_({ ok: false, error: 'sesion' });
    if (pedido.fn === 'salir') { cerrarSesion_(pedido.sesion); return json_({ ok: true }); }
    if (PERMITIDAS.indexOf(pedido.fn) < 0) return json_({ ok: false, error: 'Función no permitida' });
    const r = globalThis[pedido.fn].apply(null, pedido.args || []);
    return json_({ ok: true, r: r === undefined ? null : r });
  } catch (err) {
    return json_({ ok: false, error: String(err && err.message || err) });
  }
}

function entrar_(credencial) {
  const props = PropertiesService.getScriptProperties();
  const clientId = props.getProperty('CLIENT_ID');
  const permitidos = String(props.getProperty('PERMITIDOS') || '').toLowerCase().split(',').map(s => s.trim()).filter(Boolean);
  if (!credencial || !clientId || !permitidos.length) return { ok: false, error: 'Falta configurar CLIENT_ID o PERMITIDOS' };

  const res = UrlFetchApp.fetch('https://oauth2.googleapis.com/tokeninfo?id_token=' + encodeURIComponent(credencial), { muteHttpExceptions: true });
  if (res.getResponseCode() !== 200) return { ok: false, error: 'No se pudo comprobar la cuenta' };
  const t = JSON.parse(res.getContentText());
  const email = String(t.email || '').toLowerCase();
  const verificado = t.email_verified === true || t.email_verified === 'true';
  const emisor = t.iss === 'accounts.google.com' || t.iss === 'https://accounts.google.com';
  if (t.aud !== clientId || !emisor || !verificado || Number(t.exp) * 1000 < Date.now()) return { ok: false, error: 'Cuenta no válida' };
  if (permitidos.indexOf(email) < 0) return { ok: false, error: 'Esta cuenta no tiene acceso' };

  limpiarSesiones_();
  const sesion = Utilities.getUuid() + Utilities.getUuid().replace(/-/g, '');
  props.setProperty('ses_' + huella_(sesion), JSON.stringify({ email: email, vence: Date.now() + DIAS_SESION * 864e5 }));
  return { ok: true, sesion: sesion, email: email };
}

function sesionValida_(sesion) {
  if (!sesion || String(sesion).length < 40) return null;
  const clave = 'ses_' + huella_(sesion);
  const cache = CacheService.getScriptCache();
  let dato = cache.get(clave);
  if (!dato) {
    dato = PropertiesService.getScriptProperties().getProperty(clave);
    if (!dato) return null;
    cache.put(clave, dato, 600);
  }
  const s = JSON.parse(dato);
  if (s.vence < Date.now()) { cerrarSesion_(sesion); return null; }
  return s.email;
}

function cerrarSesion_(sesion) {
  const clave = 'ses_' + huella_(sesion);
  PropertiesService.getScriptProperties().deleteProperty(clave);
  CacheService.getScriptCache().remove(clave);
}

function limpiarSesiones_() {
  const props = PropertiesService.getScriptProperties();
  const todas = props.getProperties();
  Object.keys(todas).forEach(k => {
    if (k.indexOf('ses_') !== 0) return;
    try { if (JSON.parse(todas[k]).vence < Date.now()) props.deleteProperty(k); } catch (e) { props.deleteProperty(k); }
  });
}

function cerrarTodasLasSesiones() {
  const props = PropertiesService.getScriptProperties();
  Object.keys(props.getProperties()).forEach(k => { if (k.indexOf('ses_') === 0) props.deleteProperty(k); });
  Logger.log('Listo: hay que volver a entrar en todos los aparatos.');
}

function huella_(s) {
  return Utilities.base64EncodeWebSafe(Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, String(s))).slice(0, 40);
}

function json_(o) {
  return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON);
}

function autorizar() {
  ss_().getName();
  CalendarApp.getDefaultCalendar();
  carpetaFotos_();
  UrlFetchApp.fetch('https://oauth2.googleapis.com/tokeninfo?id_token=x', { muteHttpExceptions: true });
  Logger.log('Listo. Planilla: ' + ss_().getName());
}
