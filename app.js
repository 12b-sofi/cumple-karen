const $ = s => document.querySelector(s);
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const DIAS = ['Domingo', 'Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado'];
const DL = ['D', 'L', 'M', 'M', 'J', 'V', 'S'];
const MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
const cap = s => s.charAt(0).toUpperCase() + s.slice(1);
const HINI = 0, HFIN = 23;
const TONOS = ['#F3D3DE', '#FDE7C9', '#D8F0E3', '#E2E5F5'];

let cambios = 0, cambiosEv = 0, guardando = 0, guardandoEv = 0;
function api(fn, ...args) {
  const guarda = !/^(get|buscar)/.test(fn);
  if (guarda) { cambios++; guardando++; }
  const deEvento = guarda && /Evento$/.test(fn);
  if (deEvento) { cambiosEv++; guardandoEv++; }
  const fin = () => { if (guarda) guardando--; if (deEvento) guardandoEv--; };
  return new Promise((ok, ko) => {
    google.script.run
      .withSuccessHandler(r => { fin(); ok(r); })
      .withFailureHandler(e => { fin(); aviso('Error: ' + (e && e.message ? e.message : e)); ko(e); })[fn](...args);
  });
}

const hoy0 = () => { const d = new Date(); d.setHours(0, 0, 0, 0); return d; };
const ymd = d => d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
const deYmd = s => { const p = String(s).split('-').map(Number); return new Date(p[0], p[1] - 1, p[2]); };
const masDias = (d, n) => { const x = new Date(d); x.setDate(x.getDate() + n); return x; };
const lunes = d => { const x = new Date(d); x.setHours(0, 0, 0, 0); x.setDate(x.getDate() - ((x.getDay() + 6) % 7)); return x; };
const mismoDia = (a, b) => ymd(a) === ymd(b);
const hm = d => String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0');
const hmCorto = d => d.getHours() + ':' + String(d.getMinutes()).padStart(2, '0');
const fechaLarga = d => DIAS[d.getDay()] + ', ' + d.getDate() + ' de ' + MESES[d.getMonth()];
const conHora = (dia, hhmm) => { const [h, m] = hhmm.split(':').map(Number); const x = new Date(dia); x.setHours(h, m, 0, 0); return x; };
const esMovil = () => window.matchMedia('(max-width: 899px)').matches;

const S = {
  vista: 'agenda', modo: 'mes', fecha: hoy0(),
  eventos: [], ventana: null, cargandoEv: false, borrador: null,
  regModo: 'dia', regFecha: hoy0(), regMes: hoy0(), regNino: null, regFiltroMes: '', buscaNino: '',
  diarioSel: null, wishVista: 'grid',
  pendientes: [], ninos: [], registro: [], diario: [], wishlist: [], cancion: null, spotify: false,
  fotos: {}, resultados: [],
};

let tAviso;
function aviso(t) {
  let el = $('.toast');
  if (!el) { el = document.createElement('div'); el.className = 'toast'; document.body.appendChild(el); }
  el.textContent = t; el.style.display = 'block';
  clearTimeout(tAviso); tAviso = setTimeout(() => { el.style.display = 'none'; }, 3200);
}
function avisoDeshacer(texto, alDeshacer) {
  let el = $('.toast');
  if (!el) { el = document.createElement('div'); el.className = 'toast'; document.body.appendChild(el); }
  el.innerHTML = `${esc(texto)} <button class="deshacer">Deshacer</button>`;
  el.style.display = 'block';
  el.querySelector('.deshacer').onclick = () => { el.style.display = 'none'; alDeshacer(); };
  clearTimeout(tAviso); tAviso = setTimeout(() => { el.style.display = 'none'; }, 6000);
}
const porBorrar = new Map();
function borrarRegistroConDeshacer(id) {
  const r = S.registro.find(x => x.id === id);
  if (!r) return;
  S.registro = S.registro.filter(x => x.id !== id);
  render();
  const t = setTimeout(() => {
    porBorrar.delete(id);
    api('borrarRegistro', id).then(l => { S.registro = l.filter(x => !porBorrar.has(x.id)); render(); });
  }, 6000);
  porBorrar.set(id, t);
  avisoDeshacer('Registro borrado', () => {
    clearTimeout(porBorrar.get(id)); porBorrar.delete(id);
    S.registro.push(r); render();
  });
}
window.addEventListener('pagehide', () => { porBorrar.forEach((t, id) => { clearTimeout(t); if (window.enviarAlCerrar) enviarAlCerrar('borrarRegistro', [id]); else google.script.run.borrarRegistro(id); }); porBorrar.clear(); });

const ivy = (estilo) => `<img class="ivy" src="${IMG.hiedra}" alt="" style="${estilo}">`;
const hoja = `<img src="${IMG.hoja}" alt="" style="width:30px;height:38px;object-fit:contain;transform:rotate(18deg)">`;
const ICON = {
  mas: '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><path d="M12 5v14M5 12h14"/></svg>',
  check: '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M9 11l2 2 4-4"/><rect x="4" y="4" width="16" height="16" rx="4"/></svg>',
  cal: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3.5" y="5" width="17" height="15" rx="3"/><path d="M3.5 10h17M8 3v4M16 3v4"/></svg>',
  play: '<svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor"><path d="M8 5v14l11-7z"/></svg>',
};
function cabMovil(titulo, acciones) {
  return `<div class="cab-movil"><div class="t"><h1 class="titulo">${titulo}</h1>${hoja}</div><div class="acc">${acciones || ''}</div></div>`;
}
function tono(nombre) { let h = 0; for (const c of nombre) h = (h + c.charCodeAt(0)) % TONOS.length; return TONOS[h]; }
function fondoSuave(hex) {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex || ''); if (!m) return '#F7E3EA';
  const n = parseInt(m[1], 16), r = n >> 16, g = (n >> 8) & 255, b = n & 255;
  const mez = (c) => Math.round(c * 0.22 + 255 * 0.78);
  return `rgb(${mez(r)},${mez(g)},${mez(b)})`;
}

function render() {
  document.querySelectorAll('[data-ir]').forEach(b => b.classList.toggle('on', b.dataset.ir === S.vista));
  const main = $('#main');
  const fn = { agenda: vAgenda, registro: vRegistro, diario: vDiario, wishlist: vWishlist }[S.vista];
  main.innerHTML = fn();
  main.classList.toggle('cargando-datos', !!S.cargando);
  despues();
  guardarLugar();
  if (!S.cargando) try { localStorage.setItem('cuaderno_rapido', JSON.stringify({ pendientes: S.pendientes.filter(p => !String(p.id).startsWith('tmp')), wishlist: S.wishlist })); } catch (e) {}
}

function despues() {
  if (S.vista === 'agenda') {
    const sc = $('#scroll-grilla');
    if (sc) {
      if (S.scrollG == null) S.scrollG = (Math.max(7, Math.min(new Date().getHours() - 1, 15)) - HINI) * alto();
      sc.scrollTop = S.scrollG;
      sc.addEventListener('scroll', () => { S.scrollG = sc.scrollTop; }, { passive: true });
    }
    activarArrastre();
  }
  if (S.vista === 'diario') cargarFotos();
  animarEntrada();
}
const alto = () => parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--H')) || 48;

function diasVisibles() {
  if (S.modo === 'semana') {
    if (esMovil()) return [0, 1, 2].map(i => masDias(S.fecha, i));
    const l = lunes(S.fecha); return [0, 1, 2, 3, 4, 5, 6].map(i => masDias(l, i));
  }
  return [];
}
function rangoAgenda() {
  if (S.modo === 'mes') {
    const p = new Date(S.fecha.getFullYear(), S.fecha.getMonth(), 1);
    const ini = lunes(p); return [ini, masDias(ini, 42)];
  }
  const l = lunes(S.fecha);
  const d = diasVisibles();
  const ini = d[0] < l ? d[0] : l;
  const fin = masDias(d[d.length - 1], 1) > masDias(l, 7) ? masDias(d[d.length - 1], 1) : masDias(l, 7);
  return [ini, fin];
}
let pedidoEv = 0, mesPedido = '', evPendiente = false;
function cargarEventos(forzar) {
  const [a, b] = rangoAgenda();
  const f = S.fecha, mes = f.getFullYear() + '-' + f.getMonth();
  const dentro = !!S.ventana && a >= S.ventana[0] && b <= S.ventana[1];
  S.cargandoEv = !dentro;
  if (!forzar && mes === mesPedido) return;
  mesPedido = mes;
  const ventana = [lunes(new Date(f.getFullYear(), f.getMonth() - 1, 1)), masDias(lunes(new Date(f.getFullYear(), f.getMonth() + 1, 1)), 42)];
  const n = ++pedidoEv, antes = cambiosEv;
  api('getEventos', ventana[0].toISOString(), ventana[1].toISOString()).then(lista => {
    if (n !== pedidoEv) return;
    if (antes !== cambiosEv || guardandoEv || arr || $('#velo')) { evPendiente = true; return; }
    const texto = JSON.stringify(lista), igual = texto === S.evTexto && !S.cargandoEv;
    S.ventana = ventana; S.evTexto = texto;
    if (igual) return;
    S.eventos = lista.map(e => Object.assign(e, { ini: new Date(e.inicio), fn: new Date(e.fin) }));
    if (S.vista === 'agenda') render();
  }).catch(() => { if (n === pedidoEv) mesPedido = ''; });
}
function eventosPendientes() { if (evPendiente) { evPendiente = false; cargarEventos(true); } }
const recargarEventos = () => { S.evTexto = ''; evPendiente = false; cargarEventos(true); };
function eventosDelDia(d) {
  const a = new Date(d); a.setHours(0, 0, 0, 0); const b = masDias(a, 1);
  return S.eventos.filter(e => e.ini < b && e.fn > a).sort((x, y) => x.ini - y.ini);
}

