const HOJAS = {
  Pendientes: ['id', 'texto', 'hecho', 'creado'],
  Ninos: ['nombre'],
  Registro: ['id', 'fecha', 'hora', 'ninos', 'texto', 'origen', 'creado'],
  Diario: ['id', 'fecha', 'titulo', 'texto', 'fotoId', 'creado'],
  Wishlist: ['id', 'url', 'titulo', 'imagen', 'precio', 'tienda', 'creado'],
};

const COLORES = {
  '1': '#7986CB', '2': '#33B679', '3': '#8E24AA', '4': '#E67C73', '5': '#F6BF26', '6': '#F4511E',
  '7': '#039BE5', '8': '#616161', '9': '#3F51B5', '10': '#0B8043', '11': '#D50000',
};

function doGet() {
  let t;
  try { t = HtmlService.createTemplateFromFile('Index'); }
  catch (e) { return ContentService.createTextOutput('API de Karencita funcionando'); }
  let datos = 'null';
  try { datos = JSON.stringify(getTodo()).replace(/</g, '\\u003c'); } catch (e) {}
  t.datos = datos;
  return t.evaluate()
    .setTitle('Karencita')
    .addMetaTag('viewport', 'width=device-width, initial-scale=1, viewport-fit=cover')
    .addMetaTag('apple-mobile-web-app-capable', 'yes');
}

function configurar() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  PropertiesService.getScriptProperties().setProperty('SHEET_ID', ss.getId());
  Object.keys(HOJAS).forEach(hoja_);
  CalendarApp.getDefaultCalendar();
  carpetaFotos_();
  Logger.log('Listo. ID de la planilla: ' + ss.getId());
}

let SS_ = null, TZ_ = null;
function ss_() {
  if (SS_) return SS_;
  try { SS_ = SpreadsheetApp.getActiveSpreadsheet(); } catch (e) {}
  if (!SS_) SS_ = SpreadsheetApp.openById(PropertiesService.getScriptProperties().getProperty('SHEET_ID'));
  return SS_;
}

function tz_() {
  if (!TZ_) TZ_ = ss_().getSpreadsheetTimeZone() || Session.getScriptTimeZone();
  return TZ_;
}

function hoja_(nombre) {
  const ss = ss_();
  let sh = ss.getSheetByName(nombre);
  if (!sh) {
    sh = ss.insertSheet(nombre);
    sh.appendRow(HOJAS[nombre]);
    sh.setFrozenRows(1);
    sh.getRange(1, 1, 1, HOJAS[nombre].length).setFontWeight('bold').setBackground('#F7E3EA');
  }
  return sh;
}

function valor_(k, v, tz) {
  if (v instanceof Date) {
    if (k === 'fecha') return Utilities.formatDate(v, tz, 'yyyy-MM-dd');
    if (k === 'hora') return Utilities.formatDate(v, tz, 'HH:mm');
    return v.toISOString();
  }
  if (k === 'hecho') return v === true || v === 'TRUE' || v === 'true';
  return v === null || v === undefined ? '' : String(v);
}

function filas_(nombre) {
  const sh = hoja_(nombre);
  const datos = sh.getDataRange().getValues();
  const cab = datos.shift();
  const tz = tz_();
  return datos
    .filter(r => r.some(c => c !== ''))
    .map(r => {
      const o = {};
      cab.forEach((k, j) => { o[k] = valor_(k, r[j], tz); });
      return o;
    });
}

function nuevoId_() {
  return Utilities.getUuid().slice(0, 8);
}

function filaPorId_(nombre, id) {
  const sh = hoja_(nombre);
  const ids = sh.getRange(1, 1, sh.getLastRow(), 1).getValues();
  for (let i = 1; i < ids.length; i++) if (String(ids[i][0]) === String(id)) return { sh, fila: i + 1 };
  throw new Error('No encontré ese elemento (' + id + ')');
}

function escribir_(nombre, obj) {
  const cab = HOJAS[nombre];
  const fila = cab.map(k => {
    const v = obj[k];
    if (v === undefined || v === null) return '';
    if (typeof v === 'string' && v !== '') return "'" + v;
    return v;
  });
  if (obj.id && obj._existe) {
    const { sh, fila: f } = filaPorId_(nombre, obj.id);
    sh.getRange(f, 1, 1, cab.length).setValues([fila]);
  } else {
    hoja_(nombre).appendRow(fila);
  }
}

function borrar_(nombre, id) {
  const { sh, fila } = filaPorId_(nombre, id);
  sh.deleteRow(fila);
}

