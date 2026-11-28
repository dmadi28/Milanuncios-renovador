// ==UserScript==
// @name         Milanuncios - Renovador
// @name:es      Milanuncios - Renovador
// @name:en      Milanuncios - Ad Renewer
// @namespace    https://github.com/dmadi28/Milanuncios-renovador
// @version      1.0
// @author       David Maestre Díaz
// @license      MIT
// @description  Renueva en ciclo los anuncios más antiguos (última página) con panel, estadísticas, historial, programación diaria y más
// @description:en  Cyclically renews your oldest Milanuncios ads (last page) with a panel, stats, history, daily scheduling and more
// @homepageURL  https://github.com/dmadi28/Milanuncios-renovador
// @supportURL   https://github.com/dmadi28/Milanuncios-renovador/issues
// @updateURL    https://raw.githubusercontent.com/dmadi28/Milanuncios-renovador/main/milanuncios_renovador_v1.js
// @downloadURL  https://raw.githubusercontent.com/dmadi28/Milanuncios-renovador/main/milanuncios_renovador_v1.js
// @match        https://www.milanuncios.com/mis-anuncios*
// @grant        none
// ==/UserScript==

/*!
 * Milanuncios - Renovador
 * Creado por David Maestre Díaz
 */
(function () {
  'use strict';

  // =====================================================================
  //  CONFIGURACIÓN
  // =====================================================================
  const K_RESUME = 'mnr_resume';   // sessionStorage: marca para continuar tras recargar
  const K_ESTADO = 'mnr_estado';   // sessionStorage: estado de la ejecución en curso
  const K_CFG = 'mnr_cfg';         // localStorage: opciones
  const K_HIST = 'mnr_hist';       // localStorage: historial de ejecuciones
  const K_PROG = 'mnr_prog_dia';   // localStorage: día en que ya se lanzó la programación

  const SEL_TRIGGER = 'button.ma-AdCardV2-complexButtonTrigger';
  const SEL_RENOVAR = 'button.ma-AdCardV2-complexButton--renew';

  const VELOCIDADES = {
    lento:  { nombre: 'Lento',              min: 600, max: 1500, aviso: 1200 },
    normal: { nombre: 'Normal',             min: 300, max: 700,  aviso: 900 },
    rapido: { nombre: 'Rápido',             min: 100, max: 300,  aviso: 600 },
    turbo:  { nombre: 'Turbo (más riesgo)', min: 30,  max: 100,  aviso: 350 },
  };

  const CFG_DEF = {
    vel: 'rapido',
    sonido: true,
    notif: false,
    despierto: true,
    confeti: true,
    progOn: false,
    progHora: '09:00',
  };

  const MAX_PASADAS = 500;
  const MAX_NAVEGACIONES = 40;
  const AVISO_MIN_HORAS = 6;       // avisa si repites antes de estas horas
  const ICONOS = { r: '✅', a: 'ℹ️', s: '➖', sim: '🔎' };

  // =====================================================================
  //  UTILIDADES BÁSICAS
  // =====================================================================
  const esperar = (ms) => new Promise((r) => setTimeout(r, ms));

  async function esperarHasta(cond, max = 2000) {
    const t0 = Date.now();
    while (Date.now() - t0 < max) {
      if (cond()) return true;
      await esperar(40);
    }
    return false;
  }

  const mkStore = (s) => ({
    get: (k) => { try { return s().getItem(k); } catch (e) { return null; } },
    set: (k, v) => { try { s().setItem(k, v); } catch (e) {} },
    del: (k) => { try { s().removeItem(k); } catch (e) {} },
  });
  const ses = mkStore(() => sessionStorage);
  const loc = mkStore(() => localStorage);

  function json(txt, def) {
    try { const v = JSON.parse(txt); return v == null ? def : v; } catch (e) { return def; }
  }

  const cfg = Object.assign({}, CFG_DEF, json(loc.get(K_CFG), {}));
  const guardarCfg = () => loc.set(K_CFG, JSON.stringify(cfg));
  const VEL = () => VELOCIDADES[cfg.vel] || VELOCIDADES.rapido;
  const pausa = () => esperar(VEL().min + Math.random() * (VEL().max - VEL().min));

  function fmt(seg) {
    const h = Math.floor(seg / 3600);
    const m = Math.floor((seg % 3600) / 60);
    const s = seg % 60;
    const ss = String(s).padStart(2, '0');
    return h > 0 ? `${h}:${String(m).padStart(2, '0')}:${ss}` : `${m}:${ss}`;
  }

  function el(tag, attrs = {}, ...hijos) {
    const e = document.createElement(tag);
    for (const [k, v] of Object.entries(attrs)) {
      if (k === 'style') e.style.cssText = v;
      else if (k.startsWith('on')) e.addEventListener(k.slice(2), v);
      else e[k] = v;
    }
    for (const h of hijos) e.append(h);
    return e;
  }

  // =====================================================================
  //  ESTADO
  // =====================================================================
  const tituloOriginal = document.title;
  let corriendo = false;
  let pausado = false;
  let parar = false;
  let simular = false;
  let estado = null;      // ejecución en curso
  let ultimo = null;      // última ejecución terminada (para ver/descargar)
  let tick = null;
  let lock = null;
  let ui = {};

  const nuevoEstado = () => ({ r: 0, a: 0, s: 0, sim: 0, pags: 0, t0: Date.now(), log: [], simular });
  const guardarEstado = () => ses.set(K_ESTADO, JSON.stringify(estado));

  // =====================================================================
  //  PÁGINA: ANUNCIOS, MENÚS Y POPUPS
  // =====================================================================
  const triggers = () => Array.from(document.querySelectorAll(SEL_TRIGGER));
  const renovarAbierto = () => document.querySelector(SEL_RENOVAR);
  const hayCaptcha = () => /captcha|no soy un robot/i.test(document.body.innerText);
  const tituloDe = (t) => (t.getAttribute('aria-label') || '').replace(/^Más opciones de:\s*/i, '');

  function claves() {
    const vistos = {};
    return triggers().map((t) => {
      const label = t.getAttribute('aria-label') || '';
      vistos[label] = (vistos[label] || 0) + 1;
      return { el: t, key: label + '#' + vistos[label] };
    });
  }

  async function cerrarMenu(trigger) {
    if (renovarAbierto()) {
      trigger.click();
      await esperarHasta(() => !renovarAbierto(), 800);
    }
    if (renovarAbierto()) {
      document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
      await esperarHasta(() => !renovarAbierto(), 800);
    }
  }

  function botonAviso() {
    const sel =
      '[role="dialog"], [role="alertdialog"], [class*="Modal"], [class*="modal"], [class*="Dialog"], [class*="Popup"]';
    for (const d of document.querySelectorAll(sel)) {
      if (/€|pagar|comprar|precio/i.test(d.innerText)) continue;
      const b = Array.from(d.querySelectorAll('button')).find(
        (x) =>
          /^\s*(aceptar|entendido|confirmar|continuar|ok)\s*$/i.test(x.textContent) &&
          x.offsetParent !== null
      );
      if (b) return b;
    }
    return null;
  }

  async function cerrarAviso(espera) {
    if (!(await esperarHasta(botonAviso, espera))) return false;
    botonAviso().click();
    await esperarHasta(() => !botonAviso(), 1000);
    return true;
  }

  // =====================================================================
  //  PAGINACIÓN
  // =====================================================================
  const esParamPagina = (k) => /pag|page|^p$/i.test(k);

  function paginaActual() {
    const u = new URL(location.href);
    for (const [k, v] of u.searchParams) {
      const n = parseInt(v, 10);
      if (esParamPagina(k) && n > 0) return n;
    }
    const act = document.querySelector(
      '[aria-current="page"], [class*="agination"] [class*="active" i], ' +
        '[class*="agination"] [class*="selected" i], [class*="agination"] [class*="current" i]'
    );
    if (act) {
      const n = parseInt(act.textContent, 10);
      if (n > 0) return n;
    }
    return 1;
  }

  function itemsPaginacion() {
    return Array.from(document.querySelectorAll('[class*="agination"], nav')).flatMap((c) =>
      Array.from(c.querySelectorAll('a, button'))
    );
  }

  function numerosPaginacion() {
    return itemsPaginacion()
      .map((e) => {
        const t = e.textContent.trim();
        return { e, n: /^\d+$/.test(t) ? parseInt(t, 10) : 0 };
      })
      .filter((x) => x.n > 0);
  }

  function siguienteHabilitado() {
    return Array.from(
      document.querySelectorAll('a[rel="next"], [aria-label*="iguiente" i], [aria-label*="next" i]')
    ).find(
      (e) =>
        e.closest('nav, [class*="agination"]') &&
        !e.disabled &&
        e.getAttribute('aria-disabled') !== 'true'
    );
  }

  function esUltimaPagina(pag) {
    const max = Math.max(0, ...numerosPaginacion().map((x) => x.n));
    return max <= pag && !siguienteHabilitado();
  }

  async function irAPagina(objetivo, elemento) {
    const urlAntes = location.href;
    const primero = triggers()[0];
    const labelAntes = primero ? primero.getAttribute('aria-label') : '';

    guardarEstado();
    ses.set(K_RESUME, String(Date.now()));

    let accion = false;
    const u = new URL(location.href);
    const clave = Array.from(u.searchParams.keys()).find(
      (k) => esParamPagina(k) && parseInt(u.searchParams.get(k), 10) > 0
    );
    if (clave) {
      u.searchParams.set(clave, String(objetivo));
      accion = true;
      location.href = u.toString();
    } else if (elemento) {
      elemento.click();
      accion = true;
    }

    if (!accion) {
      ses.del(K_RESUME);
      return false;
    }

    // Si la web recarga, el script se detiene aquí y se reanuda solo en la página nueva.
    const cambio = await esperarHasta(() => {
      if (location.href !== urlAntes) return true;
      const p = triggers()[0];
      return !!p && p.getAttribute('aria-label') !== labelAntes;
    }, 8000);
    if (!cambio) {
      ses.del(K_RESUME);
      return false;
    }

    if (labelAntes) {
      const nuevo = await esperarHasta(() => {
        const p = triggers()[0];
        return !!p && p.getAttribute('aria-label') !== labelAntes;
      }, 6000);
      if (!nuevo) {
        await esperar(4000);
        ses.del(K_RESUME);
        return false;
      }
    }

    ses.del(K_RESUME);
    await esperarHasta(() => triggers().length > 0, 6000);
    await esperar(600);
    return true;
  }

  // =====================================================================
  //  EXTRAS: SONIDO, NOTIFICACIÓN, CONFETI, PANTALLA ENCENDIDA, CSV
  // =====================================================================
  function pitido() {
    try {
      const ctx = new (window.AudioContext || window.webkitAudioContext)();
      [660, 880].forEach((f, i) => {
        const o = ctx.createOscillator();
        const g = ctx.createGain();
        o.frequency.value = f;
        g.gain.value = 0.15;
        o.connect(g);
        g.connect(ctx.destination);
        o.start(ctx.currentTime + i * 0.18);
        o.stop(ctx.currentTime + i * 0.18 + 0.15);
      });
    } catch (e) {}
  }

  function confeti() {
    try {
      const c = el('canvas', {
        style: 'position:fixed;left:0;top:0;width:100%;height:100%;pointer-events:none;z-index:100000;',
      });
      c.width = innerWidth;
      c.height = innerHeight;
      document.body.appendChild(c);
      const g = c.getContext('2d');
      const cols = ['#22c55e', '#f59e0b', '#3b82f6', '#ef4444', '#a855f7', '#eab308'];
      const ps = Array.from({ length: 140 }, () => ({
        x: Math.random() * c.width,
        y: -20 - Math.random() * c.height * 0.5,
        vx: (Math.random() - 0.5) * 4,
        vy: 2 + Math.random() * 4,
        s: 5 + Math.random() * 6,
        c: cols[Math.floor(Math.random() * cols.length)],
        a: Math.random() * 6,
      }));
      let f = 0;
      (function paso() {
        g.clearRect(0, 0, c.width, c.height);
        ps.forEach((p) => {
          p.x += p.vx; p.y += p.vy; p.a += 0.1;
          g.save();
          g.translate(p.x, p.y);
          g.rotate(p.a);
          g.fillStyle = p.c;
          g.fillRect(-p.s / 2, -p.s / 2, p.s, p.s * 0.6);
          g.restore();
        });
        if (++f < 180) requestAnimationFrame(paso);
        else c.remove();
      })();
    } catch (e) {}
  }

  async function pedirDespierto() {
    try {
      if (navigator.wakeLock) lock = await navigator.wakeLock.request('screen');
    } catch (e) {}
  }
  function liberarDespierto() {
    try { if (lock) { lock.release(); lock = null; } } catch (e) {}
  }

  function resumenTexto(e) {
    const seg = Math.max(1, Math.round(((e.fin || Date.now()) - e.t0) / 1000));
    return (
      `Renovador Milanuncios: ${e.r} renovados, ${e.a} con aviso, ${e.s} sin opción ` +
      `en ${fmt(seg)} (${e.pags} pasadas).`
    );
  }

  function descargarCSV() {
    const e = estado || ultimo;
    if (!e || !e.log.length) { alert('Todavía no hay anuncios en el registro.'); return; }
    const tipos = { r: 'renovado', a: 'ya renovado (aviso)', s: 'sin opción', sim: 'renovable (simulación)' };
    const filas = [['hora', 'resultado', 'anuncio']].concat(
      e.log.map(([t, ti, ts]) => [new Date(ts).toLocaleString('es-ES'), tipos[t] || t, ti])
    );
    const csv =
      '\ufeff' +
      filas.map((f) => f.map((c) => '"' + String(c).replace(/"/g, '""') + '"').join(';')).join('\r\n');
    const d = new Date();
    const nombre =
      'milanuncios_' + d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' +
      String(d.getDate()).padStart(2, '0') + '.csv';
    const a = el('a', {
      href: URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' })),
      download: nombre,
    });
    document.body.appendChild(a);
    a.click();
    a.remove();
  }

  async function copiarResumen() {
    const e = estado || ultimo;
    if (!e) { alert('Todavía no hay nada que copiar.'); return; }
    try {
      await navigator.clipboard.writeText(resumenTexto(e));
      estadoTxt('Resumen copiado 📋');
    } catch (err) {
      alert(resumenTexto(e));
    }
  }

  // =====================================================================
  //  INTERFAZ
  // =====================================================================
  const estiloBtn = (color) =>
    `flex:1;padding:8px 10px;background:${color};color:#fff;border:none;border-radius:8px;` +
    'font-size:13px;cursor:pointer;';
  const estiloMini =
    'flex:1;padding:5px 6px;background:#374151;color:#e5e7eb;border:none;border-radius:6px;' +
    'font-size:11px;cursor:pointer;';

  function estadoTxt(t) { if (ui.estado) ui.estado.textContent = t; }
  function progreso(f) { if (ui.barra) ui.barra.style.width = Math.round(Math.max(0, Math.min(1, f)) * 100) + '%'; }

  function pintar() {
    if (!ui.stats) return;
    const e = estado || ultimo;
    if (!e) { ui.stats.textContent = 'Sin ejecuciones todavía'; return; }
    const seg = Math.max(1, Math.round(((e.fin || Date.now()) - e.t0) / 1000));
    const apm = (e.r / (seg / 60)).toFixed(1);
    ui.stats.innerHTML =
      `✅ <b>${e.r}</b> renovados · ℹ️ ${e.a} con aviso · ➖ ${e.s} sin opción<br>` +
      `🔁 ${e.pags} pasadas · ⏱ ${fmt(seg)} · ⚡ ${apm}/min` +
      (e.sim ? `<br>🔎 ${e.sim} renovables (simulación)` : '');
  }

  function añadirLinea(tipo, titulo) {
    if (!ui.log) return;
    ui.log.appendChild(
      el('div', { style: 'white-space:nowrap;overflow:hidden;text-overflow:ellipsis;' }, `${ICONOS[tipo] || ''} ${titulo}`)
    );
    while (ui.log.childNodes.length > 60) ui.log.removeChild(ui.log.firstChild);
    ui.log.scrollTop = ui.log.scrollHeight;
  }

  function pintarHistorial() {
    if (!ui.hist) return;
    const hist = json(loc.get(K_HIST), []);
    const filas = hist.length
      ? hist.map((h) =>
          el(
            'div',
            { style: 'padding:3px 0;border-bottom:1px solid #374151;' },
            new Date(h.fin).toLocaleString('es-ES', {
              day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit',
            }) + ` · ${h.r} ren · ${h.a} av · ${h.s} s/o · ${fmt(h.dur)} · ${h.motivo}`
          )
        )
      : [el('div', {}, 'Sin historial todavía')];
    ui.hist.replaceChildren(...filas);
  }

  function mostrarEjecucion(on) {
    if (!ui.btnIniciar) return;
    ui.btnIniciar.style.display = on ? 'none' : 'block';
    ui.btnPausar.style.display = on ? 'block' : 'none';
    ui.btnParar.style.display = on ? 'block' : 'none';
    ui.btnPausar.textContent = 'Pausar';
  }

  function casilla(texto, clave, extra) {
    const c = el('input', {
      type: 'checkbox',
      checked: !!cfg[clave],
      onchange: (ev) => {
        cfg[clave] = ev.target.checked;
        guardarCfg();
        if (extra) extra(ev.target.checked);
      },
    });
    return el('label', { style: 'display:flex;gap:6px;align-items:center;margin:2px 0;' }, c, texto);
  }

  function crearPanel() {
    if (document.getElementById('mnr-panel')) return;

    ui.estado = el('div', { style: 'font-weight:600;margin:0 0 6px;' }, 'Listo');
    ui.barra = el('div', { style: 'height:100%;width:0;background:#22c55e;transition:width .15s;' });
    const barraWrap = el(
      'div',
      { style: 'height:6px;background:#374151;border-radius:3px;overflow:hidden;' },
      ui.barra
    );
    ui.stats = el('div', { style: 'margin:8px 0;line-height:1.55;' });

    ui.btnIniciar = el('button', { textContent: 'Iniciar', style: estiloBtn('#16a34a'), onclick: () => iniciar(false) });
    ui.btnPausar = el('button', { textContent: 'Pausar', style: estiloBtn('#f59e0b') + 'display:none;', onclick: alternarPausa });
    ui.btnParar = el('button', { textContent: 'Parar', style: estiloBtn('#dc2626') + 'display:none;', onclick: detener });
    const fila = el('div', { style: 'display:flex;gap:6px;' }, ui.btnIniciar, ui.btnPausar, ui.btnParar);

    ui.log = el('div', {
      style: 'height:92px;overflow:auto;background:#111827;border-radius:6px;padding:6px;margin:8px 0;font-size:11px;',
    });

    ui.hist = el('div', {
      style: 'display:none;max-height:120px;overflow:auto;background:#111827;border-radius:6px;padding:6px;margin-bottom:8px;font-size:11px;',
    });
    const filaMini = el(
      'div',
      { style: 'display:flex;gap:6px;' },
      el('button', {
        textContent: '📜 Historial',
        style: estiloMini,
        onclick: () => {
          const ver = ui.hist.style.display === 'none';
          ui.hist.style.display = ver ? 'block' : 'none';
          if (ver) pintarHistorial();
        },
      }),
      el('button', { textContent: '⬇️ CSV', style: estiloMini, onclick: descargarCSV }),
      el('button', { textContent: '📋 Copiar', style: estiloMini, onclick: copiarResumen })
    );

    const sel = el(
      'select',
      {
        style: 'background:#374151;color:#f9fafb;border:none;border-radius:6px;padding:3px 6px;',
        onchange: (ev) => { cfg.vel = ev.target.value; guardarCfg(); },
      },
      ...Object.entries(VELOCIDADES).map(([k, v]) =>
        el('option', { value: k, textContent: v.nombre, selected: cfg.vel === k })
      )
    );
    const hora = el('input', {
      type: 'time',
      value: cfg.progHora,
      style: 'background:#374151;color:#f9fafb;border:none;border-radius:6px;padding:2px 4px;',
      onchange: (ev) => { cfg.progHora = ev.target.value || '09:00'; guardarCfg(); },
    });
    const opciones = el(
      'details',
      { style: 'margin-top:8px;' },
      el('summary', { style: 'cursor:pointer;' }, 'Opciones'),
      el('div', { style: 'margin-top:6px;' },
        el('div', { style: 'display:flex;gap:8px;align-items:center;margin-bottom:4px;' }, 'Velocidad', sel),
        casilla('Sonido al terminar', 'sonido'),
        casilla('Notificación de escritorio', 'notif', (on) => {
          if (on && 'Notification' in window && Notification.permission === 'default') Notification.requestPermission();
        }),
        casilla('Mantener pantalla encendida', 'despierto'),
        casilla('Confeti al completar 🎉', 'confeti'),
        el('label', { style: 'display:flex;gap:6px;align-items:center;margin:2px 0;' },
          el('input', { type: 'checkbox', checked: simular, onchange: (ev) => { simular = ev.target.checked; } }),
          'Solo simular (no renueva, solo cuenta)'),
        el('div', { style: 'display:flex;gap:6px;align-items:center;margin-top:4px;' },
          casilla('Lanzar a diario a las', 'progOn'), hora),
        el('div', { style: 'font-size:10px;color:#9ca3af;margin-top:2px;' },
          'La programación solo funciona con esta pestaña abierta. Atajos: Alt+R iniciar, Alt+P pausar, Alt+S parar.'))
    );

    const cabecera = el(
      'div',
      { style: 'padding:10px 12px;cursor:move;display:flex;justify-content:space-between;align-items:center;font-weight:700;background:#111827;border-radius:12px 12px 0 0;' },
      '🔄 Renovador',
      el('span', { style: 'cursor:pointer;padding:0 6px;', title: 'Plegar/desplegar' }, '–')
    );
    const autor = el(
      'div',
      { style: 'margin-top:10px;padding-top:8px;border-top:1px solid #374151;text-align:center;font-size:11px;color:#9ca3af;' },
      'Creado por David Maestre Díaz'
    );
    const cuerpo = el('div', { style: 'padding:10px 12px;' },
      ui.estado, barraWrap, ui.stats, fila, ui.log, ui.hist, filaMini, opciones, autor);

    const panel = el(
      'div',
      {
        id: 'mnr-panel',
        style:
          'position:fixed;bottom:20px;right:20px;z-index:99999;width:290px;background:#1f2937;color:#f9fafb;' +
          'border-radius:12px;box-shadow:0 6px 24px rgba(0,0,0,.4);font:13px/1.4 system-ui,sans-serif;',
      },
      cabecera, cuerpo
    );

    cabecera.lastChild.addEventListener('click', () => {
      cuerpo.style.display = cuerpo.style.display === 'none' ? 'block' : 'none';
    });
    cabecera.addEventListener('mousedown', (ev) => {
      if (ev.target.tagName === 'SPAN') return;
      const r = panel.getBoundingClientRect();
      const dx = ev.clientX - r.left;
      const dy = ev.clientY - r.top;
      const mover = (e2) => {
        panel.style.left = e2.clientX - dx + 'px';
        panel.style.top = e2.clientY - dy + 'px';
        panel.style.right = 'auto';
        panel.style.bottom = 'auto';
      };
      const soltar = () => {
        document.removeEventListener('mousemove', mover);
        document.removeEventListener('mouseup', soltar);
      };
      document.addEventListener('mousemove', mover);
      document.addEventListener('mouseup', soltar);
    });

    document.body.appendChild(panel);

    // Restaurar lo que hubiera en pantalla si el panel se recreó
    const e = estado || ultimo;
    if (e) e.log.slice(-40).forEach(([t, ti]) => añadirLinea(t, ti));
    mostrarEjecucion(corriendo);
    pintar();
  }

  // =====================================================================
  //  CONTROL: PAUSAR / PARAR / ATAJOS
  // =====================================================================
  function alternarPausa() {
    if (!corriendo) return;
    pausado = !pausado;
    if (ui.btnPausar) ui.btnPausar.textContent = pausado ? 'Reanudar' : 'Pausar';
    if (pausado) estadoTxt('Pausando al terminar este anuncio...');
  }

  function detener() {
    if (!corriendo) return;
    parar = true;
    pausado = false;
    ses.del(K_RESUME);
  }

  async function controlPausa() {
    if (pausado && !parar) estadoTxt('⏸ En pausa');
    while (pausado && !parar) await esperar(200);
    return parar;
  }

  document.addEventListener('keydown', (ev) => {
    if (!ev.altKey) return;
    const k = ev.key.toLowerCase();
    if (k === 'r' && !corriendo) { ev.preventDefault(); iniciar(false); }
    else if (k === 'p' && corriendo) { ev.preventDefault(); alternarPausa(); }
    else if (k === 's' && corriendo) { ev.preventDefault(); detener(); }
  });

  // =====================================================================
  //  NÚCLEO: RENOVAR UNA PÁGINA
  // =====================================================================
  function anotar(tipo, titulo) {
    estado.log.push([tipo, titulo, Date.now()]);
    if (estado.log.length > 1500) estado.log.shift();
    añadirLinea(tipo, titulo);
    pintar();
    document.title = `(${estado.r}) ${tituloOriginal}`;
  }

  async function renovarPagina() {
    const procesados = new Set();
    await esperarHasta(() => triggers().length > 0, 6000);
    const totalPag = Math.max(1, triggers().length);
    progreso(0);

    while (true) {
      if (hayCaptcha()) return 'captcha';
      if (await controlPausa()) return 'parado';

      await cerrarAviso(50);

      const siguiente = claves().find((c) => !procesados.has(c.key));
      if (!siguiente) break;
      procesados.add(siguiente.key);
      progreso(procesados.size / totalPag);

      const titulo = tituloDe(siguiente.el);
      siguiente.el.scrollIntoView({ block: 'center', behavior: 'auto' });
      await esperar(30);
      siguiente.el.click();
      await esperarHasta(renovarAbierto, 1500);

      const r = renovarAbierto();
      if (r && !r.disabled && r.getAttribute('aria-disabled') !== 'true') {
        if (simular) {
          estado.sim++;
          anotar('sim', titulo);
          await cerrarMenu(siguiente.el);
        } else {
          r.click();
          const hubo = await cerrarAviso(VEL().aviso);
          if (hubo) { estado.a++; anotar('a', titulo); }
          else { estado.r++; anotar('r', titulo); }
          estadoTxt('Renovando...');
          await cerrarMenu(siguiente.el);
          await pausa();
        }
      } else {
        estado.s++;
        anotar('s', titulo);
        await cerrarMenu(siguiente.el);
      }
    }
    progreso(1);
    return 'fin';
  }

  // =====================================================================
  //  NÚCLEO: CICLO COMPLETO (última página -> renovar -> recargar -> repetir)
  // =====================================================================
  async function iniciar(auto) {
    if (corriendo) return;
    if (!auto) {
      const ult = json(loc.get(K_HIST), [])[0];
      if (!simular && ult && ult.motivo === 'Completo' &&
          Date.now() - ult.fin < AVISO_MIN_HORAS * 3600 * 1000) {
        const min = Math.round((Date.now() - ult.fin) / 60000);
        const ok = confirm(
          `Ya completaste una ejecución hace ${min} min.\n` +
          'Renovar con tanta frecuencia no suele servir de nada y llama la atención.\n\n¿Seguro que quieres seguir?'
        );
        if (!ok) return;
      }
    }
    ciclo(false);
  }

  async function ciclo(reanudado) {
    corriendo = true;
    pausado = false;
    parar = false;
    estado = reanudado ? json(ses.get(K_ESTADO), null) || nuevoEstado() : nuevoEstado();
    if (reanudado) simular = !!estado.simular;
    estado.simular = simular;

    mostrarEjecucion(true);
    if (reanudado) estado.log.slice(-40).forEach(([t, ti]) => añadirLinea(t, ti));
    if (cfg.despierto) pedirDespierto();
    clearInterval(tick);
    tick = setInterval(pintar, 1000);
    pintar();

    let motivo = '';
    let navegaciones = 0;
    try {
      while (estado.pags < MAX_PASADAS) {
        await esperarHasta(() => triggers().length > 0, 6000);
        const pag = paginaActual();

        // 1) Asegurarse de estar en la última página
        if (!esUltimaPagina(pag)) {
          if (++navegaciones > MAX_NAVEGACIONES) { motivo = 'No consigo llegar a la última página'; break; }
          const mayores = numerosPaginacion().filter((x) => x.n > pag).sort((x, y) => y.n - x.n);
          let objetivo, elem;
          if (mayores.length) { objetivo = mayores[0].n; elem = mayores[0].e; }
          else { elem = siguienteHabilitado(); objetivo = pag + 1; }
          estadoTxt('Yendo a la última página...');
          const ok = await irAPagina(objetivo, elem);
          if (!ok) { motivo = 'No pude llegar a la última página'; break; }
          continue;
        }

        // 2) Renovar todo lo de la última página
        estadoTxt(simular ? 'Simulando...' : 'Renovando...');
        const rAntes = estado.r;
        const res = await renovarPagina();
        estado.pags++;

        if (res === 'captcha') { motivo = 'Captcha detectado'; break; }
        if (res === 'parado') { motivo = 'Parado'; break; }
        if (simular) { motivo = 'Simulación'; break; }

        // 3) Si no se renovó nada, ya no queda nada por renovar
        if (estado.r === rAntes) { motivo = 'Completo'; break; }

        // 4) Recargar la última página: ahora tendrá los siguientes más antiguos
        estadoTxt('Recargando para seguir...');
        guardarEstado();
        ses.set(K_RESUME, String(Date.now()));
        location.reload();
        await esperar(20000);
        ses.del(K_RESUME);
        motivo = 'No pude recargar la página';
        break;
      }
      if (!motivo) motivo = 'Límite de pasadas alcanzado';
    } catch (e) {
      motivo = 'Error: ' + (e && e.message ? e.message : e);
    } finally {
      terminar(motivo);
    }
  }

  function terminar(motivo) {
    estado.fin = Date.now();
    estado.motivo = motivo;
    ultimo = estado;
    estado = null;
    corriendo = false;
    clearInterval(tick);
    liberarDespierto();
    ses.del(K_ESTADO);
    ses.del(K_RESUME);
    document.title = tituloOriginal;

    estadoTxt(motivo === 'Completo' ? '🎉 Completo' : motivo);
    progreso(motivo === 'Completo' ? 1 : 0);
    mostrarEjecucion(false);
    pintar();

    if (!ultimo.simular) {
      const hist = json(loc.get(K_HIST), []);
      hist.unshift({
        fin: ultimo.fin, r: ultimo.r, a: ultimo.a, s: ultimo.s, pags: ultimo.pags,
        dur: Math.max(1, Math.round((ultimo.fin - ultimo.t0) / 1000)), motivo,
      });
      loc.set(K_HIST, JSON.stringify(hist.slice(0, 15)));
      pintarHistorial();
    }

    if (cfg.sonido) pitido();
    if (cfg.notif && 'Notification' in window && Notification.permission === 'granted') {
      try { new Notification('Milanuncios - Renovador', { body: `${motivo}. ${resumenTexto(ultimo)}` }); } catch (e) {}
    }
    if (cfg.confeti && motivo === 'Completo' && ultimo.r > 0) confeti();
  }

  // =====================================================================
  //  REANUDAR TRAS RECARGA Y PROGRAMACIÓN DIARIA
  // =====================================================================
  async function autoReanudar() {
    const ts = parseInt(ses.get(K_RESUME), 10);
    if (!ts) return;
    ses.del(K_RESUME);
    if (Date.now() - ts > 60000) { ses.del(K_ESTADO); return; }
    await esperarHasta(() => document.getElementById('mnr-panel'), 5000);
    await esperarHasta(() => triggers().length > 0, 10000);
    await esperar(800);
    if (!corriendo) ciclo(true);
  }

  function programador() {
    setInterval(() => {
      if (!cfg.progOn || corriendo) return;
      const ahora = new Date();
      const hoy = `${ahora.getFullYear()}-${ahora.getMonth() + 1}-${ahora.getDate()}`;
      if (loc.get(K_PROG) === hoy) return;
      const [h, m] = (cfg.progHora || '09:00').split(':').map(Number);
      const diff = ahora.getHours() * 60 + ahora.getMinutes() - (h * 60 + m);
      if (diff >= 0 && diff <= 60) {
        loc.set(K_PROG, hoy);
        iniciar(true);
      }
    }, 20000);
  }

  // =====================================================================
  //  ARRANQUE
  // =====================================================================
  crearPanel();
  new MutationObserver(crearPanel).observe(document.body, { childList: true });
  programador();
  autoReanudar();
})();