function tituloAgenda() {
  if (S.modo === 'mes') return cap(MESES[S.fecha.getMonth()]) + ' ' + S.fecha.getFullYear();
  const d = diasVisibles(), a = d[0], b = d[d.length - 1];
  return a.getMonth() === b.getMonth()
    ? a.getDate() + ' – ' + b.getDate() + ' de ' + MESES[b.getMonth()]
    : a.getDate() + ' ' + MESES[a.getMonth()].slice(0, 3) + ' – ' + b.getDate() + ' ' + MESES[b.getMonth()].slice(0, 3);
}
function tituloMovil() {
  if (S.modo === 'mes') return cap(MESES[S.fecha.getMonth()]) + ' ' + S.fecha.getFullYear();
  return tituloAgenda();
}

function vAgenda() {
  cargarEventos();
  const nPend = S.pendientes.filter(p => !p.hecho).length;
  const seg = `<div class="seg">${['mes', 'semana'].map(m => `<button data-a="modo" data-v="${m}" class="${S.modo === m ? 'on' : ''}">${cap(m)}</button>`).join('')}</div>`;
  let cuerpo = '';
  if (S.modo === 'mes') cuerpo = vMes();
  else cuerpo = vTira() + vGrilla(diasVisibles());
  const tarjeta = `<section class="card${S.cargandoEv ? ' cargando' : ''}">
    ${ivy('right:-30px;top:-34px;width:190px;opacity:.95')}
    <div class="toolbar">
      <div class="tit"><h1 class="titulo solo-mac">${tituloAgenda()}</h1><h1 class="solo-movil" style="color:var(--vino)">${tituloMovil()}</h1>${hoja}</div>
      <div class="acc">
        <button class="redondo" data-a="nav" data-v="-1" aria-label="Anterior">‹</button>
        <button class="btn borde" data-a="hoy">Hoy</button>
        <button class="redondo" data-a="nav" data-v="1" aria-label="Siguiente">›</button>
        ${seg}
        <button class="btn" data-a="nuevo-evento">${ICON.mas} Nuevo evento</button>
      </div>
    </div>
    ${cuerpo}
  </section>`;
  return cabMovil('Agenda',
    `<button class="icono" data-a="ver-pendientes" aria-label="Pendientes">${ICON.check}${nPend ? `<span class="badge">${nPend}</span>` : ''}</button>
     <button class="icono lleno" data-a="nuevo-evento" aria-label="Nuevo evento">${ICON.mas}</button>`)
    + `<div class="dos">${tarjeta}<aside class="card solo-mac">${vPendientes()}</aside></div>`
    + `<button class="hoy-flot solo-movil" data-a="hoy">Hoy</button>`;
}

function vTira() {
  const hoy = hoy0();
  const dias = diasVisibles();
  return `<div class="tira" style="grid-template-columns:repeat(${dias.length},minmax(0,1fr));padding-left:${esMovil() ? 56 : 82}px;padding-right:${esMovil() ? 10 : 24}px">${dias.map(d =>
    `<button data-a="dia-ir" data-v="${ymd(d)}" class="${mismoDia(d, hoy) ? 'on' : ''}" style="flex-direction:row;gap:6px"><span class="l">${DL[d.getDay()]}</span><span class="n" style="width:32px;height:32px;font-size:15px">${d.getDate()}</span></button>`).join('')}</div>`;
}

function vGrilla(dias) {
  const H = alto();
  const todos = [];
  const cols = dias.map(d => {
    const evs = eventosDelDia(d);
    evs.filter(e => e.todoDia).forEach(e => { if (!todos.find(x => x.id === e.id && x.inicio === e.inicio)) todos.push(e); });
    return { d, evs: evs.filter(e => !e.todoDia) };
  });
  const horas = [];
  for (let h = HINI; h <= HFIN; h++) horas.push(`<div>${h}:00</div>`);
  const ahora = new Date();
  const htmlCols = cols.map(({ d, evs }) => {
    const carriles = acomodar(evs, d);
    const bloques = carriles.map(({ e, carril, total }) => {
      const ini = Math.max(minutos(e.ini, d), HINI * 60), fin = Math.min(minutos(e.fn, d), (HFIN + 1) * 60);
      const top = (ini - HINI * 60) / 60 * H, h = Math.max(22, (fin - ini) / 60 * H - 3);
      const ancho = 100 / total;
      return `<div class="ev ${e.editable ? '' : 'no-editable'}" data-ev="${evKey(e)}" style="top:${top}px;height:${h}px;left:calc(${carril * ancho}% + 3px);width:calc(${ancho}% - 6px);right:auto;background:${fondoSuave(e.color)}">
        <div class="t"><i style="background:${e.color}"></i><span>${esc(e.titulo)}</span></div>
        ${h > 40 ? `<div class="h">${hmCorto(e.ini)}–${hmCorto(e.fn)}${e.lugar && h > 56 ? ' · ' + esc(e.lugar) : ''}</div>` : ''}
        ${e.editable ? '<div class="tirador"></div>' : ''}
      </div>`;
    }).join('');
    const esHoy = mismoDia(d, ahora);
    const fant = S.borrador && mismoDia(d, S.borrador.ini) ? htmlFantasma(minutos(S.borrador.ini, d), minutos(S.borrador.fn, d)) : '';
    const linea = esHoy && ahora.getHours() >= HINI && ahora.getHours() <= HFIN ? `<div class="ahora" style="top:${(ahora.getHours() * 60 + ahora.getMinutes() - HINI * 60) / 60 * H}px"></div>` : '';
    return `<div class="col ${esHoy && dias.length > 1 ? 'hoy' : ''}" data-col="${ymd(d)}" style="height:${(HFIN - HINI + 1) * H}px">${bloques}${fant}${linea}</div>`;
  }).join('');
  const chip = (e, extra) => `<button class="ev-chip" data-a="editar-evento" data-v="${evKey(e)}" style="background:${fondoSuave(e.color)};${extra || ''}"><i style="background:${e.color}"></i>${esc(e.titulo)}</button>`;
  let todoDia = '';
  if (todos.length && dias.length === 1) todoDia = `<div class="todo-dia">${todos.map(e => chip(e)).join('')}</div>`;
  else if (todos.length) {
    const pos = todos.map(e => {
      let a = dias.findIndex(d => eventosDelDia(d).includes(e)), b = a;
      dias.forEach((d, i) => { if (eventosDelDia(d).includes(e)) b = i; });
      return chip(e, `grid-column:${a + 1} / ${b + 2};margin:0`);
    });
    todoDia = `<div class="todo-dia" style="${esMovil() ? 'padding-left:56px;padding-right:10px;' : ''}display:grid;grid-template-columns:repeat(${dias.length},minmax(0,1fr));gap:4px 6px">${pos.join('')}</div>`;
  }
  return `${todoDia}<div class="scroll alto-movil" id="scroll-grilla" style="${esMovil() ? '' : 'height:calc(100vh - 68px - 52px - 170px);min-height:440px'}">
    <div class="grilla"><div class="horas">${horas.join('')}</div><div class="cols" style="grid-template-columns:repeat(${dias.length},minmax(0,1fr))">${htmlCols}</div></div></div>`;
}
function htmlFantasma(a, b) {
  const H = alto();
  return `<div class="ev fantasma" id="fantasma" style="top:${(a - HINI * 60) / 60 * H}px;height:${Math.max(12, (b - a) / 60 * H - 3)}px"><div class="t"><span>Nuevo evento</span></div><div class="h">${hmMin(a)}–${hmMin(b)}</div></div>`;
}
const hmMin = m => Math.floor(m / 60) % 24 + ':' + String(m % 60).padStart(2, '0');
const minutos = (fecha, dia) => Math.round((fecha - new Date(dia.getFullYear(), dia.getMonth(), dia.getDate())) / 60000);
const evKey = e => e.cal + '|' + e.id + '|' + e.inicio;
const evPorKey = k => S.eventos.find(e => evKey(e) === k);

function acomodar(evs, dia) {
  const out = [];
  let grupo = [], finGrupo = -1;
  const cerrar = () => {
    const fines = [];
    grupo.forEach(o => {
      let c = fines.findIndex(f => f <= o.a);
      if (c < 0) { c = fines.length; fines.push(0); }
      fines[c] = o.b; o.carril = c;
    });
    grupo.forEach(o => { o.total = fines.length; out.push(o); });
    grupo = [];
  };
  evs.forEach(e => {
    const a = minutos(e.ini, dia), b = Math.max(minutos(e.fn, dia), a + 20);
    if (grupo.length && a >= finGrupo) cerrar();
    grupo.push({ e, a, b }); finGrupo = Math.max(finGrupo, b);
  });
  if (grupo.length) cerrar();
  return out;
}

function vMes() {
  const p = new Date(S.fecha.getFullYear(), S.fecha.getMonth(), 1);
  const ini = lunes(p), hoy = hoy0();
  const movil = esMovil();
  const marcado = S.borrador ? S.borrador.ini : S.fecha;
  let html = `<div class="mes" data-swipe="agenda">${['Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb', 'Dom'].map(d => `<span class="dn">${movil ? d[0] : d}</span>`).join('')}`;
  for (let i = 0; i < 42; i++) {
    const d = masDias(ini, i);
    if (i === 35 && d.getMonth() !== S.fecha.getMonth()) break;
    const evs = eventosDelDia(d);
    const cls = `celda ${d.getMonth() !== S.fecha.getMonth() ? 'fuera' : ''} ${mismoDia(d, hoy) ? 'hoy' : ''} ${mismoDia(d, marcado) ? (S.borrador ? 'creando' : 'sel') : ''}`;
    let dentro = '';
    if (movil) dentro = `<span class="puntos">${evs.slice(0, 4).map(e => `<i style="background:${e.color}"></i>`).join('')}</span>`;
    else {
      dentro = evs.slice(0, 3).map(e => `<button class="ev-chip" draggable="${e.editable}" data-a="editar-evento" data-v="${evKey(e)}" style="background:${fondoSuave(e.color)}"><i style="background:${e.color}"></i>${e.todoDia ? '' : hmCorto(e.ini) + ' '}${esc(e.titulo)}</button>`).join('');
      if (evs.length > 3) dentro += `<span class="mas" data-a="dia-ir" data-v="${ymd(d)}">+${evs.length - 3} más</span>`;
    }
    html += `<div class="${cls}" data-a="${movil ? 'dia-sel' : 'dia-nuevo'}" data-v="${ymd(d)}" data-celda="${ymd(d)}"><span class="num"${movil ? '' : ` data-a="dia-ir" data-v="${ymd(d)}" title="Ver esa semana"`}>${d.getDate()}</span>${dentro}</div>`;
  }
  html += '</div>';
  if (movil) {
    const evs = eventosDelDia(S.fecha);
    html += `<div style="border-top:1px solid var(--linea)"><div class="titulo" style="font-size:18px;padding:14px 16px 0">${DIAS[S.fecha.getDay()]} ${S.fecha.getDate()}</div><div class="lista-dia">${evs.length ? evs.map(e =>
      `<button class="fila-ev" data-a="editar-evento" data-v="${evKey(e)}" style="background:${fondoSuave(e.color)}"><i style="background:${e.color}"></i><span class="hh">${e.todoDia ? 'Todo' : hmCorto(e.ini)}</span><b>${esc(e.titulo)}</b></button>`).join('') : '<div class="vacio">Sin eventos</div>'}<button class="btn sec" data-a="nuevo-evento">${ICON.mas} Agregar evento</button></div></div>`;
  }
  return html;
}