function getTodo() {
  let cancion = null;
  try { cancion = JSON.parse(PropertiesService.getUserProperties().getProperty('cancion') || 'null'); } catch (e) {}
  return {
    pendientes: filas_('Pendientes'),
    ninos: filas_('Ninos').map(n => n.nombre).filter(Boolean),
    registro: filas_('Registro'),
    diario: filas_('Diario'),
    wishlist: filas_('Wishlist'),
    cancion: cancion,
    spotify: !!PropertiesService.getScriptProperties().getProperty('SPOTIFY_ID'),
  };
}

function agregarPendiente(texto) {
  escribir_('Pendientes', { id: nuevoId_(), texto: String(texto).trim(), hecho: false, creado: new Date().toISOString() });
  return filas_('Pendientes');
}

function marcarPendiente(id, hecho) {
  const { sh, fila } = filaPorId_('Pendientes', id);
  sh.getRange(fila, 3).setValue(!!hecho);
  return filas_('Pendientes');
}

function borrarPendiente(id) {
  borrar_('Pendientes', id);
  return filas_('Pendientes');
}

function limpiarPendientesHechos() {
  const sh = hoja_('Pendientes');
  const v = sh.getDataRange().getValues();
  for (let i = v.length - 1; i >= 1; i--) if (v[i][2] === true || v[i][2] === 'TRUE') sh.deleteRow(i + 1);
  return filas_('Pendientes');
}

function calendarios_() {
  const cache = CacheService.getUserCache();
  let lista = null;
  try { lista = JSON.parse(cache.get('calendarios') || 'null'); } catch (e) {}
  if (!lista) {
    lista = CalendarApp.getAllCalendars().filter(c => {
      try { return c.isSelected() && !c.isHidden(); } catch (e) { return true; }
    }).map(c => {
      let color = '#C25B7E', propio = false;
      try { color = c.getColor(); } catch (e) {}
      try { propio = c.isOwnedByMe(); } catch (e) {}
      return { id: c.getId(), color: color, propio: propio };
    });
    cache.put('calendarios', JSON.stringify(lista), 21600);
  }
  return lista;
}

function getEventos(desdeISO, hastaISO) {
  const desde = new Date(desdeISO), hasta = new Date(hastaISO);
  const out = [];
  calendarios_().forEach(info => {
    const c = CalendarApp.getCalendarById(info.id);
    if (!c) return;
    c.getEvents(desde, hasta).forEach(e => {
      out.push({
        id: e.getId(),
        cal: info.id,
        titulo: e.getTitle() || '(sin título)',
        inicio: e.getStartTime().toISOString(),
        fin: e.getEndTime().toISOString(),
        todoDia: e.isAllDayEvent(),
        lugar: e.getLocation() || '',
        color: COLORES[e.getColor()] || info.color,
        editable: info.propio,
      });
    });
  });
  return out;
}

function buscarEvento_(calId, id, inicioISO) {
  const cal = CalendarApp.getCalendarById(calId) || CalendarApp.getDefaultCalendar();
  const ini = new Date(inicioISO);
  const lista = cal.getEvents(new Date(ini.getTime() - 60000), new Date(ini.getTime() + 36 * 3600000));
  const ev = lista.find(e => e.getId() === id && Math.abs(e.getStartTime().getTime() - ini.getTime()) < 60000)
    || lista.find(e => e.getId() === id)
    || cal.getEventById(id);
  if (!ev) throw new Error('No encontré el evento');
  return ev;
}

function aplicarHorario_(ev, d) {
  if (d.todoDia) {
    const ini = soloFecha_(d.inicio);
    const fin = soloFecha_(d.fin || d.inicio);
    if (fin.getTime() > ini.getTime()) ev.setAllDayDates(ini, fin); else ev.setAllDayDate(ini);
  } else {
    ev.setTime(new Date(d.inicio), new Date(d.fin));
  }
}

function soloFecha_(iso) {
  const p = String(iso).slice(0, 10).split('-').map(Number);
  return new Date(p[0], p[1] - 1, p[2]);
}

function crearEvento(d) {
  const cal = CalendarApp.getDefaultCalendar();
  const opciones = d.lugar ? { location: d.lugar } : {};
  if (d.todoDia) {
    const ini = soloFecha_(d.inicio), fin = soloFecha_(d.fin || d.inicio);
    if (fin.getTime() > ini.getTime()) cal.createAllDayEvent(d.titulo, ini, fin, opciones);
    else cal.createAllDayEvent(d.titulo, ini, opciones);
  } else {
    cal.createEvent(d.titulo, new Date(d.inicio), new Date(d.fin), opciones);
  }
  return true;
}

