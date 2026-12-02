/* Wets · carrito y formulario de contraentrega.
 * Mismo motor que las landings de Importaciones JOG (contraentrega/formulario.js),
 * adaptado a un carrito con varios productos.
 *
 * El pedido sale por uno de dos caminos, según datos/config.mjs -> pedidos.endpoint:
 *   - vacío:  se arma el mensaje y se abre WhatsApp.
 *   - URL:    POST JSON al puente (el que crea la orden en Dropi). El puente responde
 *             { ok: true, numero, total } o { ok: false, problemas: ["..."] }.
 */
(function () {
  'use strict';
  const W = window.WETS;
  if (!W || typeof HTMLDialogElement !== 'function') return;
  const CFG = W.cfg, P = W.p;
  // Los productos bajo encargo llegan con lo mínimo; se completan aquí.
  for (const id in P) if (P[id].e) Object.assign(P[id], { a: P[id].a || 0, i: 'assets/fotos/' + id + '-1s.webp', c: [], k: 'encargo', o: [] }, {});
  const RAIZ = new URL('..', document.currentScript.src).href;

  const $ = (s, r) => (r || document).querySelector(s);
  const $$ = (s, r) => Array.from((r || document).querySelectorAll(s));
  const plata = (n) => '$' + String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  const escapar = (t) => { const d = document.createElement('div'); d.textContent = t == null ? '' : String(t); return d.innerHTML; };
  const descuentoPara = (n) => { for (const e of CFG.escalas) if (n >= e.desde) return e.descuento; return 0; };
  const url = (id) => RAIZ + 'p/' + id + '/';
  const foto = (id) => RAIZ + P[id].i;
  const X = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg>';
  const BILLETE = '<svg class="ico" viewBox="0 0 24 24" aria-hidden="true"><rect x="2.5" y="6" width="19" height="12" rx="2"/><circle cx="12" cy="12" r="2.6"/><path d="M6 9.5v5M18 9.5v5"/></svg>';

  // ───────────── cambios del panel (/panel/): precio, tachado y estado ─────────────
  // El HTML sale con los precios del último build; aquí se leen los vigentes y se repintan.
  // P[id].b / .ba = precio y tachado del catálogo; P[id].es = '' | 'agotado' | 'oculto'.
  const AJ_CLAVE = 'wets_ajustes';
  const vendible = (id) => !!P[id] && !P[id].es;
  function aplicarAjustes(aj) {
    for (const id in P) {
      const p = P[id], a = aj[id];
      if (p.b == null) { p.b = p.pr; p.ba = p.a || 0; }
      if (a) { p.pr = a.pr; p.a = a.a || 0; p.es = a.es || ''; }
      else { p.pr = p.b; p.a = p.ba || 0; p.es = ''; }
    }
    pintarAjustes();
  }
  function pintaPrecio(el, pr, antes) {
    const b = el.querySelector('b');
    if (!b) return;
    b.textContent = plata(pr);
    let s = el.querySelector('s');
    if (antes > pr) {
      if (!s) { s = document.createElement('s'); b.after(' ', s); }
      s.textContent = plata(antes);
    } else if (s) s.remove();
  }
  function pintarAjustes() {
    $$('[data-precio]').forEach((el) => { const p = P[el.dataset.precio]; if (p) pintaPrecio(el, p.pr, p.a); });
    $$('.card[data-id]').forEach((card) => {
      const p = P[card.dataset.id];
      if (!p) return;
      card.hidden = p.es === 'oculto';
      card.classList.toggle('agotada', p.es === 'agotado');
      const btn = $('.js-agregar', card);
      if (btn) { btn.disabled = !!p.es; btn.textContent = p.es ? 'Agotado' : 'Comprar'; }
      const d = p.a > p.pr ? Math.round((1 - p.pr / p.a) * 100) : 0;
      let tag = $('.tag--off', card);
      if (d) {
        if (!tag) { tag = document.createElement('span'); tag.className = 'tag tag--off'; const viejo = $('.card__img .tag', card); if (viejo) viejo.replaceWith(tag); else $('.card__img', card).appendChild(tag); }
        tag.textContent = d + '% OFF';
      } else if (tag) tag.remove();
    });
    $$('[data-suma]').forEach((el) => {
      const ids = el.dataset.suma.split(',').filter((id) => P[id]);
      const caja = el.closest('.rut');
      const ok = ids.length > 1 && ids.every(vendible);
      if (caja) caja.hidden = !ok;
      if (!ok) return;
      const d = el.dataset.dto === '1' ? descuentoPara(ids.length) : 0;
      const suma = ids.reduce((a, id) => a + P[id].pr, 0);
      pintaPrecio(el, ids.reduce((a, id) => a + Math.round(P[id].pr * (1 - d)), 0), d ? suma : 0);
    });
    // Página de producto: opciones de 1, 2 o 3 unidades con el precio vigente.
    $$('.js-ofertas[data-id]').forEach((f) => {
      const p = P[f.dataset.id];
      if (!p) return;
      f.hidden = !!p.es;
      $$('.oferta', f).forEach((l) => {
        const n = Number($('input', l).value), d = p.e ? 0 : descuentoPara(n), unidad = Math.round(p.pr * (1 - d));
        const sm = $('small', l), pre = $('.oferta__precio', l);
        if (sm && n > 1) sm.textContent = plata(unidad) + ' cada uno';
        if (pre) pre.innerHTML = (d ? '<s>' + plata(p.pr * n) + '</s>' : '') + plata(unidad * n);
      });
    });
    // Página de producto: sin botones de compra si está agotado u oculto.
    $$('.js-comprar[data-id], .js-agregar[data-id]').forEach((btn) => {
      const p = P[btn.dataset.id];
      if (!p || btn.closest('.card')) return;
      btn.disabled = !!p.es;
      if (p.es) { btn.dataset.texto = btn.dataset.texto || btn.innerHTML; btn.textContent = 'Agotado por ahora'; }
      else if (btn.dataset.texto) { btn.innerHTML = btn.dataset.texto; delete btn.dataset.texto; }
    });
  }
  try { const guardados = JSON.parse(localStorage.getItem(AJ_CLAVE)); if (guardados) aplicarAjustes(guardados); } catch (e) {}
  if (CFG.db && window.fetch) {
    const ctrl = window.AbortController ? new AbortController() : null;
    if (ctrl) setTimeout(() => ctrl.abort(), 6000);
    fetch(CFG.db.url + '/rest/v1/rpc/tienda_ajustes', {
      method: 'POST', body: '{}', signal: ctrl && ctrl.signal,
      headers: { apikey: CFG.db.key, Authorization: 'Bearer ' + CFG.db.key, 'Content-Type': 'application/json' }
    }).then((r) => (r.ok ? r.json() : null)).then((aj) => {
      if (!aj || typeof aj !== 'object') return;
      try { localStorage.setItem(AJ_CLAVE, JSON.stringify(aj)); } catch (e) {}
      aplicarAjustes(aj);
      leer(); pintarCuenta();
    }).catch(() => {});
  }

  function rastrear(evento, datos) {
    try { if (window.fbq) window.fbq('track', evento, datos); } catch (e) {}
    try { if (window.gtag) window.gtag('event', { AddToCart: 'add_to_cart', InitiateCheckout: 'begin_checkout', Purchase: 'purchase' }[evento] || evento, datos); } catch (e) {}
  }

  // ───────────── carrito ─────────────
  const CLAVE = 'wets_carrito';
  let carro = {};
  function leer() {
    carro = {};
    try {
      const guardado = JSON.parse(localStorage.getItem(CLAVE)) || {};
      for (const id in guardado) if (vendible(id) && guardado[id] > 0) carro[id] = Math.min(20, Math.floor(guardado[id]));
    } catch (e) {}
  }
  function guardar() {
    try { localStorage.setItem(CLAVE, JSON.stringify(carro)); } catch (e) {}
    pintarCuenta(true);
  }
  // items: [{id, q}] -> totales con el descuento por cantidad aplicado por unidad, como en JOG.
  // Los productos bajo encargo (p.e) no tienen descuento por cantidad ni cuentan para alcanzarlo.
  function calcular(items) {
    const unidades = items.reduce((a, i) => a + i.q, 0);
    const conDescuento = items.reduce((a, i) => a + (P[i.id].e ? 0 : i.q), 0);
    const d = descuentoPara(conDescuento);
    let subtotal = 0, total = 0;
    const lineas = items.map((i) => {
      const p = P[i.id], unidad = p.e ? p.pr : Math.round(p.pr * (1 - d));
      subtotal += p.pr * i.q; total += unidad * i.q;
      return { id: i.id, p: p, q: i.q, unidad: unidad, total: unidad * i.q };
    });
    return { lineas: lineas, unidades: unidades, conDescuento: conDescuento, hayEncargo: conDescuento < unidades, d: d, subtotal: subtotal, ahorro: subtotal - total, total: total };
  }
  const itemsCarro = () => Object.keys(carro).map((id) => ({ id: id, q: carro[id] }));

  function pintarCuenta(salta) {
    const n = itemsCarro().reduce((a, i) => a + i.q, 0);
    $$('.js-cuenta').forEach((c) => {
      c.textContent = n; c.hidden = !n;
      if (salta && n) { c.classList.remove('salta'); void c.offsetWidth; c.classList.add('salta'); }
    });
  }

  function agregar(id, q) {
    if (!vendible(id)) return;
    carro[id] = Math.min(20, (carro[id] || 0) + (q || 1));
    guardar();
    rastrear('AddToCart', { currency: 'COP', value: P[id].pr * (q || 1), content_ids: [id], content_type: 'product' });
  }

  const dlgCarro = document.createElement('dialog');
  dlgCarro.className = 'carro';
  dlgCarro.setAttribute('aria-labelledby', 'carro-t');
  dlgCarro.innerHTML = '<header class="carro__cab"><h2 id="carro-t">Carrito de compras</h2><button type="button" class="x" data-acc="cerrar" aria-label="Cerrar el carrito">' + X + '</button></header>'
    + '<div class="carro__cuerpo js-cuerpo"></div><footer class="carro__pie js-pie"></footer>';
  document.body.appendChild(dlgCarro);

  function resumenHtml(c, etiquetaTotal) {
    return '<dl class="resumen"><div><dt>Subtotal</dt><dd>' + plata(c.subtotal) + '</dd></div>'
      + (c.d ? '<div class="ahorro"><dt>Descuento por cantidad (' + Math.round(c.d * 100) + '%)</dt><dd>-' + plata(c.ahorro) + '</dd></div>' : '')
      + '<div><dt>Envío</dt><dd>Gratis</dd></div>'
      + '<div class="total"><dt>' + etiquetaTotal + '</dt><dd>' + plata(c.total) + '</dd></div></dl>';
  }

  function pintarCarro() {
    const items = itemsCarro(), cuerpo = $('.js-cuerpo', dlgCarro), pie = $('.js-pie', dlgCarro);
    if (!items.length) {
      cuerpo.innerHTML = '<div class="carro__vacio"><p>El carrito de compras está vacío.</p><p><button type="button" class="btn btn--tinta" data-acc="cerrar" style="margin-top:16px">Ver productos</button></p></div>';
      pie.hidden = true;
      return;
    }
    const c = calcular(items);
    const siguiente = CFG.escalas.slice().reverse().find((e) => e.desde > c.conDescuento);
    const tope = Math.max.apply(null, CFG.escalas.map((e) => e.desde));
    // Aviso del descuento por cantidad: título, barra con los escalones y una nota de a qué aplica.
    const pct = (x) => Math.round(x * 100) + '%';
    const faltan = siguiente ? siguiente.desde - c.conDescuento : 0;
    const titulo = !siguiente ? '¡Listo! Tienes <b>' + pct(c.d) + ' de descuento</b>'
      : c.d ? 'Ya tienes ' + pct(c.d) + '. Agrega <b>' + faltan + ' producto más</b> y sube a <b>' + pct(siguiente.descuento) + '</b>'
      : 'Agrega <b>' + faltan + ' producto' + (faltan > 1 ? 's' : '') + ' más</b> y ahorra <b>' + pct(siguiente.descuento) + '</b>';
    const pasos = CFG.escalas.slice().reverse().map((e) =>
      '<li' + (c.conDescuento >= e.desde ? ' class="hecho"' : '') + '><b>' + pct(e.descuento) + '</b>' + e.desde + (e.desde === tope ? ' o más' : '') + ' productos</li>').join('');
    const nota = c.hayEncargo ? 'Los productos bajo encargo no tienen descuento ni cuentan para alcanzarlo.' : 'El descuento se aplica a todo el pedido.';
    const meta = !c.conDescuento ? ''
      : '<div class="meta' + (siguiente ? '' : ' meta--ok') + '"><p class="meta__tit">' + titulo + '</p>'
        + '<div class="meta__barra"><i style="width:' + Math.round(Math.min(c.conDescuento, tope) / tope * 100) + '%"></i></div>'
        + '<ol class="meta__pasos">' + pasos + '</ol><p class="meta__nota">' + nota + '</p></div>';
    const lineas = c.lineas.map((l) =>
      '<div class="item"><a href="' + url(l.id) + '" tabindex="-1"><img src="' + foto(l.id) + '" alt="" width="64" height="64"></a>'
      + '<div><a href="' + url(l.id) + '">' + escapar(l.p.n) + '</a><small>' + escapar(l.p.m + ' · ' + l.p.t + (l.p.e ? ' · Bajo encargo' : '')) + '</small>'
      + '<div class="cant"><button type="button" data-acc="menos" data-id="' + l.id + '" aria-label="Quitar una unidad">−</button><span>' + l.q + '</span><button type="button" data-acc="mas" data-id="' + l.id + '" aria-label="Agregar una unidad">+</button></div></div>'
      + '<div class="item__der"><span>' + plata(l.total) + '</span><button type="button" class="quitar" data-acc="quitar" data-id="' + l.id + '">Quitar</button></div></div>').join('');
    const sugeridos = [];
    items.forEach((i) => P[i.id].c.forEach((id) => { if (P[id] && !carro[id] && sugeridos.indexOf(id) < 0) sugeridos.push(id); }));
    const suma = sugeridos.length ? '<div class="suma"><h3>Va bien con tu pedido</h3>' + sugeridos.slice(0, 2).map((id) =>
      '<div class="suma__item"><img src="' + foto(id) + '" alt="" width="44" height="44"><span>' + escapar(P[id].n) + '<br><small>' + plata(P[id].pr) + '</small></span><button type="button" data-acc="mas" data-id="' + id + '">+ Agregar</button></div>').join('') + '</div>' : '';
    cuerpo.innerHTML = meta + lineas + suma;
    pie.hidden = false;
    pie.innerHTML = resumenHtml(c, 'Total') + '<button type="button" class="cod" data-acc="pagar">' + BILLETE + '<span>Pagar al recibir · ' + plata(c.total) + '</span></button>'
      + '<button type="button" class="carro__seguir" data-acc="cerrar">Seguir comprando</button>';
  }

  function abrirCarro() {
    pintarCarro();
    if (!dlgCarro.open) dlgCarro.showModal();
  }
  dlgCarro.addEventListener('click', (e) => {
    if (e.target === dlgCarro) return dlgCarro.close();
    const b = e.target.closest('[data-acc]');
    if (!b) return;
    const id = b.dataset.id, acc = b.dataset.acc;
    if (acc === 'cerrar') return dlgCarro.close();
    if (acc === 'pagar') { dlgCarro.close(); return abrirFormulario(null); }
    if (acc === 'mas') agregar(id, 1);
    if (acc === 'menos') { carro[id] -= 1; if (carro[id] < 1) delete carro[id]; guardar(); }
    if (acc === 'quitar') { delete carro[id]; guardar(); }
    pintarCarro();
  });

  // ───────────── formulario de contraentrega ─────────────
  const dlg = document.createElement('dialog');
  dlg.className = 'ce';
  dlg.setAttribute('aria-labelledby', 'ce-t');
  dlg.innerHTML = '<div class="ce__caja">'
    + '<header class="ce__cab"><h2 id="ce-t">Pide y paga al recibir</h2><button type="button" class="x js-ce-cerrar" aria-label="Cerrar">' + X + '</button></header>'
    + '<form class="js-ce-form" novalidate>'
    + '<div class="js-ce-productos"></div>'
    + '<div class="ofertas js-ce-ofertas"><fieldset><legend>Elige cuántas unidades</legend><div class="js-ce-opciones"></div></fieldset></div>'
    + '<div class="js-ce-resumen"></div>'
    + '<h3>Datos de entrega</h3>'
    + '<div class="campo"><label for="ce-nombre">Nombre y apellido</label><input id="ce-nombre" name="nombre" class="control" autocomplete="name" required maxlength="80" placeholder="Ej: Laura Gómez"></div>'
    + '<div class="campo"><label for="ce-telefono">Celular (WhatsApp)</label><input id="ce-telefono" name="telefono" class="control" type="tel" inputmode="numeric" autocomplete="tel-national" required maxlength="14" placeholder="300 123 4567"></div>'
    + '<div class="ce__fila"><div class="campo"><label for="ce-departamento">Departamento</label><select id="ce-departamento" name="departamento" class="control" required><option value="">Cargando…</option></select></div>'
    + '<div class="campo"><label for="ce-ciudad">Ciudad o municipio</label><select id="ce-ciudad" name="ciudad" class="control" required disabled><option value="">Elige el departamento</option></select></div></div>'
    + '<div class="campo"><label for="ce-direccion">Dirección</label><input id="ce-direccion" name="direccion" class="control" autocomplete="address-line1" required maxlength="150" placeholder="Ej: Calle 10 # 43-12"></div>'
    + '<div class="ce__fila"><div class="campo"><label for="ce-barrio">Barrio</label><input id="ce-barrio" name="barrio" class="control" required maxlength="80"></div>'
    + '<div class="campo"><label for="ce-detalles">Apto, casa o torre <span>(opcional)</span></label><input id="ce-detalles" name="detalles" class="control" autocomplete="address-line2" maxlength="100"></div></div>'
    + '<div class="campo"><label for="ce-correo">Correo <span>(opcional)</span></label><input id="ce-correo" name="correo" class="control" type="email" autocomplete="email" maxlength="100"></div>'
    + '<div class="trampa" aria-hidden="true"><label for="ce-sitio">No llenar</label><input id="ce-sitio" name="sitio_web" tabindex="-1" autocomplete="off"></div>'
    + '<div class="js-ce-error ce__error" role="alert" hidden></div>'
    + '<button type="submit" class="cod js-ce-enviar">' + BILLETE + '<span class="js-ce-enviar-texto">Confirmar pedido</span></button>'
    + '<p class="ce__legal">Pagas en efectivo cuando te llegue. Al confirmar aceptas los <a href="' + RAIZ + 'legal/#terminos" target="_blank">términos</a> y el <a href="' + RAIZ + 'legal/#datos" target="_blank">tratamiento de tus datos</a>.</p>'
    + '</form>'
    + '<div class="js-ce-listo ce__listo" hidden tabindex="-1"><svg viewBox="0 0 48 48" aria-hidden="true"><circle cx="24" cy="24" r="22"/><path d="M14 24.5l7 7 13-14"/></svg>'
    + '<h3 class="js-ce-listo-titulo"></h3><p class="js-ce-listo-texto"></p>'
    + '<a class="cod ce__wa js-ce-wa" target="_blank" rel="noopener"></a>'
    + '<button type="button" class="carro__seguir js-ce-cerrar">Seguir viendo la tienda</button></div>'
    + '</div>';
  document.body.appendChild(dlg);

  const form = $('.js-ce-form', dlg), f = form.elements;
  const cajaError = $('.js-ce-error', dlg), botonEnviar = $('.js-ce-enviar', dlg), textoEnviar = $('.js-ce-enviar-texto', dlg);
  let directo = null; // id del producto cuando se abre con "Pedir y pagar al recibir"; null = carrito

  const cantidadDirecta = () => { const r = form.querySelector('input[name="cantidad"]:checked'); return r ? Number(r.value) : 1; };
  const itemsPedido = () => (directo ? [{ id: directo, q: cantidadDirecta() }] : itemsCarro());

  function pintarOpciones(elegida) {
    const p = P[directo];
    $('.js-ce-opciones', dlg).innerHTML = [1, 2, 3].map((n) => {
      const d = p.e ? 0 : descuentoPara(n), unidad = Math.round(p.pr * (1 - d));
      return '<label class="oferta"><input type="radio" name="cantidad" value="' + n + '"' + (n === elegida ? ' checked' : '') + '><span class="oferta__radio"></span>'
        + '<span><b>' + (n === 1 ? '1 unidad' : 'Lleva ' + n) + (d ? ' <span class="tag tag--off">' + Math.round(d * 100) + '% menos</span>' : '') + '</b>'
        + '<small>' + (n === 1 ? 'Precio normal' : plata(unidad) + ' cada uno') + '</small></span>'
        + '<span class="oferta__precio">' + (d ? '<s>' + plata(p.pr * n) + '</s>' : '') + plata(unidad * n) + '</span></label>';
    }).join('');
  }

  function pintarPedido() {
    const c = calcular(itemsPedido());
    $$('.oferta', form).forEach((o) => o.classList.toggle('is-elegida', $('input', o).checked));
    $('.js-ce-productos', dlg).innerHTML = c.lineas.map((l) =>
      '<div class="ce__prod"><img src="' + foto(l.id) + '" alt="" width="52" height="52"><div>' + (directo ? '' : l.q + ' × ') + escapar(l.p.n) + '<br><small>' + escapar(l.p.m + ' · ' + l.p.t) + '</small></div>' + (directo ? '' : '<span>' + plata(l.total) + '</span>') + '</div>').join('');
    $('.js-ce-resumen', dlg).innerHTML = resumenHtml(c, 'Total a pagar al recibir');
    textoEnviar.textContent = 'Confirmar pedido · ' + plata(c.total);
    return c;
  }

  let ciudades = null;
  function cargarCiudades() {
    if (ciudades) return;
    fetch(RAIZ + 'assets/ciudades.json').then((r) => r.json()).then((datos) => {
      ciudades = datos;
      f.departamento.innerHTML = '<option value="">Elige</option>' + Object.keys(datos).map((d) => '<option>' + escapar(d) + '</option>').join('');
    }).catch(() => { f.departamento.innerHTML = '<option value="">No cargó la lista, cierra y vuelve a abrir</option>'; });
  }
  f.departamento.addEventListener('change', () => {
    const lista = (ciudades && ciudades[f.departamento.value]) || [];
    f.ciudad.disabled = !lista.length;
    f.ciudad.innerHTML = '<option value="">' + (lista.length ? 'Elige' : 'Elige el departamento') + '</option>' + lista.map((c) => '<option>' + escapar(c) + '</option>').join('');
    if (lista.length === 1) f.ciudad.value = lista[0];
  });

  function mostrarError(problemas) {
    cajaError.innerHTML = problemas.length > 1 ? '<ul>' + problemas.map((p) => '<li>' + escapar(p) + '</li>').join('') + '</ul>' : escapar(problemas[0]);
    cajaError.hidden = false;
    cajaError.scrollIntoView({ block: 'center', behavior: 'smooth' });
  }

  const celular = () => f.telefono.value.replace(/\D/g, '').replace(/^57(?=3\d{9}$)/, '');
  function validar() {
    const problemas = [];
    const marcar = (campo, malo, mensaje) => { campo.setAttribute('aria-invalid', malo ? 'true' : 'false'); if (malo && mensaje) problemas.push(mensaje); };
    marcar(f.nombre, f.nombre.value.trim().split(/\s+/).filter(Boolean).length < 2, 'Escribe tu nombre y apellido.');
    marcar(f.telefono, !/^3\d{9}$/.test(celular()), 'Escribe un celular de 10 dígitos que empiece por 3.');
    marcar(f.departamento, !f.departamento.value);
    marcar(f.ciudad, !f.ciudad.value, 'Elige el departamento y la ciudad.');
    marcar(f.direccion, f.direccion.value.trim().length < 5, 'Escribe la dirección completa.');
    marcar(f.barrio, f.barrio.value.trim().length < 2, 'Escribe el barrio.');
    const correo = f.correo.value.trim();
    marcar(f.correo, !!correo && !/^[^\s@]+@[^\s@]+\.[a-z]{2,}$/i.test(correo), 'Revisa el correo o déjalo vacío.');
    return problemas;
  }

  function mensajeWhatsApp(c, ref) {
    const v = (campo) => f[campo].value.trim();
    return ['*Pedido contraentrega · ' + CFG.marca + '*', 'Ref: ' + ref, '']
      .concat(c.lineas.map((l) => '• ' + l.q + ' × ' + l.p.n + ' (' + l.p.m + ', ' + l.p.t + ')' + (l.p.e ? ' [bajo encargo]' : '') + ' — ' + plata(l.total)))
      .concat(['', 'Subtotal: ' + plata(c.subtotal)])
      .concat(c.d ? ['Descuento por cantidad (' + Math.round(c.d * 100) + '%): -' + plata(c.ahorro)] : [])
      .concat(['Envío: Gratis', '*Total a pagar al recibir: ' + plata(c.total) + '*', '',
        'Nombre: ' + v('nombre'), 'Celular: ' + celular(),
        'Dirección: ' + v('direccion') + ', barrio ' + v('barrio') + (v('detalles') ? ', ' + v('detalles') : ''),
        'Ciudad: ' + v('ciudad') + ', ' + v('departamento')])
      .concat(v('correo') ? ['Correo: ' + v('correo')] : []).join('\n');
  }

  function terminar(c, titulo, texto, enlace, textoEnlace) {
    rastrear('Purchase', { currency: 'COP', value: c.total, content_ids: c.lineas.map((l) => l.id), content_type: 'product', num_items: c.unidades });
    if (!directo) { carro = {}; guardar(); }
    $('.js-ce-listo-titulo', dlg).textContent = titulo;
    $('.js-ce-listo-texto', dlg).textContent = texto;
    const wa = $('.js-ce-wa', dlg);
    wa.href = enlace; wa.textContent = textoEnlace;
    form.hidden = true;
    const listo = $('.js-ce-listo', dlg);
    listo.hidden = false;
    listo.focus();
  }

  form.addEventListener('change', (e) => { if (e.target.name === 'cantidad') pintarPedido(); });
  form.addEventListener('submit', (e) => {
    e.preventDefault();
    cajaError.hidden = true;
    const problemas = validar();
    if (problemas.length) return mostrarError(problemas);
    if (f.sitio_web.value) return; // trampa para bots
    const c = pintarPedido();
    const nombre = f.nombre.value.trim().split(/\s+/)[0];
    const wa = (texto) => 'https://wa.me/' + CFG.wa + '?text=' + encodeURIComponent(texto);

    if (!CFG.endpoint) {
      const ref = 'W-' + Date.now().toString(36).toUpperCase().slice(-6);
      const enlace = wa(mensajeWhatsApp(c, ref));
      window.open(enlace, '_blank', 'noopener');
      return terminar(c, 'Falta un paso, ' + nombre, 'Tu pedido ' + ref + ' está listo en WhatsApp: toca enviar para que lo recibamos. Pagas ' + plata(c.total) + ' en efectivo cuando te llegue.', enlace, 'Enviar pedido por WhatsApp');
    }

    const datos = {
      productos: c.lineas.map((l) => ({ id: l.id, dropi: l.p.d || null, nombre: l.p.n, cantidad: l.q, precio_unitario: l.unidad })),
      total: c.total, descuento: c.ahorro, pago: 'contraentrega',
      nombre: f.nombre.value.trim(), telefono: celular(), correo: f.correo.value.trim(),
      departamento: f.departamento.value, ciudad: f.ciudad.value,
      direccion: f.direccion.value.trim(), barrio: f.barrio.value.trim(), detalles: f.detalles.value.trim(),
      origen: location.href,
    };
    botonEnviar.disabled = true;
    textoEnviar.textContent = 'Enviando pedido…';
    fetch(CFG.endpoint, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(datos) })
      .then((r) => r.json().catch(() => ({ ok: false })))
      .then((r) => {
        if (!r.ok) throw r;
        terminar(c, 'Pedido #' + r.numero + ' recibido', 'Gracias, ' + nombre + '. Pagas ' + plata(r.total || c.total) + ' en efectivo cuando te llegue. Te escribimos por WhatsApp para confirmar los datos.', wa('Hola, hice el pedido #' + r.numero + ' para pagar al recibir.'), 'Escribirnos por WhatsApp');
      })
      .catch((r) => {
        mostrarError((r && r.problemas) || ['No pudimos enviar el pedido. Revisa tu conexión e intenta de nuevo, o escríbenos por WhatsApp.']);
        pintarPedido();
      })
      .finally(() => { botonEnviar.disabled = false; });
  });

  function abrirFormulario(id, cantidad) {
    if (id && !vendible(id)) return;
    directo = id && P[id] ? id : null;
    if (!directo && !itemsCarro().length) return abrirCarro();
    $('.js-ce-ofertas', dlg).hidden = !directo;
    if (directo) pintarOpciones(Math.min(3, cantidad || 1)); else $('.js-ce-opciones', dlg).innerHTML = '';
    cajaError.hidden = true;
    const c = pintarPedido();
    cargarCiudades();
    dlg.showModal();
    rastrear('InitiateCheckout', { currency: 'COP', value: c.total, content_ids: c.lineas.map((l) => l.id), content_type: 'product' });
  }
  dlg.addEventListener('close', () => {
    const listo = $('.js-ce-listo', dlg);
    if (!listo.hidden) { form.reset(); f.ciudad.disabled = true; form.hidden = false; listo.hidden = true; }
  });
  $$('.js-ce-cerrar', dlg).forEach((b) => b.addEventListener('click', () => dlg.close()));
  dlg.addEventListener('click', (e) => { if (e.target === dlg) dlg.close(); });

  // ───────────── botones de la página ─────────────
  const cantidadDePagina = () => { const r = $('.js-ofertas input[name="cantidad"]:checked'); return r ? Number(r.value) : 1; };
  let avisoT;
  function aviso(texto) {
    let t = $('.toast');
    if (!t) { t = document.createElement('div'); t.className = 'toast'; t.setAttribute('role', 'status'); document.body.appendChild(t); }
    t.textContent = texto; t.classList.add('vis');
    clearTimeout(avisoT); avisoT = setTimeout(() => t.classList.remove('vis'), 2600);
  }

  document.addEventListener('click', (e) => {
    const b = e.target.closest('.js-agregar, .js-comprar, .js-rutina, .js-abrir-carro');
    if (!b || dlg.contains(b) || dlgCarro.contains(b)) return;
    if (b.matches('.js-abrir-carro')) return abrirCarro();
    if (b.matches('.js-comprar')) return abrirFormulario(b.dataset.id, cantidadDePagina());
    if (b.matches('.js-rutina')) b.dataset.ids.split(',').forEach((id) => { if (!carro[id]) agregar(id, 1); });
    else agregar(b.dataset.id, b.closest('.pp__info') ? cantidadDePagina() : 1);
    const texto = b.textContent;
    b.textContent = '¡Agregado!'; b.classList.add('ok');
    setTimeout(() => { b.textContent = texto; b.classList.remove('ok'); }, 1400);
    const tarjeta = b.closest('.card');
    if (tarjeta && !QUIETO) return volarAlCarro(tarjeta, b);
    abrirCarro();
  });

  // Chispas desde el botón y la foto del producto volando en arco hasta el carrito.
  function volarAlCarro(tarjeta, boton) {
    const rb = boton.getBoundingClientRect();
    ['#FF8FC1', '#D6177A', '#EBD7FF', '#FF5FA2', '#fff', '#B5179E', '#FF8FC1', '#FFD1E6'].forEach((color, k) => {
      const s = document.createElement('i');
      const ang = (k / 8) * Math.PI * 2, d = 46 + Math.random() * 30;
      s.className = 'estalla';
      s.style.cssText = 'left:' + (rb.left + rb.width / 2 - 6) + 'px;top:' + (rb.top + rb.height / 2 - 6) + 'px;--c:' + color + ';--x:' + Math.round(Math.cos(ang) * d) + 'px;--y:' + Math.round(Math.sin(ang) * d) + 'px';
      document.body.appendChild(s);
      setTimeout(() => s.remove(), 850);
    });
    const origen = $('.card__img img', tarjeta), carroBtn = $$('.js-abrir-carro').find((x) => x.offsetParent);
    if (!origen || !carroBtn) return abrirCarro();
    const ro = origen.getBoundingClientRect(), rc = carroBtn.getBoundingClientRect();
    const v = document.createElement('img');
    v.className = 'vuelo'; v.src = origen.currentSrc || origen.src; v.alt = '';
    v.style.cssText = 'left:' + ro.left + 'px;top:' + ro.top + 'px;width:' + ro.width + 'px;height:' + ro.height + 'px';
    document.body.appendChild(v);
    const dx = rc.left + rc.width / 2 - (ro.left + ro.width / 2), dy = rc.top + rc.height / 2 - (ro.top + ro.height / 2);
    requestAnimationFrame(() => requestAnimationFrame(() => {
      v.style.transform = 'translate(' + dx + 'px,' + dy + 'px) scale(.12) rotate(-25deg)';
      v.style.opacity = '.35'; v.style.borderRadius = '50%';
    }));
    setTimeout(() => {
      v.remove();
      carroBtn.classList.remove('recibe'); void carroBtn.offsetWidth; carroBtn.classList.add('recibe');
      setTimeout(abrirCarro, 260);
    }, 700);
  }

  $$('.js-ofertas').forEach((o) => o.addEventListener('change', () => {
    $$('.oferta', o).forEach((l) => l.classList.toggle('is-elegida', $('input', l).checked));
  }));

  // ───────────── filtro por objetivo (portada) ─────────────
  function filtrar(obj) {
    $$('.js-obj').forEach((o) => o.classList.toggle('activo', o.dataset.obj === obj));
    $$('.sec[id] .grid').forEach((grid) => {
      const sec = grid.closest('.sec'), filtro = $('.js-filtro', sec);
      if (!filtro) return;
      let visibles = 0;
      $$('.card', grid).forEach((card) => {
        const fuera = !!obj && card.dataset.obj.split(' ').indexOf(obj) < 0;
        card.classList.toggle('fuera', fuera);
        if (!fuera) visibles++;
      });
      sec.hidden = !visibles;
      filtro.hidden = !obj;
      if (obj) filtro.innerHTML = 'Viendo: ' + escapar(W.obj[obj]) + ' (' + visibles + ') <button type="button" class="js-ver-todo">Ver todo</button>';
    });
  }
  document.addEventListener('click', (e) => {
    const o = e.target.closest('.js-obj');
    if (o) {
      e.preventDefault();
      filtrar(o.classList.contains('activo') ? '' : o.dataset.obj);
      const destino = $$('.sec[id]').find((s) => !s.hidden && $('.js-filtro', s));
      if (destino) destino.scrollIntoView();
    } else if (e.target.closest('.js-ver-todo, .cab__nav a, .pie nav a')) filtrar('');
  });

  // ───────────── recomendador (portada) ─────────────
  const quiz = $('.js-quiz');
  if (quiz) {
    // Las opciones salen de los objetivos del catálogo (datos/productos.mjs).
    const GRUPOS = { Cuerpo: [], Piel: [] };
    Object.keys(W.objg || {}).forEach((id) => { if (GRUPOS[W.objg[id]]) GRUPOS[W.objg[id]].push([W.obj[id], id]); });
    const PREGUNTAS = {
      inicio: { t: '¿Qué quieres cuidar primero?', ops: [['Mi piel', 'piel'], ['Mi cuerpo y mi energía', 'cuerpo']] },
      piel: { t: '¿Qué buscas para tu piel?', clave: 'meta', sig: 'fin', ops: GRUPOS.Piel },
      cuerpo: { t: '¿Cuál es tu objetivo principal?', clave: 'meta', sig: 'fin', ops: GRUPOS.Cuerpo },
    };
    // Recomienda hasta 3 productos con ese objetivo; primero los que lo tienen como objetivo principal.
    function recomendar(r) {
      const ids = Object.keys(P).filter((id) => P[id].o.indexOf(r.meta) >= 0);
      ids.sort((x, y) => P[x].o.indexOf(r.meta) - P[y].o.indexOf(r.meta));
      return ids.slice(0, 3).map((id) => [id, P[id].t]);
    }

    let resp = {}, paso = 1;
    function preguntar(clave) {
      const q = PREGUNTAS[clave];
      quiz.innerHTML = '<p class="quiz__paso">Pregunta ' + paso + ' de 2</p><h3>' + q.t + '</h3><div class="quiz__ops">'
        + q.ops.map((o, i) => '<button type="button" data-i="' + i + '">' + o[0] + '</button>').join('') + '</div>';
      quiz.onclick = (e) => {
        const b = e.target.closest('button[data-i]');
        if (!b) return;
        const op = q.ops[b.dataset.i];
        paso++;
        if (!q.clave) return preguntar(op[1]);
        resp[q.clave] = op[1];
        q.sig === 'fin' ? resultado() : preguntar(q.sig);
      };
    }
    function resultado() {
      const picks = (recomendar(resp) || []).filter((x) => x && P[x[0]]);
      if (!picks.length) return reiniciar();
      const c = calcular(picks.map((x) => ({ id: x[0], q: 1 })));
      quiz.innerHTML = '<p class="quiz__paso">Te recomendamos</p><h3>' + picks.length + (picks.length === 1 ? ' producto' : ' productos') + ' para ' + escapar(W.obj[resp.meta]).toLowerCase() + '</h3><div class="quiz__res">'
        + picks.map((x, i) => '<div class="quiz__item"><img src="' + foto(x[0]) + '" alt="" width="56" height="56"><div><a href="' + url(x[0]) + '">' + (i + 1) + '. ' + escapar(P[x[0]].n) + '</a><small>' + escapar(x[1]) + '</small></div><b>' + plata(P[x[0]].pr) + '</b></div>').join('')
        + '</div><p class="quiz__total"><span>Rutina completa' + (c.d ? ' con ' + Math.round(c.d * 100) + '% de descuento' : '') + '</span><span class="precio"><b>' + plata(c.total) + '</b>' + (c.d ? ' <s>' + plata(c.subtotal) + '</s>' : '') + '</span></p>'
        + '<button type="button" class="cod js-rutina" style="width:100%" data-ids="' + picks.map((x) => x[0]).join(',') + '">Agregar los ' + picks.length + '</button>'
        + '<button type="button" class="quiz__otra" data-otra>Empezar de nuevo</button>';
      quiz.onclick = (e) => { if (e.target.closest('[data-otra]')) reiniciar(); };
    }
    function reiniciar() { resp = {}; paso = 1; preguntar('inicio'); }
    reiniciar();
  }

  // ───────────── efectos: aparición, cartas, scroll y galería ─────────────
  const QUIETO = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const FINO = window.matchMedia('(hover: hover) and (pointer: fine)').matches;

  // Títulos partidos en palabras para que entren una por una.
  $$('.sec__cab h2').forEach((h) => {
    h.innerHTML = h.textContent.split(' ').map((p, i) => '<span class="pal" style="--n:' + i + '">' + escapar(p) + '</span>').join(' ');
  });

  if ('IntersectionObserver' in window) {
    const io = new IntersectionObserver((entradas) => {
      entradas.forEach((en) => {
        if (!en.isIntersecting) return;
        const el = en.target;
        el.classList.add('vis');
        io.unobserve(el);
        if (el.classList.contains('card') && !QUIETO) { el.classList.add('brilla'); setTimeout(() => el.classList.remove('brilla'), 2200); }
        // Al terminar se limpia para no retrasar el hover de las tarjetas.
        setTimeout(() => { el.classList.remove('rev', 'vis'); el.style.transitionDelay = ''; }, 1500);
      });
    }, { rootMargin: '0px 0px -8% 0px' });
    $$('.sec__cab, .card, .obj, .rut, .cat, .bx, .pasos li, .quiz').forEach((el) => {
      const hermanos = Array.from(el.parentNode.children);
      el.style.transitionDelay = Math.min(hermanos.indexOf(el) % 4, 7) * 70 + 'ms';
      el.classList.add('rev');
      io.observe(el);
    });
  }

  // Cartas: el brillo sigue al cursor y muestran la segunda foto.
  if (FINO && !QUIETO) {
    $$('.card').forEach((card) => {
      card.addEventListener('pointermove', (e) => {
        const r = card.getBoundingClientRect();
        const x = (e.clientX - r.left) / r.width, y = (e.clientY - r.top) / r.height;
        card.classList.add('mueve');
        card.style.setProperty('--mx', (x * 100).toFixed(1) + '%');
        card.style.setProperty('--my', (y * 100).toFixed(1) + '%');
      });
      card.addEventListener('pointerleave', () => {
        card.classList.remove('mueve');
        card.style.setProperty('--rx', '0deg');
        card.style.setProperty('--ry', '0deg');
      });
    });
  }
  if (FINO) {
    document.addEventListener('pointerover', (e) => {
      const f2 = e.target.closest && e.target.closest('.card') && $('.card__f2[data-src]', e.target.closest('.card'));
      if (!f2) return;
      f2.onload = () => f2.classList.add('lista');
      f2.src = f2.dataset.src;
      f2.removeAttribute('data-src');
    });
  }

  // Cositas bajo encargo: buscador y filtro por grupo.
  const buscar = $('.js-buscar');
  if (buscar) {
    const grupos = $$('.js-grupo'), botones = $$('.js-grupos button');
    let grupo = '';
    const sinTildes = (t) => t.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
    const aplicar = () => {
      const q = sinTildes(buscar.value.trim());
      let total = 0;
      grupos.forEach((g) => {
        let n = 0;
        $$('.card', g).forEach((card) => {
          const ve = (!grupo || card.dataset.grupo === grupo) && (!q || sinTildes(card.dataset.busca).indexOf(q) >= 0);
          card.classList.toggle('fuera', !ve);
          if (ve) n++;
        });
        g.hidden = !n;
        total += n;
      });
      $('.js-vacio').hidden = total > 0;
      const kits = $('.js-kits');
      if (kits) kits.hidden = !!(q || grupo);
    };
    buscar.addEventListener('input', aplicar);
    botones.forEach((b) => b.addEventListener('click', () => {
      grupo = b.dataset.grupo;
      botones.forEach((x) => x.classList.toggle('activo', x === b));
      aplicar();
    }));
    // Si llega con #grupo desde la portada, se filtra ese grupo.
    const desdeHash = botones.find((b) => b.dataset.grupo && location.hash && $('#' + CSS.escape(location.hash.slice(1)))?.dataset.grupo === b.dataset.grupo);
    if (desdeHash) desdeHash.click();
  }

  // Mano de cartas del hero: baraja sola, se inclina con el cursor y se pausa al pasar encima.
  const mano = $('.mano');
  if (mano) {
    const cartas = $$('.mano__c', mano);
    let pos = cartas.map((c) => parseInt(c.style.getPropertyValue('--i'), 10) || 0);
    const pintar = () => cartas.forEach((c, k) => {
      c.style.setProperty('--i', pos[k]);
      c.style.setProperty('--z', 5 - Math.abs(pos[k]));
      c.classList.toggle('frente', pos[k] === 0);
    });
    pintar();
    if (!QUIETO) {
      let reloj = 0;
      const girar = () => {
        if (document.hidden) return;
        cartas.forEach((c) => { c.style.animation = 'none'; });
        pos = pos.map((i, k) => {
          if (i < 2) return i + 1;
          // La del extremo vuela en arco por detrás hasta el otro lado.
          cartas[k].classList.add('vuela');
          setTimeout(() => cartas[k].classList.toggle('vuela', false), 480);
          return -2;
        });
        pintar();
      };
      const iniciar = () => { clearInterval(reloj); reloj = setInterval(girar, 2600); };
      mano.addEventListener('pointerenter', () => clearInterval(reloj));
      mano.addEventListener('pointerleave', () => { mano.style.setProperty('--rx', '0deg'); mano.style.setProperty('--ry', '0deg'); iniciar(); });
      if (FINO) mano.addEventListener('pointermove', (e) => {
        const r = mano.getBoundingClientRect();
        mano.style.setProperty('--ry', (((e.clientX - r.left) / r.width - 0.5) * 16).toFixed(2) + 'deg');
        mano.style.setProperty('--rx', ((0.5 - (e.clientY - r.top) / r.height) * 10).toFixed(2) + 'deg');
      });
      setTimeout(iniciar, 1600);
    }
  }

  // Carril de destacados: en escritorio queda fijo y el scroll lo mueve de lado.
  const rail = $('.js-rail');
  const medirRail = () => {
    if (!rail) return;
    const fijar = !QUIETO && window.matchMedia('(min-width: 860px)').matches;
    rail.classList.toggle('pin', fijar);
    rail.style.setProperty('--largo', fijar ? Math.max(0, $('.rail__pista', rail).scrollWidth - window.innerWidth) + 'px' : '0px');
  };

  // Un solo lector de scroll: progreso de la página, del hero y de cada bloque con data-sp.
  const conSp = $$('[data-sp]'), hero = $('.hero'), barraProg = $('.prog');
  let pedido = false;
  function alBajar() {
    pedido = false;
    const vh = window.innerHeight, total = document.documentElement.scrollHeight - vh;
    if (barraProg) barraProg.style.setProperty('--prog', total > 0 ? Math.min(1, window.scrollY / total).toFixed(4) : 0);
    if (QUIETO) return;
    if (hero) {
      const r = hero.getBoundingClientRect();
      if (r.bottom > 0) hero.style.setProperty('--s', Math.min(1, Math.max(0, -r.top / (r.height * .7))).toFixed(3));
    }
    conSp.forEach((el) => {
      const r = el.getBoundingClientRect();
      if (r.bottom < -80 || r.top > vh + 80) return;
      const p = el.dataset.sp === 'fijo'
        ? -r.top / Math.max(1, r.height - vh)          // recorrido dentro de un bloque fijo
        : (vh - r.top) / (vh + r.height);              // paso por la pantalla
      el.style.setProperty('--p', Math.min(1, Math.max(0, p)).toFixed(4));
    });
  }
  const pedir = () => { if (!pedido) { pedido = true; requestAnimationFrame(alBajar); } };
  window.addEventListener('scroll', pedir, { passive: true });
  window.addEventListener('resize', () => { medirRail(); pedir(); });
  window.addEventListener('load', () => { medirRail(); pedir(); });
  medirRail(); alBajar();

  // Galería del producto: miniaturas que llevan a cada foto.
  $$('.js-gal').forEach((gal) => {
    const pista = $('.gal__pista', gal), minis = $$('.gal__minis button', gal);
    if (!pista || !minis.length) return;
    const marcar = (i) => minis.forEach((m, n) => m.setAttribute('aria-current', n === i ? 'true' : 'false'));
    minis.forEach((m, i) => m.addEventListener('click', () => { pista.scrollTo({ left: pista.clientWidth * i, behavior: QUIETO ? 'auto' : 'smooth' }); marcar(i); }));
    let t;
    pista.addEventListener('scroll', () => { clearTimeout(t); t = setTimeout(() => marcar(Math.round(pista.scrollLeft / pista.clientWidth)), 60); }, { passive: true });
  });

  leer();
  pintarCuenta(false);
  window.addEventListener('storage', (e) => { if (e.key === CLAVE) { leer(); pintarCuenta(false); if (dlgCarro.open) pintarCarro(); } });
  window.wets = { abrirCarro: abrirCarro, pedir: abrirFormulario };
})();