let arr = null;
const PASO = 15;
const diaDe = (dia, mins) => { const d = new Date(dia); d.setHours(0, mins, 0, 0); return d; };
const minEn = (col, y) => HINI * 60 + (y - col.getBoundingClientRect().top) / alto() * 60;
const cuadrar = m => Math.round(m / PASO) * PASO;

function tomar(blanco, x, y) {
  const col = blanco.closest('#scroll-grilla .col'); if (!col) return null;
  const el = blanco.closest('.ev');
  if (!el) return tomarVacio(col, y);
  const e = evPorKey(el.dataset.ev);
  return e ? tomarEvento(el, e, x, y, blanco.classList.contains('tirador')) : null;
}
function tomarVacio(col, y) {
  const dia = deYmd(col.dataset.col), m0 = Math.max(0, minEn(col, y));
  let a = Math.floor(m0 / 30) * 30, b = Math.min(1440, a + 60), movido = false;
  const y0 = y, ini0 = Math.floor(m0 / PASO) * PASO;
  const pintar = () => { const f = $('#fantasma'); if (f) f.remove(); col.insertAdjacentHTML('beforeend', htmlFantasma(a, b)); $('#fantasma').classList.add('arrastrando'); };
  return {
    mover: (x, yy) => {
      if (!movido && Math.abs(yy - y0) < 5) return;
      movido = true;
      const m = Math.min(1440, Math.max(0, cuadrar(minEn(col, yy))));
      if (m > ini0) { a = ini0; b = m; } else { a = m; b = ini0 + PASO; }
      pintar();
    },
    mostrar: pintar,
    soltar: () => {
      const ini = diaDe(dia, a), fn = diaDe(dia, b);
      if (esMovil()) { render(); abrirEvento({ _borrador: true, titulo: '', lugar: '', todoDia: false, editable: true, ini, fn }); return; }
      S.borrador = { ini, fn }; render(); abrirMini();
    },
  };
}
function tomarEvento(el, e, x, y, estirar) {
  const x0 = x, y0 = y, col0 = el.parentElement, dia0 = deYmd(col0.dataset.col);
  const agarre = y - el.getBoundingClientRect().top;
  const a0 = Math.max(0, minutos(e.ini, dia0)), dur = (e.fn - e.ini) / 60000, b0 = Math.min(1440, minutos(e.fn, dia0));
  let movido = false, col = col0, a = a0, b = b0;
  const puede = e.editable && !e._tmp;
  return {
    mostrar: () => { if (puede) el.classList.add('arrastrando'); },
    mover: (xx, yy) => {
      if (!puede || (!movido && Math.hypot(xx - x0, yy - y0) < 5)) return;
      movido = true; el.classList.add('arrastrando');
      const H = alto();
      if (estirar) {
        b = Math.min(1440, Math.max(a0 + PASO, cuadrar(minEn(col0, yy))));
        el.style.height = Math.max(12, (b - a0) / 60 * H - 3) + 'px';
      } else {
        const cols = [...document.querySelectorAll('#scroll-grilla .col')];
        const dest = cols.find(c => { const r = c.getBoundingClientRect(); return xx >= r.left && xx < r.right; }) || col;
        if (dest !== col) { dest.appendChild(el); col = dest; }
        if (col !== col0) { el.style.left = '3px'; el.style.width = 'calc(100% - 6px)'; }
        a = Math.min(1440 - PASO, Math.max(0, cuadrar(minEn(col, yy - agarre)))); b = a + dur;
        el.style.top = (a - HINI * 60) / 60 * H + 'px';
      }
      let h = el.querySelector('.h');
      if (!h) { h = document.createElement('div'); h.className = 'h'; el.querySelector('.t').after(h); }
      h.textContent = hmMin(a) + '–' + hmMin(b);
    },
    soltar: () => {
      if (!movido) { render(); abrirEvento(e); return; }
      if (estirar) { if (b === b0) render(); else guardarMovimiento(e, e.ini, diaDe(dia0, b), false); return; }
      const dDias = Math.round((deYmd(col.dataset.col) - dia0) / 86400000);
      if (!dDias && a === a0) { render(); return; }
      const ini = masDias(e.ini, dDias); ini.setMinutes(ini.getMinutes() + a - a0);
      guardarMovimiento(e, ini, new Date(ini.getTime() + dur * 60000), false);
    },
  };
}
function empezarArrastre(blanco, x, y, tactil) {
  arr = tomar(blanco, x, y); if (!arr) return false;
  Object.assign(arr, { x, y, tactil });
  const paso = () => {
    if (!arr) return;
    const sc = $('#scroll-grilla'), r = sc && sc.getBoundingClientRect();
    if (sc && (arr.x !== x || arr.y !== y)) {
      const v = arr.y < r.top + 30 ? -7 : arr.y > Math.min(r.bottom, innerHeight) - 30 ? 7 : 0, t = sc.scrollTop;
      if (v) { sc.scrollTop += v; if (sc.scrollTop !== t) arr.mover(arr.x, arr.y); }
    }
    requestAnimationFrame(paso);
  };
  requestAnimationFrame(paso);
  return true;
}
function moverArrastre(x, y) { arr.x = x; arr.y = y; arr.mover(x, y); }
function terminarArrastre(cancelar) {
  const a = arr; arr = null;
  if (cancelar) render(); else a.soltar();
  eventosPendientes();
}
let ultimoPuntero = 'mouse';
let recienCerrada = false;
document.addEventListener('pointerdown', ev => {
  ultimoPuntero = ev.pointerType || 'mouse';
  recienCerrada = false;
  if ($('#mini')) { if (!ev.target.closest('#mini')) { ev.preventDefault(); recienCerrada = true; cerrarMini(); } return; }
  if (ultimoPuntero !== 'mouse' || ev.button !== 0 || arr) return;
  if (empezarArrastre(ev.target, ev.clientX, ev.clientY, false)) ev.preventDefault();
}, true);
window.addEventListener('pointermove', ev => { if (arr && !arr.tactil) moverArrastre(ev.clientX, ev.clientY); });
window.addEventListener('pointerup', () => { if (arr && !arr.tactil) terminarArrastre(); });
window.addEventListener('pointercancel', () => { if (arr && !arr.tactil) terminarArrastre(true); });
document.addEventListener('keydown', ev => {
  if (ev.key !== 'Escape') return;
  if (arr) terminarArrastre(true); else if ($('#mini')) cerrarMini();
});
let espera = null;
document.addEventListener('touchstart', ev => {
  clearTimeout(espera && espera.t); espera = null;
  if (arr && arr.tactil) { terminarArrastre(true); return; }
  if (ev.touches.length !== 1 || !ev.target.closest('#scroll-grilla .col')) return;
  const { clientX: x, clientY: y } = ev.touches[0], blanco = ev.target;
  espera = { x, y, t: setTimeout(() => {
    espera = null;
    if (blanco.isConnected && empezarArrastre(blanco, x, y, true)) { toque = null; arr.mostrar(); }
  }, 380) };
}, { passive: true });
document.addEventListener('touchmove', ev => {
  const t = ev.touches[0];
  if (arr && arr.tactil) { ev.preventDefault(); moverArrastre(t.clientX, t.clientY); return; }
  if (espera && Math.hypot(t.clientX - espera.x, t.clientY - espera.y) > 8) { clearTimeout(espera.t); espera = null; }
}, { passive: false });
document.addEventListener('touchend', ev => {
  clearTimeout(espera && espera.t); espera = null;
  if (arr && arr.tactil) { ev.preventDefault(); terminarArrastre(); }
}, { passive: false });
document.addEventListener('touchcancel', () => { clearTimeout(espera && espera.t); espera = null; if (arr && arr.tactil) terminarArrastre(true); });

function abrirMini() {
  let { ini, fn } = S.borrador;
  const enMes = S.modo === 'mes';
  $('#mini') && $('#mini').remove();
  document.body.insertAdjacentHTML('beforeend', `<form id="mini" class="mini" autocomplete="off"><input type="text" id="mini-t" placeholder="Título" aria-label="Título">
    <div class="cuando">${cap(fechaLarga(ini))}${enMes ? '' : ` · ${hmCorto(ini)}–${hmCorto(fn)}`}</div>
    ${enMes ? `<div class="horas-mini"><input type="time" id="mini-ini" value="${hm(ini)}" step="900" aria-label="Empieza"> a <input type="time" id="mini-fin" value="${hm(fn)}" step="900" aria-label="Termina"></div>` : ''}
    <div class="botones"><button type="button" class="btn sec" id="mini-mas">Más opciones</button><button class="btn" type="submit">Guardar</button></div></form>`);
  const m = $('#mini'), f = $(enMes ? '.celda.creando' : '#fantasma').getBoundingClientRect(), w = m.offsetWidth, h = m.offsetHeight;
  let x = f.right + 10;
  if (x + w > innerWidth - 10) x = f.left - w - 10;
  if (x < 10) x = Math.min(innerWidth - w - 10, f.left + 160);
  m.style.left = Math.max(10, x) + 'px';
  m.style.top = Math.max(10, Math.min(innerHeight - h - 10, f.top)) + 'px';
  $('#mini-t').focus({ preventScroll: true });
  if (enMes) {
    $('#mini-ini').onchange = () => {
      if (!$('#mini-ini').value) return;
      const dura = fn - ini; ini = conHora(ini, $('#mini-ini').value);
      fn = new Date(Math.min(ini.getTime() + dura, conHora(ini, '23:59').getTime())); $('#mini-fin').value = hm(fn);
    };
    $('#mini-fin').onchange = () => {
      if (!$('#mini-fin').value) return;
      fn = conHora(ini, $('#mini-fin').value);
      if (fn <= ini) { fn = new Date(ini.getTime() + 3600000); $('#mini-fin').value = hm(fn); }
    };
  }
  m.onsubmit = ev => {
    ev.preventDefault(); ev.stopPropagation();
    const titulo = $('#mini-t').value.trim() || '(sin título)';
    m.remove(); S.borrador = null;
    guardarEvento(null, { titulo, lugar: '', todoDia: false, inicio: ini.toISOString(), fin: fn.toISOString() });
  };
  $('#mini-mas').onclick = () => {
    const titulo = $('#mini-t').value.trim(); cerrarMini();
    abrirEvento({ _borrador: true, titulo, lugar: '', todoDia: false, editable: true, ini, fn });
  };
}
function cerrarMini() { const m = $('#mini'); if (m) m.remove(); S.borrador = null; if (S.vista === 'agenda') render(); eventosPendientes(); }