function editarEvento(d) {
  const ev = buscarEvento_(d.cal, d.id, d.inicioOriginal);
  if (d.titulo !== undefined) ev.setTitle(d.titulo);
  if (d.lugar !== undefined) ev.setLocation(d.lugar);
  if (d.inicio) aplicarHorario_(ev, d);
  return true;
}

function moverEvento(d) {
  const ev = buscarEvento_(d.cal, d.id, d.inicioOriginal);
  aplicarHorario_(ev, d);
  return true;
}

function borrarEvento(d) {
  buscarEvento_(d.cal, d.id, d.inicioOriginal).deleteEvent();
  return true;
}

function norm_(s) {
  return String(s).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
}

function detectarNinos_(texto, ninos) {
  const t = ' ' + norm_(texto).replace(/[^a-z0-9]+/g, ' ') + ' ';
  return ninos.filter(n => n && t.indexOf(' ' + norm_(n).replace(/[^a-z0-9]+/g, ' ').trim() + ' ') >= 0);
}

function guardarRegistro(d) {
  const ahora = new Date();
  const tz = tz_();
  const ninosLista = filas_('Ninos').map(n => n.nombre).filter(Boolean);
  const ninos = d.ninos && d.ninos.length ? d.ninos : detectarNinos_(d.texto, ninosLista);
  const obj = {
    id: d.id || nuevoId_(),
    _existe: !!d.id,
    fecha: d.fecha || Utilities.formatDate(ahora, tz, 'yyyy-MM-dd'),
    hora: d.hora || Utilities.formatDate(ahora, tz, 'HH:mm'),
    ninos: ninos.join(', '),
    texto: String(d.texto || '').trim(),
    origen: d.origen || 'página',
    creado: d.creado || ahora.toISOString(),
  };
  escribir_('Registro', obj);
  return filas_('Registro');
}

function borrarRegistro(id) {
  borrar_('Registro', id);
  return filas_('Registro');
}

function agregarNino(nombre) {
  nombre = String(nombre).trim();
  if (nombre && filas_('Ninos').every(n => norm_(n.nombre) !== norm_(nombre))) hoja_('Ninos').appendRow([nombre]);
  return filas_('Ninos').map(n => n.nombre).filter(Boolean);
}

function carpetaFotos_() {
  const props = PropertiesService.getScriptProperties();
  const id = props.getProperty('CARPETA_FOTOS');
  if (id) { try { return DriveApp.getFolderById(id); } catch (e) {} }
  const carpeta = DriveApp.createFolder('Fotos del diario de Karen');
  props.setProperty('CARPETA_FOTOS', carpeta.getId());
  return carpeta;
}

function guardarEntrada(d) {
  let fotoId = d.fotoId || '';
  if (d.fotoBase64) {
    const datos = d.fotoBase64.split(',')[1];
    const blob = Utilities.newBlob(Utilities.base64Decode(datos), 'image/jpeg', (d.fecha || 'foto') + '.jpg');
    fotoId = carpetaFotos_().createFile(blob).getId();
  }
  if (d.quitarFoto) fotoId = '';
  escribir_('Diario', {
    id: d.id || nuevoId_(),
    _existe: !!d.id,
    fecha: d.fecha,
    titulo: d.titulo || '',
    texto: d.texto || '',
    fotoId: fotoId,
    creado: d.creado || new Date().toISOString(),
  });
  return filas_('Diario');
}

function borrarEntrada(id) {
  borrar_('Diario', id);
  return filas_('Diario');
}

function getFoto(id) {
  const blob = DriveApp.getFileById(id).getBlob();
  return 'data:' + blob.getContentType() + ';base64,' + Utilities.base64Encode(blob.getBytes());
}