function guardarEvento(e, d) {
  const local = { titulo: d.titulo, lugar: d.lugar, todoDia: d.todoDia, editable: true,
    ini: d.todoDia ? deYmd(d.inicio) : new Date(d.inicio), fn: d.todoDia ? deYmd(d.fin) : new Date(d.fin) };
  local.inicio = local.ini.toISOString(); local.fin = local.fn.toISOString();
  const original = e && { cal: e.cal, id: e.id, inicioOriginal: e.inicio };
  if (e) Object.assign(e, local);
  else S.eventos.push(Object.assign(local, { id: 'tmp' + Date.now(), cal: '', color: '#C25B7E', _tmp: true }));
  render();
  (e ? api('editarEvento', Object.assign({}, d, original)) : api('crearEvento', d))
    .then(() => { aviso(e ? 'Evento guardado ✓' : 'Evento creado ✓'); recargarEventos(); })
    .catch(() => {
      if (!e) S.eventos = S.eventos.filter(x => x !== local);
      recargarEventos();
      abrirEvento(Object.assign({}, local, original ? { cal: original.cal, id: original.id, inicio: original.inicioOriginal } : { _borrador: true }), null);
    });
}

function activarArrastre() {
  document.querySelectorAll('.mes .ev-chip[draggable="true"]').forEach(ch => {
    ch.addEventListener('dragstart', d => { d.dataTransfer.setData('text/plain', ch.dataset.v); d.stopPropagation(); });
  });
  document.querySelectorAll('.mes .celda').forEach(c => {
    c.addEventListener('dragover', d => { d.preventDefault(); c.classList.add('drop'); });
    c.addEventListener('dragleave', () => c.classList.remove('drop'));
    c.addEventListener('drop', d => {
      d.preventDefault(); c.classList.remove('drop');
      const e = evPorKey(d.dataTransfer.getData('text/plain')); if (!e) return;
      const nuevo = deYmd(c.dataset.celda);
      const delta = Math.round((nuevo - new Date(e.ini.getFullYear(), e.ini.getMonth(), e.ini.getDate())) / 86400000);
      if (!delta) return;
      guardarMovimiento(e, masDias(e.ini, delta), masDias(e.fn, delta), e.todoDia);
    });
  });
}

function guardarMovimiento(e, ini, fin, todoDia) {
  const datos = { cal: e.cal, id: e.id, inicioOriginal: e.inicio, todoDia, inicio: todoDia ? ymd(ini) : ini.toISOString(), fin: todoDia ? ymd(fin) : fin.toISOString() };
  e.ini = ini; e.fn = fin; e.inicio = ini.toISOString(); e.fin = fin.toISOString();
  render();
  api('moverEvento', datos).then(() => { aviso('Evento movido ✓'); recargarEventos(); }).catch(recargarEventos);
}

function abrirEvento(e, inicio) {
  if (e && e._tmp) { aviso('Guardando…'); return; }
  const nuevo = !e || !!e._borrador;
  const ini = e ? e.ini : (inicio || conHora(S.fecha, '09:00'));
  const fin = e ? e.fn : new Date(ini.getTime() + 3600000);
  const finDia = e && e.todoDia ? masDias(e.fn, -1) : fin;
  modal(`<h2 class="titulo">${nuevo ? 'Nuevo evento' : 'Evento'}</h2>
    <label>Título<input type="text" id="m-tit" value="${esc(e ? e.titulo : '')}" ${e && !e.editable ? 'disabled' : ''}></label>
    <label class="check"><input type="checkbox" id="m-todo" ${e && e.todoDia ? 'checked' : ''}> Todo el día</label>
    <div class="dos-c"><label>Fecha<input type="date" id="m-fecha" value="${ymd(ini)}"></label><label id="m-l-fin" class="${e && e.todoDia ? '' : 'oculto'}">Hasta<input type="date" id="m-fecha-fin" value="${ymd(finDia)}"></label></div>
    <div class="dos-c" id="m-horas" style="${e && e.todoDia ? 'display:none' : ''}"><label>Empieza<input type="time" id="m-ini" value="${hm(ini)}" step="900"></label><label>Termina<input type="time" id="m-fin" value="${hm(fin)}" step="900"></label></div>
    <label>Lugar<input type="text" id="m-lugar" value="${esc(e ? e.lugar : '')}" placeholder="Opcional"></label>
    ${e && !e.editable ? '<div class="vacio" style="padding:0">Este evento es de un calendario compartido y no se puede cambiar desde aquí.</div>' : ''}
    <div class="botones">
      ${!nuevo && e.editable ? '<button class="btn peligro izq" data-m="borrar">Borrar</button>' : ''}
      <button class="btn sec" data-m="cerrar">Cancelar</button>
      ${!e || e.editable ? '<button class="btn" data-m="ok">Guardar</button>' : ''}
    </div>`, {
    abrir: () => {
      $('#m-todo').onchange = () => { $('#m-horas').style.display = $('#m-todo').checked ? 'none' : ''; $('#m-l-fin').classList.toggle('oculto', !$('#m-todo').checked); };
      if (nuevo) setTimeout(() => $('#m-tit').focus(), 50);
    },
    ok: () => {
      const titulo = $('#m-tit').value.trim(); if (!titulo) { aviso('Falta el título'); return false; }
      const todo = $('#m-todo').checked, dia = deYmd($('#m-fecha').value);
      const d = { titulo, lugar: $('#m-lugar').value.trim(), todoDia: todo };
      if (todo) { d.inicio = ymd(dia); d.fin = ymd(masDias(deYmd($('#m-fecha-fin').value || $('#m-fecha').value), 1)); }
      else {
        const a = conHora(dia, $('#m-ini').value || '09:00'); let b = conHora(dia, $('#m-fin').value || '10:00');
        if (b <= a) b = new Date(a.getTime() + 3600000);
        d.inicio = a.toISOString(); d.fin = b.toISOString();
      }
      guardarEvento(nuevo ? null : e, d);
    },
    borrar: () => {
      if (!confirm('¿Borrar "' + e.titulo + '" de tu calendario?')) return false;
      S.eventos = S.eventos.filter(x => x !== e); render();
      api('borrarEvento', { cal: e.cal, id: e.id, inicioOriginal: e.inicio }).then(() => { aviso('Evento borrado'); recargarEventos(); }).catch(recargarEventos);
    },
  });
}

function vPendientes() {
  const lista = S.pendientes.slice().sort((a, b) => (a.hecho - b.hecho) || String(a.creado).localeCompare(String(b.creado)));
  const n = S.pendientes.filter(p => !p.hecho).length, hechas = S.pendientes.length - n;
  return `${ivy('right:-80px;top:-30px;width:250px')}
    <div class="pend">
      <h2 class="titulo">Pendientes</h2>
      ${n ? `<div class="sub">${n} por hacer</div>` : ''}
      <div style="margin-top:${n ? 16 : 38}px">${lista.map(p => `<div class="tarea ${p.hecho ? 'hecha' : ''}">
        <button class="caja" data-a="tarea" data-v="${p.id}" aria-label="Marcar">${p.hecho ? '✓' : ''}</button>
        <span style="flex:1">${esc(p.texto)}</span>
        <button class="x" data-a="tarea-x" data-v="${p.id}" aria-label="Borrar">×</button></div>`).join('')}</div>
      <form class="nueva-tarea" data-f="tarea"><input name="t" placeholder="+ Nuevo pendiente" autocomplete="off"></form>
      ${hechas ? `<button class="btn sec" style="margin-top:14px;height:36px;font-size:13px" data-a="limpiar-hechas">Quitar las hechas (${hechas})</button>` : ''}
    </div>
    <img class="ivy solo-mac" src="${IMG.flor}" alt="" style="left:24px;bottom:20px;width:110px;opacity:.9">`;
}

function regsDelDia(f) { return S.registro.filter(r => r.fecha === ymd(f)).sort((a, b) => String(b.hora).localeCompare(String(a.hora))); }
function regsDeNino(n) {
  const k = norm(n);
  return S.registro.filter(r => String(r.ninos).split(',').some(x => norm(x.trim()) === k))
    .sort((a, b) => (b.fecha + b.hora).localeCompare(a.fecha + a.hora));
}
const norm = s => String(s).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
const diasConReg = () => new Set(S.registro.map(r => r.fecha));

function minical(mes, sel, accion, conPuntos) {
  const p = new Date(mes.getFullYear(), mes.getMonth(), 1), ini = lunes(p), hoy = hoy0();
  let h = `<div class="fila"><button class="redondo" data-a="${accion}-mes" data-v="-1">‹</button><b>${cap(MESES[mes.getMonth()])} ${mes.getFullYear()}</b><button class="redondo" data-a="${accion}-mes" data-v="1">›</button></div><div class="minical">`;
  h += 'LMMJVSD'.split('').map(l => `<span class="l">${l}</span>`).join('');
  for (let i = 0; i < 42; i++) {
    const d = masDias(ini, i);
    if (i === 35 && d.getMonth() !== mes.getMonth()) break;
    const punto = conPuntos && conPuntos.has(ymd(d)) && !mismoDia(d, sel);
    h += `<button data-a="${accion}" data-v="${ymd(d)}" class="${d.getMonth() !== mes.getMonth() ? 'fuera' : ''} ${mismoDia(d, sel) ? 'on' : ''} ${mismoDia(d, hoy) ? 'hoy' : ''}"><span class="n">${d.getDate()}</span><i style="background:${punto ? 'var(--acento)' : 'transparent'}"></i></button>`;
  }
  return h + '</div>';
}

function tarjetaEntrada(r, mostrarNinos) {
  const tags = mostrarNinos ? String(r.ninos || '').split(',').map(x => x.trim()).filter(Boolean).map(n => `<span class="tag">${esc(n)}</span>`).join('') : '';
  return `<div class="entrada" data-a="editar-reg" data-v="${r.id}"><button class="borrar-mini" data-a="borrar-reg" data-v="${r.id}" aria-label="Borrar registro"><svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M4 7h16M10 11v6M14 11v6M6 7l1 12a2 2 0 0 0 2 2h6a2 2 0 0 0 2-2l1-12M9 7V4h6v3"/></svg></button><span class="hh">${esc(r.hora)}</span><div style="flex:1;display:flex;flex-direction:column;gap:5px"><p>${esc(r.texto)}</p>${tags ? `<div class="chips">${tags}</div>` : ''}</div></div>`;
}

function vRegistro() {
  const movil = esMovil();
  const seg = `<div class="seg"><button data-a="reg-modo" data-v="dia" class="${S.regModo === 'dia' ? 'on' : ''}">Por día</button><button data-a="reg-modo" data-v="nino" class="${S.regModo === 'nino' ? 'on' : ''}">Por niño</button></div>`;
  const conteo = {};
  S.registro.forEach(r => String(r.ninos).split(',').map(x => x.trim()).filter(Boolean).forEach(n => { conteo[norm(n)] = (conteo[norm(n)] || 0) + 1; }));
  const ninos = S.ninos.filter(n => !S.buscaNino || norm(n).includes(norm(S.buscaNino)));
  let lado = '', contenido = '';

  if (S.regModo === 'dia') {
    lado = minical(S.regMes, S.regFecha, 'reg-dia', diasConReg()) ;
    const lista = regsDelDia(S.regFecha);
    contenido = `<h2 class="titulo">${fechaLarga(S.regFecha)}</h2>
      <div style="font-size:14px;font-weight:600;color:var(--suave);margin:6px 0 14px">${lista.length} ${lista.length === 1 ? 'registro' : 'registros'}</div>
      ${lista.map(r => tarjetaEntrada(r, true)).join('')}
      <button class="btn borde" style="margin-top:16px" data-a="nuevo-reg">${ICON.mas} Escribir un registro</button>`;
  } else {
    lado = `<input class="campo" placeholder="Buscar un niño" value="${esc(S.buscaNino)}" data-input="busca-nino">
      <div class="ninos-l">${ninos.map(n => `<button class="nino ${S.regNino === n ? 'on' : ''}" data-a="ver-nino" data-v="${esc(n)}"><span class="ini" style="background:${tono(n)}">${esc(n[0])}</span><b>${esc(n)}</b><span>${conteo[norm(n)] || 0}</span></button>`).join('')}</div>
      <button class="btn sec" data-a="nuevo-nino">${ICON.mas} Agregar niño</button>`;
    if (S.regNino) {
      const todos = regsDeNino(S.regNino);
      const meses = [...new Set(todos.map(r => r.fecha.slice(0, 7)))];
      const lista = todos.filter(r => !S.regFiltroMes || r.fecha.startsWith(S.regFiltroMes));
      let grupoAnt = '';
      const filas = lista.map(r => {
        let cab = '';
        if (r.fecha !== grupoAnt) { grupoAnt = r.fecha; const d = deYmd(r.fecha); cab = `<div style="padding-top:16px;font-size:14px;font-weight:700;color:var(--vino)">${fechaLarga(d)}</div>`; }
        const otros = String(r.ninos).split(',').map(x => x.trim()).filter(x => x && norm(x) !== norm(S.regNino));
        return cab + tarjetaEntrada(Object.assign({}, r, { ninos: otros.map(o => 'con ' + o).join(', ') }), true).replace('class="entrada"', 'class="entrada" style="border-top:0"');
      }).join('');
      contenido = `<div style="display:flex;align-items:center;gap:18px">
          ${movil ? '<button class="redondo" data-a="nino-volver" aria-label="Volver">‹</button>' : ''}
          <span class="ini" style="width:72px;height:72px;border-radius:36px;font-size:42px;background:${tono(S.regNino)}">${esc(S.regNino[0])}</span>
          <div><h2 class="titulo" style="font-size:${movil ? 26 : 32}px">${esc(S.regNino)}</h2><div style="font-size:14px;font-weight:600;color:var(--suave)">${todos.length} registros</div></div></div>
        <div class="chips" style="margin:14px 0 4px"><button class="chip ${!S.regFiltroMes ? 'on' : ''}" data-a="nino-mes" data-v="">Todo</button>${meses.map(m => `<button class="chip ${S.regFiltroMes === m ? 'on' : ''}" data-a="nino-mes" data-v="${m}">${cap(MESES[+m.slice(5) - 1])}${m.slice(0, 4) !== String(new Date().getFullYear()) ? ' ' + m.slice(0, 4) : ''}</button>`).join('')}</div>
        ${filas}`;
    } else {
      contenido = `<h2 class="titulo">Elige un niño</h2>`;
    }
  }

  if (!movil) {
    return `<div class="lado">
      <section class="card alto" style="overflow:auto"><div class="side">
        <div class="fila"><h1 class="titulo">Registro</h1><button class="redondo lleno" data-a="nuevo-reg" aria-label="Nuevo registro">${ICON.mas}</button></div>
        ${seg}${lado}</div></section>
      <section class="card alto" style="overflow:auto">${ivy('right:-60px;top:-34px;width:270px')}<div class="contenido">${contenido}</div></section></div>`;
  }
  const cab = cabMovil('Registro', `<button class="icono lleno" data-a="nuevo-reg" aria-label="Nuevo registro">${ICON.mas}</button>`);
  if (S.regModo === 'dia') {
    const l = lunes(S.regFecha), puntos = diasConReg(), hoy = hoy0();
    const tira = `<div style="display:flex;align-items:center;padding:0 4px"><button class="redondo" style="border:0;background:transparent" data-a="reg-sem" data-v="-7">‹</button>
      <div class="tira" data-swipe="reg" style="flex:1;padding:4px 0 10px">${[0, 1, 2, 3, 4, 5, 6].map(i => masDias(l, i)).map(d => `<button data-a="reg-dia" data-v="${ymd(d)}" class="${mismoDia(d, S.regFecha) ? 'on' : ''} ${mismoDia(d, hoy) ? 'hoy' : ''} ${puntos.has(ymd(d)) ? '' : 'sin'}"><span class="l">${DL[d.getDay()]}</span><span class="n">${d.getDate()}</span><span class="dot"></span></button>`).join('')}</div>
      <button class="redondo" style="border:0;background:transparent" data-a="reg-sem" data-v="7">›</button></div>`;
    return cab + `<div class="fila" style="padding:0 16px 8px 14px"><button class="btn borde" style="height:36px;padding:0 12px" data-a="reg-calendario">${ICON.cal} ${cap(MESES[S.regFecha.getMonth()]).slice(0, 3)}. ${S.regFecha.getFullYear()} ▾</button>${seg}</div>${tira}
      <section class="card">${ivy('right:-26px;top:-26px;width:120px')}<div class="contenido">${contenido}</div></section>`;
  }
  if (S.regNino) return cab + `<section class="card" style="margin-top:8px"><div class="contenido">${contenido}</div></section>`;
  return cab + `<div class="fila" style="padding:0 16px 10px 20px"><b style="color:var(--suave)">${S.ninos.length} niños</b>${seg}</div>
    <div style="padding:0 14px 12px"><input class="campo" placeholder="Buscar un niño" value="${esc(S.buscaNino)}" data-input="busca-nino"></div>
    <div class="ninos-g">${ninos.map(n => `<button class="nino" data-a="ver-nino" data-v="${esc(n)}"><span class="ini" style="width:44px;height:44px;border-radius:22px;font-size:19px;background:${tono(n)}">${esc(n[0])}</span><span style="display:flex;flex-direction:column;align-items:flex-start"><b style="font-size:15px;color:var(--texto)">${esc(n)}</b><span>${conteo[norm(n)] || 0} registros</span></span></button>`).join('')}</div>
    <div style="padding:14px"><button class="btn sec" data-a="nuevo-nino">${ICON.mas} Agregar niño</button></div>`;
}