function leerProducto_(url) {
  const r = { titulo: '', imagen: '', precio: '', tienda: '' };
  const host = (String(url).match(/^https?:\/\/(?:www\.)?([^\/?#]+)/i) || [])[1] || '';
  r.tienda = host;
  try {
    const res = UrlFetchApp.fetch(url, {
      muteHttpExceptions: true,
      followRedirects: true,
      headers: {
        'User-Agent': 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Safari/605.1.15',
        'Accept-Language': 'es-CL,es;q=0.9',
      },
    });
    const html = res.getContentText();
    const meta = p => {
      const m = html.match(new RegExp('<meta[^>]+(?:property|name|itemprop)\\s*=\\s*["\']' + p + '["\'][^>]*>', 'i'));
      if (!m) return '';
      const c = m[0].match(/content\s*=\s*"([^"]*)"/i) || m[0].match(/content\s*=\s*'([^']*)'/i);
      return c ? decodificar_(c[1]).trim() : '';
    };
    r.titulo = meta('og:title') || meta('twitter:title') || decodificar_(((html.match(/<title[^>]*>([^<]*)/i) || [])[1] || '')).trim();
    r.imagen = meta('og:image') || meta('twitter:image') || meta('image');
    let precio = meta('product:price:amount') || meta('og:price:amount') || meta('price');
    if (!precio) {
      const m = html.match(/"(?:price|lowPrice)"\s*:\s*\[?\s*"?([\d.,]+)/);
      if (m) precio = m[1];
    }
    r.precio = formatearPrecio_(precio);
    r.tienda = meta('og:site_name') || host;
    if (r.imagen && r.imagen.indexOf('//') === 0) r.imagen = 'https:' + r.imagen;
  } catch (e) {}
  return r;
}

function decodificar_(s) {
  return String(s)
    .replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&#39;|&#x27;/g, "'")
    .replace(/&lt;/g, '<').replace(/&gt;/g, '>')
    .replace(/&#(\d+);/g, (m, n) => String.fromCharCode(+n));
}

function formatearPrecio_(p) {
  if (!p) return '';
  p = String(p).replace(/[^\d.,]/g, '');
  let n;
  if (/^\d{1,3}(\.\d{3})+$/.test(p)) n = Number(p.replace(/\./g, ''));
  else if (/^\d{1,3}(,\d{3})+$/.test(p)) n = Number(p.replace(/,/g, ''));
  else n = Number(p.replace(',', '.'));
  if (!isFinite(n) || n <= 0) return '';
  return '$' + String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, '.');
}

function agregarWish(url) {
  url = String(url).trim();
  if (!/^https?:\/\//i.test(url)) url = 'https://' + url;
  const p = leerProducto_(url);
  const item = { id: nuevoId_(), url: url, titulo: p.titulo, imagen: p.imagen, precio: p.precio, tienda: p.tienda, creado: new Date().toISOString() };
  escribir_('Wishlist', item);
  return { lista: filas_('Wishlist'), item: item };
}

function editarWish(d) {
  d._existe = true;
  d.precio = d.precio ? (formatearPrecio_(d.precio) || d.precio) : '';
  escribir_('Wishlist', d);
  return filas_('Wishlist');
}

function borrarWish(id) {
  borrar_('Wishlist', id);
  return filas_('Wishlist');
}

function spotifyToken_() {
  const cache = CacheService.getScriptCache();
  const guardado = cache.get('spotify_token');
  if (guardado) return guardado;
  const p = PropertiesService.getScriptProperties();
  const id = p.getProperty('SPOTIFY_ID'), secreto = p.getProperty('SPOTIFY_SECRET');
  if (!id || !secreto) throw new Error('Faltan las claves de Spotify en las propiedades del script');
  const res = UrlFetchApp.fetch('https://accounts.spotify.com/api/token', {
    method: 'post',
    payload: { grant_type: 'client_credentials' },
    headers: { Authorization: 'Basic ' + Utilities.base64Encode(id + ':' + secreto) },
    muteHttpExceptions: true,
  });
  const j = JSON.parse(res.getContentText());
  if (!j.access_token) throw new Error('Spotify no aceptó las claves: ' + (j.error_description || j.error || res.getResponseCode()));
  cache.put('spotify_token', j.access_token, Math.min(3000, (j.expires_in || 3600) - 60));
  return j.access_token;
}

function buscarCanciones(q) {
  const res = UrlFetchApp.fetch('https://api.spotify.com/v1/search?type=track&limit=10&market=CL&q=' + encodeURIComponent(q), {
    headers: { Authorization: 'Bearer ' + spotifyToken_() },
    muteHttpExceptions: true,
  });
  const j = JSON.parse(res.getContentText());
  if (j.error) throw new Error('Spotify: ' + j.error.message);
  return (j.tracks ? j.tracks.items : []).map(x => ({
    id: x.id,
    nombre: x.name,
    artista: x.artists.map(a => a.name).join(', '),
    dur: x.duration_ms,
    img: ((x.album.images || [])[2] || (x.album.images || [])[0] || {}).url || '',
  }));
}

function guardarCancion(c) {
  PropertiesService.getUserProperties().setProperty('cancion', JSON.stringify(c));
  return true;
}