function abrirRegistro(r) {
  const nuevo = !r || !r.id;
  const ahora = new Date();
  const sel = new Set(r ? String(r.ninos).split(',').map(x => x.trim()).filter(Boolean) : []);
  let tocado = !!r;
  const chips = () => S.ninos.map(n => `<button type="button" class="chip ${sel.has(n) ? 'on' : ''}" data-nino="${esc(n)}">${esc(n)}</button>`).join('') || '<span class="vacio" style="padding:0">Sin niños agregados</span>';
  modal(`<h2 class="titulo">${nuevo ? 'Nuevo registro' : 'Registro'}</h2>
    <div class="dos-c"><label>Fecha<input type="date" id="r-fecha" value="${r ? r.fecha : ymd(S.regModo === 'dia' ? S.regFecha : ahora)}"></label><label>Hora<input type="time" id="r-hora" value="${r ? r.hora : hm(ahora)}"></label></div>
    <label>Texto<textarea id="r-texto">${esc(r ? r.texto : '')}</textarea></label>
    <label>Niños<div class="chips" id="r-ninos">${chips()}</div></label>
    <div class="botones">${!nuevo ? '<button class="btn peligro izq" data-m="borrar">Borrar</button>' : ''}<button class="btn sec" data-m="cerrar">Cancelar</button><button class="btn" data-m="ok">Guardar</button></div>`, {
    abrir: () => {
      const ta = $('#r-texto');
      if (nuevo) setTimeout(() => ta.focus(), 60);
      ta.oninput = () => {
        if (tocado) return;
        const t = ' ' + norm(ta.value).replace(/[^a-z0-9]+/g, ' ') + ' ';
        sel.clear(); S.ninos.forEach(n => { if (t.includes(' ' + norm(n) + ' ')) sel.add(n); });
        $('#r-ninos').innerHTML = chips();
      };
      $('#r-ninos').onclick = ev => {
        const b = ev.target.closest('[data-nino]'); if (!b) return;
        tocado = true; const n = b.dataset.nino; sel.has(n) ? sel.delete(n) : sel.add(n);
        $('#r-ninos').innerHTML = chips();
      };
    },
    ok: () => {
      const texto = $('#r-texto').value.trim(); if (!texto) { aviso('Falta el texto'); return false; }
      const d = { id: r ? r.id : '', creado: r ? r.creado : '', origen: r ? r.origen : 'página', fecha: $('#r-fecha').value, hora: $('#r-hora').value, texto, ninos: [...sel] };
      const local = Object.assign({}, d, { id: d.id || 'tmp' + Date.now(), ninos: d.ninos.join(', ') });
      S.registro = S.registro.filter(x => x.id !== local.id).concat(local);
      S.regFecha = deYmd(d.fecha); S.regMes = S.regFecha; render();
      api('guardarRegistro', d).then(l => { S.registro = l.filter(x => !porBorrar.has(x.id)); render(); aviso('Registro guardado ✓'); })
        .catch(() => { S.registro = S.registro.filter(x => x !== local); if (r) S.registro.push(r); render(); abrirRegistro(Object.assign({}, local, { id: d.id })); });
    },
    borrar: () => {
      borrarRegistroConDeshacer(r.id);
    },
  });
}

function vDiario() {
  const lista = S.diario.slice().sort((a, b) => (b.fecha + b.creado).localeCompare(a.fecha + a.creado));
  const movil = esMovil();
  if (!S.diarioSel && lista.length) S.diarioSel = lista[0].id;
  const fechaTxt = f => { const d = deYmd(f); return DIAS[d.getDay()] + ' ' + d.getDate() + ' de ' + MESES[d.getMonth()]; };
  const foto = e => e.fotoId ? `<div class="polaroid"><img data-foto="${e.fotoId}" alt="Foto del día"></div>` : '';
  if (movil) {
    return cabMovil('Diario', `<button class="icono lleno" data-a="nueva-entrada" aria-label="Nueva entrada">${ICON.mas}</button>`)
      + (lista.length ? lista.map(e => `<section class="card" style="margin-bottom:14px" data-a="editar-entrada" data-v="${e.id}">${ivy('right:-30px;top:-26px;width:130px')}<div class="lectura">
        <span class="fecha">${fechaTxt(e.fecha)}</span>${e.titulo ? `<h2 class="titulo">${esc(e.titulo)}</h2>` : ''}<p>${esc(e.texto)}</p>${foto(e)}</div></section>`).join('')
        : '<div class="vacio" style="padding:20px">Sin entradas</div>');
  }
  const sel = lista.find(e => e.id === S.diarioSel);
  let mesAnt = '';
  const items = lista.map(e => {
    const m = e.fecha.slice(0, 7); let cab = '';
    if (m !== mesAnt) { mesAnt = m; cab = `<span style="font-size:12px;font-weight:700;letter-spacing:.1em;color:var(--tenue);margin:10px 0 2px">${MESES[+m.slice(5) - 1].toUpperCase()} ${m.slice(0, 4)}</span>`; }
    const d = deYmd(e.fecha);
    return cab + `<button class="d-item ${e.id === S.diarioSel ? 'on' : ''}" data-a="ver-entrada" data-v="${e.id}"><small>${d.getDate()} ${MESES[d.getMonth()].slice(0, 3)}.</small><b>${esc(e.titulo || e.texto.slice(0, 32) + (e.texto.length > 32 ? '…' : ''))}</b></button>`;
  }).join('');
  return `<div class="lado">
    <section class="card alto" style="overflow:auto"><div class="side">
      <div class="fila"><h1 class="titulo">Diario</h1><button class="btn" data-a="nueva-entrada">${ICON.mas} Nueva entrada</button></div>
      <div style="display:flex;flex-direction:column">${items || '<div class="vacio">Sin entradas</div>'}</div></div></section>
    <section class="card alto" style="overflow:auto">${ivy('right:-60px;top:-34px;width:270px')}
      ${sel ? `<div class="lectura"><div style="flex:1;padding-top:30px"><span class="fecha">${fechaTxt(sel.fecha)}</span><h2 class="titulo">${esc(sel.titulo || 'Sin título')}</h2><p>${esc(sel.texto)}</p>
        <button class="btn borde" style="margin-top:22px" data-a="editar-entrada" data-v="${sel.id}">Editar</button></div>${foto(sel)}</div>`
        : ''}
    </section></div>`;
}

function cargarFotos() {
  document.querySelectorAll('img[data-foto]').forEach(img => {
    const id = img.dataset.foto;
    if (S.fotos[id]) { img.src = S.fotos[id]; return; }
    api('getFoto', id).then(src => { S.fotos[id] = src; document.querySelectorAll(`img[data-foto="${id}"]`).forEach(i => { i.src = src; }); });
  });
}

function comprimir(archivo) {
  return new Promise((ok, ko) => {
    const lector = new FileReader();
    lector.onload = () => {
      const img = new Image();
      img.onload = () => {
        const max = 1280, k = Math.min(1, max / Math.max(img.width, img.height));
        const c = document.createElement('canvas');
        c.width = Math.round(img.width * k); c.height = Math.round(img.height * k);
        c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
        let q = 0.82, url = c.toDataURL('image/jpeg', q);
        while (url.length > 290000 && q > 0.45) { q -= 0.08; url = c.toDataURL('image/jpeg', q); }
        ok(url);
      };
      img.onerror = ko; img.src = lector.result;
    };
    lector.onerror = ko; lector.readAsDataURL(archivo);
  });
}

function abrirEntrada(e) {
  const nuevo = !e || !e.id;
  let foto = null, quitar = false;
  modal(`<h2 class="titulo">${nuevo ? 'Nueva entrada' : 'Editar entrada'}</h2>
    <label>Fecha<input type="date" id="d-fecha" value="${e ? e.fecha : ymd(new Date())}"></label>
    <label>Título<input type="text" id="d-tit" value="${esc(e ? e.titulo : '')}" placeholder="Opcional"></label>
    <label>Entrada<textarea id="d-texto">${esc(e ? e.texto : '')}</textarea></label>
    <label>Foto (opcional)<input type="file" id="d-foto" accept="image/*"></label>
    <div id="d-prev">${e && e.fotoId ? '<span class="vacio" style="padding:0">Tiene una foto guardada. <button type="button" class="chip" id="d-quitar">Quitar foto</button></span>' : ''}</div>
    <div class="botones">${!nuevo ? '<button class="btn peligro izq" data-m="borrar">Borrar</button>' : ''}<button class="btn sec" data-m="cerrar">Cancelar</button><button class="btn" data-m="ok">Guardar</button></div>`, {
    abrir: () => {
      $('#d-foto').onchange = ev => {
        const f = ev.target.files[0]; if (!f) return;
        $('#d-prev').innerHTML = '<span class="vacio" style="padding:0">Preparando la foto…</span>';
        comprimir(f).then(url => { foto = url; $('#d-prev').innerHTML = `<img src="${url}" style="max-width:160px;border-radius:10px">`; })
          .catch(() => { $('#d-prev').innerHTML = '<span class="vacio">No pude leer esa foto.</span>'; });
      };
      const q = $('#d-quitar'); if (q) q.onclick = () => { quitar = true; $('#d-prev').innerHTML = '<span class="vacio" style="padding:0">La foto se quitará al guardar.</span>'; };
    },
    ok: () => {
      const texto = $('#d-texto').value.trim(); if (!texto) { aviso('Falta el texto'); return false; }
      const d = { id: e ? e.id : '', creado: e ? e.creado : '', fotoId: e ? e.fotoId : '', fecha: $('#d-fecha').value, titulo: $('#d-tit').value.trim(), texto, fotoBase64: foto, quitarFoto: quitar };
      const local = Object.assign({}, e || {}, { id: d.id || 'tmp' + Date.now(), fecha: d.fecha, titulo: d.titulo, texto: d.texto, fotoId: quitar ? '' : (e ? e.fotoId : '') });
      S.diario = S.diario.filter(x => x.id !== local.id).concat(local); S.diarioSel = local.id; render();
      if (foto) aviso('Subiendo la foto…');
      api('guardarEntrada', d).then(l => { S.diario = l; const n = l.find(x => x.fecha === d.fecha && x.texto === texto); if (n) S.diarioSel = n.id; render(); aviso('Entrada guardada ✓'); })
        .catch(() => { S.diario = S.diario.filter(x => x !== local); if (e) S.diario.push(e); render(); abrirEntrada(Object.assign({}, local, { id: d.id, fotoId: e ? e.fotoId : '' })); });
    },
    borrar: () => {
      if (!confirm('¿Borrar esta entrada del diario?')) return false;
      api('borrarEntrada', e.id).then(l => { S.diario = l; S.diarioSel = null; render(); aviso('Entrada borrada'); });
    },
  });
}

function numPrecio(p) { const n = Number(String(p || '').replace(/[^\d]/g, '')); return isFinite(n) ? n : 0; }
function vWishlist() {
  const total = S.wishlist.reduce((s, w) => s + numPrecio(w.precio), 0);
  const fmt = n => '$' + String(n).replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  const lista = S.wishlist.slice().reverse();
  const cards = lista.map(w => `<div class="w-card">
      <div class="foto">${w.imagen ? `<img src="${esc(w.imagen)}" alt="" referrerpolicy="no-referrer" onerror="this.src='${IMG.flor}';this.className='flor'">` : `<img class="flor" src="${IMG.flor}" alt="">`}</div>
      <div class="info"><span class="nom">${esc(w.titulo || 'Sin nombre')}</span><span class="tienda">${esc(w.tienda)}</span>
        <div class="pie"><span class="precio">${esc(w.precio || '—')}</span>${w.url ? `<a href="${esc(w.url)}" target="_blank" rel="noopener" style="font-size:13px;font-weight:700;text-decoration:none">Abrir →</a>` : ''}</div></div>
      <div class="herr"><button data-a="editar-wish" data-v="${w.id}" aria-label="Editar">✎</button><button data-a="borrar-wish" data-v="${w.id}" aria-label="Borrar">×</button></div>
    </div>`).join('');
  const toggle = `<div class="seg"><button data-a="wish-vista" data-v="grid" class="${S.wishVista === 'grid' ? 'on' : ''}">Cuadrícula</button><button data-a="wish-vista" data-v="lista" class="${S.wishVista === 'lista' ? 'on' : ''}">Lista</button></div>`;
  const form = `<form data-f="wish" style="display:flex;gap:8px;flex:1;max-width:560px"><input class="campo" name="url" placeholder="Link del producto" autocomplete="off" inputmode="url"><button class="btn" type="submit">Agregar</button></form>`;
  const cuerpo = lista.length ? `<div class="${S.wishVista === 'grid' ? 'w-grid' : 'w-lista'}">${cards}</div>` : '<div class="vacio" style="padding:20px">Sin productos</div>';
  if (esMovil()) {
    return cabMovil('Wishlist') + `<div style="padding:0 16px 10px">${form}</div>
      <div class="fila" style="padding:0 16px 12px 20px"><span style="font-size:13px;font-weight:600;color:var(--suave)">${lista.length} cosas · ${fmt(total)}</span>${toggle}</div>${cuerpo}`;
  }
  return `<div class="fila" style="margin-bottom:20px;flex-wrap:wrap">
      <div style="display:flex;align-items:baseline;gap:14px"><h1 class="titulo" style="font-size:28px">Wishlist</h1><span style="font-size:14px;font-weight:600;color:var(--suave)">${lista.length} cosas · ${fmt(total)}</span></div>
      <div style="display:flex;gap:12px;align-items:center;flex:1;justify-content:flex-end">${form}${toggle}</div></div>${cuerpo}`;
}

function abrirWish(w) {
  modal(`<h2 class="titulo">Editar</h2>
    <label>Nombre<input type="text" id="w-tit" value="${esc(w.titulo)}"></label>
    <div class="dos-c"><label>Precio<input type="text" id="w-precio" value="${esc(w.precio)}" placeholder="$19.990"></label><label>Tienda<input type="text" id="w-tienda" value="${esc(w.tienda)}"></label></div>
    <label>Link de la foto<input type="url" id="w-img" value="${esc(w.imagen)}" placeholder="https://…"></label>
    <label>Link del producto<input type="url" id="w-url" value="${esc(w.url)}"></label>
    <div class="botones"><button class="btn sec" data-m="cerrar">Cancelar</button><button class="btn" data-m="ok">Guardar</button></div>`, {
    ok: () => {
      const d = { id: w.id, creado: w.creado, titulo: $('#w-tit').value.trim(), precio: $('#w-precio').value.trim(), tienda: $('#w-tienda').value.trim(), imagen: $('#w-img').value.trim(), url: $('#w-url').value.trim() };
      const antes = Object.assign({}, w); Object.assign(w, d); render();
      api('editarWish', d).then(l => { S.wishlist = l; render(); aviso('Guardado ✓'); })
        .catch(() => { Object.assign(w, antes); render(); abrirWish(Object.assign({}, antes, d)); });
    },
  });
}

function pintarPill() {
  const c = S.cancion;
  $('#pill-t').textContent = c ? c.nombre : 'Música';
  $('#pill-a').textContent = c ? c.artista : '';
  if (c && c.img) $('#pill-cover').innerHTML = `<img src="${esc(c.img)}" alt="">`;
}
function ponerCancion(c, cargar) {
  S.cancion = c; pintarPill();
  if (cargar) $('#reproductor').innerHTML = `<iframe src="https://open.spotify.com/embed/track/${encodeURIComponent(c.id)}?utm_source=generator&theme=0" allow="autoplay; clipboard-write; encrypted-media; fullscreen; picture-in-picture" loading="lazy"></iframe>`;
}
function pintarResultados() {
  const dur = ms => Math.floor(ms / 60000) + ':' + String(Math.floor(ms / 1000) % 60).padStart(2, '0');
  $('#res-musica').innerHTML = S.resultados.map((r, i) => `<button class="res ${S.cancion && S.cancion.id === r.id ? 'on' : ''}" data-a="tocar" data-v="${i}">
    ${r.img ? `<img src="${esc(r.img)}" alt="">` : '<span class="ph"></span>'}<span class="t"><b>${esc(r.nombre)}</b><span>${esc(r.artista)}</span></span>
    <span style="font-size:12px;color:var(--suave)">${dur(r.dur)}</span><span class="redondo" style="width:34px;height:34px">${ICON.play}</span></button>`).join('')
    || (S.spotify ? '' : '<div class="vacio">Falta conectar Spotify</div>');
}

let accionesModal = null;
function modal(html, acciones) {
  accionesModal = acciones || {};
  $('#capa').innerHTML = `<div class="velo" id="velo"><div class="modal" role="dialog">${html}</div></div>`;
  if (accionesModal.abrir) accionesModal.abrir();
}
function cerrarModal() { $('#capa').innerHTML = ''; accionesModal = null; eventosPendientes(); }
document.addEventListener('click', ev => {
  if (ev.target.id === 'velo') { cerrarModal(); return; }
  const b = ev.target.closest('[data-m]');
  if (b && accionesModal) {
    const m = b.dataset.m;
    if (m === 'cerrar') { cerrarModal(); return; }
    const r = accionesModal[m] ? accionesModal[m]() : undefined;
    if (r !== false) cerrarModal();
  }
});
document.addEventListener('keydown', ev => { if (ev.key === 'Escape') { cerrarModal(); $('#panel-musica').classList.add('cerrado'); } });

const ACC = {
  ir: v => { S.vista = v; window.scrollTo(0, 0); render(); },
  modo: v => { S.modo = v; render(); },
  nav: v => {
    const n = +v;
    if (S.modo === 'semana') S.fecha = masDias(S.fecha, n * (esMovil() ? 3 : 7));
    else S.fecha = new Date(S.fecha.getFullYear(), S.fecha.getMonth() + n, 1);
    render();
  },
  hoy: () => { S.fecha = hoy0(); render(); },
  'dia-sel': v => { S.fecha = deYmd(v); render(); },
  'dia-ir': v => { S.fecha = deYmd(v); S.modo = 'semana'; render(); },
  'dia-nuevo': v => {
    if (recienCerrada) return;
    S.borrador = { ini: conHora(deYmd(v), '09:00'), fn: conHora(deYmd(v), '10:00') };
    render(); abrirMini();
  },
  'nuevo-evento': () => abrirEvento(null),
  'editar-evento': v => { const e = evPorKey(v); if (e) abrirEvento(e); },
  'ver-pendientes': () => modal(`<div class="fila"><span></span><button class="redondo" data-m="cerrar" aria-label="Cerrar">×</button></div><div id="pend-modal" style="margin:-30px -20px -10px">${vPendientes()}</div>`),
  tarea: v => { const p = S.pendientes.find(x => x.id === v); p.hecho = !p.hecho; refrescarPend(); api('marcarPendiente', v, p.hecho).then(l => { S.pendientes = l; refrescarPend(); }); },
  'tarea-x': v => { S.pendientes = S.pendientes.filter(x => x.id !== v); refrescarPend(); api('borrarPendiente', v).then(l => { S.pendientes = l; refrescarPend(); }); },
  'limpiar-hechas': () => { S.pendientes = S.pendientes.filter(x => !x.hecho); refrescarPend(); api('limpiarPendientesHechos').then(l => { S.pendientes = l; refrescarPend(); }); },
  'reg-modo': v => { S.regModo = v; render(); },
  'reg-dia': v => { S.regFecha = deYmd(v); S.regMes = S.regFecha; if ($('#velo')) cerrarModal(); render(); },
  'reg-dia-mes': v => {
    S.regMes = new Date(S.regMes.getFullYear(), S.regMes.getMonth() + +v, 1);
    if ($('#velo')) ACC['reg-calendario'](); else render();
  },
  'reg-sem': v => { S.regFecha = masDias(S.regFecha, +v); S.regMes = S.regFecha; render(); },
  'reg-calendario': () => modal(`<div class="fila"><h2 class="titulo">Elegir fecha</h2><button class="btn sec" data-m="cerrar">Listo</button></div>${minical(S.regMes, S.regFecha, 'reg-dia', diasConReg())}
      <div class="fila" style="justify-content:flex-end"><button class="btn sec" data-a="reg-dia" data-v="${ymd(hoy0())}">Ir a hoy</button></div>`),
  'nuevo-reg': () => abrirRegistro(null),
  'editar-reg': v => abrirRegistro(S.registro.find(r => r.id === v)),
  'borrar-reg': v => borrarRegistroConDeshacer(v),
  'ver-nino': v => { S.regNino = v; S.regFiltroMes = ''; render(); },
  'nino-volver': () => { S.regNino = null; render(); },
  'nino-mes': v => { S.regFiltroMes = v; render(); },
  'nuevo-nino': () => modal(`<h2 class="titulo">Agregar niño</h2><label>Nombre<input type="text" id="n-nom" placeholder="Ej: Tomás"></label>
      <div class="botones"><button class="btn sec" data-m="cerrar">Cancelar</button><button class="btn" data-m="ok">Agregar</button></div>`, {
    abrir: () => setTimeout(() => $('#n-nom').focus(), 50),
    ok: () => { const n = $('#n-nom').value.trim(); if (!n) return false; api('agregarNino', n).then(l => { S.ninos = l; render(); aviso(n + ' agregado ✓'); }); },
  }),
  'nueva-entrada': () => abrirEntrada(null),
  'ver-entrada': v => { S.diarioSel = v; render(); },
  'editar-entrada': v => abrirEntrada(S.diario.find(e => e.id === v)),
  'wish-vista': v => { S.wishVista = v; render(); },
  'editar-wish': v => abrirWish(S.wishlist.find(w => w.id === v)),
  'borrar-wish': v => {
    const w = S.wishlist.find(x => x.id === v); if (!confirm('¿Quitar "' + (w.titulo || 'esto') + '" de la wishlist?')) return;
    S.wishlist = S.wishlist.filter(x => x.id !== v); render(); api('borrarWish', v).then(l => { S.wishlist = l; render(); });
  },
  musica: () => { $('#panel-musica').classList.toggle('cerrado'); if (!$('#panel-musica').classList.contains('cerrado')) setTimeout(() => $('#q-musica').focus(), 50); },
  tocar: v => { const c = S.resultados[+v]; ponerCancion(c, true); pintarResultados(); api('guardarCancion', c); },
};
function refrescarPend() {
  if (S.vista === 'agenda') render();
  const pm = $('#pend-modal'); if (pm) pm.innerHTML = vPendientes();
}

document.addEventListener('click', ev => {
  const b = ev.target.closest('[data-a],[data-ir]');
  if (!b) {
    const col = ev.target.closest('.col');
    if (col && !ev.target.closest('.ev') && ultimoPuntero !== 'mouse') {
      const r = col.getBoundingClientRect(), H = alto();
      const mins = HINI * 60 + Math.floor((ev.clientY - r.top) / H * 2) * 30;
      const d = deYmd(col.dataset.col); d.setHours(0, mins, 0, 0);
      abrirEvento(null, d);
    }
    return;
  }
  if (b.dataset.ir) { ACC.ir(b.dataset.ir); return; }
  const f = ACC[b.dataset.a]; if (f) { ev.stopPropagation(); f(b.dataset.v); }
});
document.addEventListener('click', ev => {
  const el = ev.target.closest('.ev'); if (!el) return;
  if (ultimoPuntero === 'mouse') return;
  const e = evPorKey(el.dataset.ev); if (e) abrirEvento(e);
});
document.addEventListener('submit', ev => {
  const f = ev.target; ev.preventDefault();
  if (f.dataset.f === 'tarea') {
    const t = f.t.value.trim(); if (!t) return;
    f.t.value = '';
    S.pendientes.push({ id: 'tmp' + Date.now(), texto: t, hecho: false, creado: new Date().toISOString() });
    refrescarPend();
    api('agregarPendiente', t).then(l => { S.pendientes = l; refrescarPend(); })
      .catch(() => { S.pendientes = S.pendientes.filter(p => p.texto !== t || !String(p.id).startsWith('tmp')); refrescarPend(); const i = document.querySelector('form[data-f="tarea"] [name="t"]'); if (i && !i.value) i.value = t; });
  }
  if (f.dataset.f === 'wish') {
    const url = f.url.value.trim(); if (!url) return;
    f.url.value = ''; aviso('Buscando el producto…');
    api('agregarWish', url).then(r => {
      S.wishlist = r.lista; render();
      if (!r.item.titulo || !r.item.precio || !r.item.imagen) { aviso('Faltan datos del producto'); abrirWish(r.item); }
      else aviso('Producto agregado ✓');
    });
  }
  if (f.id === 'f-musica') {
    const q = $('#q-musica').value.trim(); if (!q) return;
    $('#res-musica').innerHTML = '<div class="vacio">Buscando…</div>';
    api('buscarCanciones', q).then(r => { S.resultados = r; pintarResultados(); }).catch(() => { $('#res-musica').innerHTML = ''; });
  }
});
document.addEventListener('input', ev => {
  if (ev.target.dataset.input === 'busca-nino') {
    S.buscaNino = ev.target.value;
    const pos = ev.target.selectionStart; render();
    const i = document.querySelector('[data-input="busca-nino"]'); if (i) { i.focus(); i.setSelectionRange(pos, pos); }
  }
});
let eraMovil = esMovil();
window.addEventListener('resize', () => { if (esMovil() !== eraMovil) { eraMovil = esMovil(); render(); } });
const ocupada = () => !!$('#velo') || !!$('#mini') || !!arr || !!document.querySelector('.arrastrando') ||
  [...document.querySelectorAll('#main input[type="text"], #main input:not([type]), #main input[type="search"], #main input[type="url"], #main textarea')].some(i => i.value.trim() !== '' || i === document.activeElement);
let ultimoRefresco = Date.now();
let refrescando = false, ultimoUso = Date.now(), ultimosEventos = Date.now();
['pointerdown', 'pointermove', 'keydown', 'wheel', 'touchstart', 'scroll', 'focus'].forEach(t =>
  window.addEventListener(t, () => { ultimoUso = Date.now(); }, { passive: true, capture: true }));
function refrescarTodo() {
  if (document.hidden || refrescando || guardando || ocupada()) return;
  refrescando = true;
  const antes = cambios;
  const fin = () => { refrescando = false; ultimoRefresco = Date.now(); };
  google.script.run.withSuccessHandler(t => {
    fin();
    if (cambios !== antes || ocupada()) return;
    t.registro = t.registro.filter(x => !porBorrar.has(x.id));
    const nuevos = ['pendientes', 'ninos', 'registro', 'diario', 'wishlist'].filter(k => JSON.stringify(S[k]) !== JSON.stringify(t[k]));
    if (nuevos.length) {
      nuevos.forEach(k => { S[k] = t[k]; });
      const y = window.scrollY;
      render();
      window.scrollTo(0, y);
    }
    if (S.vista === 'agenda' && Date.now() - ultimosEventos > 30000) { ultimosEventos = Date.now(); cargarEventos(true); }
  }).withFailureHandler(fin).getTodo();
}
setInterval(() => {
  const cada = Date.now() - ultimoUso < 3 * 60000 ? 5000 : 30000;
  if (Date.now() - ultimoRefresco >= cada) refrescarTodo();
}, 1000);
document.addEventListener('visibilitychange', () => { if (!document.hidden) { ultimoUso = Date.now(); refrescarTodo(); } });
window.addEventListener('focus', refrescarTodo);

$('#logo-flor').src = IMG.flor;
function guardarLugar() {
  try { google.script.history.replace(null, { v: S.vista, m: S.modo, r: S.regModo }); } catch (e) {}
}
function arrancar() {
  const listo = t => {
    Object.assign(S, t);
    S.cargando = false;
    if (S.cancion) ponerCancion(S.cancion, true);
    pintarResultados();
    render();
  };
  if (typeof DATOS_INICIALES !== 'undefined' && DATOS_INICIALES) { listo(DATOS_INICIALES); return; }
  try { const c = JSON.parse(localStorage.getItem('cuaderno_rapido') || 'null'); if (c) { S.pendientes = c.pendientes || []; S.wishlist = c.wishlist || []; } } catch (e) {}
  S.cargando = true;
  render();
  api('getTodo').then(listo);
}
try {
  google.script.url.getLocation(loc => {
    const p = (loc && loc.parameter) || {};
    if (['agenda', 'registro', 'diario', 'wishlist'].includes(p.v)) S.vista = p.v;
    if (['semana', 'mes'].includes(p.m)) S.modo = p.m;
    if (['dia', 'nino'].includes(p.r)) S.regModo = p.r;
    arrancar();
  });
} catch (e) { arrancar(); }

var des = null, entrada = 0;
document.addEventListener('touchstart', ev => {
  const el = ev.target.closest('[data-swipe]');
  des = el ? { el, x: ev.touches[0].clientX, y: ev.touches[0].clientY, dx: 0, modo: null } : null;
  if (des) el.style.transition = 'none';
}, { passive: true });
document.addEventListener('touchmove', ev => {
  if (!des) return;
  const dx = ev.touches[0].clientX - des.x, dy = ev.touches[0].clientY - des.y;
  if (!des.modo && Math.abs(dx) + Math.abs(dy) > 10) des.modo = Math.abs(dx) > Math.abs(dy) ? 'h' : 'v';
  if (des.modo !== 'h') return;
  des.dx = dx;
  des.el.style.transform = `translateX(${dx}px)`;
  des.el.style.opacity = String(1 - Math.min(Math.abs(dx) / 500, 0.4));
}, { passive: true });
document.addEventListener('touchend', () => {
  if (!des) return;
  const { el, dx, modo } = des; des = null;
  if (modo !== 'h') return;
  el.style.transition = 'transform .18s ease-out, opacity .18s ease-out';
  if (Math.abs(dx) < 60) { el.style.transform = ''; el.style.opacity = ''; return; }
  const dir = dx < 0 ? 1 : -1;
  el.style.transform = `translateX(${-dir * el.offsetWidth}px)`; el.style.opacity = '0';
  setTimeout(() => {
    entrada = dir;
    if (el.dataset.swipe === 'agenda') ACC.nav(String(dir));
    else ACC['reg-sem'](String(dir * 7));
  }, 170);
}, { passive: true });
function animarEntrada() {
  if (!entrada) return;
  const el = document.querySelector('[data-swipe]');
  const dir = entrada; entrada = 0;
  if (!el) return;
  el.style.transition = 'none';
  el.style.transform = `translateX(${dir * el.offsetWidth * 0.5}px)`; el.style.opacity = '0';
  requestAnimationFrame(() => requestAnimationFrame(() => {
    el.style.transition = 'transform .22s ease-out, opacity .22s ease-out';
    el.style.transform = ''; el.style.opacity = '';
  }));
}

let toque = null;
document.addEventListener('touchstart', ev => {
  if (S.vista !== 'agenda' || !ev.target.closest('#main .card') || ev.target.closest('.ev') || ev.target.closest('[data-swipe]')) { toque = null; return; }
  toque = { x: ev.touches[0].clientX, y: ev.touches[0].clientY };
}, { passive: true });
document.addEventListener('touchend', ev => {
  if (!toque) return;
  const dx = ev.changedTouches[0].clientX - toque.x, dy = ev.changedTouches[0].clientY - toque.y;
  toque = null;
  if (Math.abs(dx) > 60 && Math.abs(dx) > Math.abs(dy) * 1.5) ACC.nav(dx < 0 ? '1' : '-1');
}, { passive: true });
