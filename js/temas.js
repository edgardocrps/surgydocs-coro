// 8.39 / 8.40: seis temas con identidad propia (Ajustes > Diseño), igual que en Android (Temas.kt y TemasInicio.kt).
//   CLASICO  monitor de quirófano: trazo de ECG, panel de casillas con líneas finas, pestañas rectas.
//   SUAVE    archivador: carpetas con ceja que se abren, hojas de papel, títulos con serifa.
//   CALIDO   mosaico: bloques de color que rebotan; el color del bloque llena la pantalla al abrirlo.
//   VIVO     portada con órgano en relieve, tarjetas que se expanden hasta ser la historia, menú en píldora.
//   VERDE    tinta negra sobre verde: los días en puntos, barra de punta inclinada y formatos en círculos encimados que se reparten.
//   CRISTAL  vidrio líquido: la distribución de Vivo con superficies translúcidas sobre un fondo de luces.
// Solo cambian la pantalla: lo que se escribe, se guarda y se imprime no pasa por aquí.

const Temas = (() => {
  const LISTA = [['CLASICO', 'Clásico', 'Monitor de quirófano'], ['SUAVE', 'Suave', 'Archivador de carpetas'],
    ['CALIDO', 'Cálido', 'Mosaico de colores'], ['VIVO', 'Vivo', 'Tarjetas que se expanden'], ['VERDE', 'Verde', 'Puntos y círculos'], ['CRISTAL', 'Cristal', 'Vidrio líquido (Liquid Glass)']];
  function actual() {
    let d = null; try { d = localStorage.getItem('surgydocs_diseno'); } catch (_) {}
    return LISTA.some((t) => t[0] === d) ? d : 'CLASICO';
  }
  const quieto = () => !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);

  // ------------------------------------------------------------------ rótulos

  const SIGLAS = new Set('AA AAST AB ABC ACV AI AIR AIT AMB AP API AST ASA ATLS AVPU BH BUN CAE CD CDC CI CK CKD CMH CP CPRE CR CT CV DB DH DIU DM DPC DS DVP EAP ECG ECO EEF EHS EKG EO EPOC ETS EU EV EVA FAB FAST FC FFA FFE FGSI FIB FID FII FR FUR GAS GEB GET GGT HB HBPM HC HCM HCT HD HDA HDI HGB HH HI HIV HNF HTA HTO HTP IAM IC ID II III IIIA IIIB IIIC IM IMC INR IPA IRC ISS ISSS ITB ITU IV IVA IVB IVC IVD IX KCL KTTP LCDA LDH LINF LQ LT MAF MB MELD MII MID MOSM MPPS MSD MSI NG NH NP NPT NPO NR OCE OD OI OMS ORL PA PAD PAF PAM PAS PCR PDF PFC PIC PLT PO PRS PSA PT PTH PTT PTS PVC RCP RCRI RDW RHA RPM RTS RTU RV RX SAT SC SDRA SIRS SNC SNG SOFA SOS SV TA TAC TBC TCE TDAP TEP TEV TGO TGP TP TPT TR TSH TT TVP UCI UNEFM USG UUI VAC VCM VDRL VI VIH VII VIII VO VPH VPP VSG WBC WPS XI XII ADA UCIN CPK HDL LDL RM AINES'.split(' '));
  SIGLAS.add(INSTITUCION.hospitalTitulo.split(' ').pop());   // la sigla de cada institución sale de config.js
  const UNIDADES = { MMHG: 'mmHg', MG: 'mg', ML: 'mL', DL: 'dL', KG: 'kg', KCAL: 'kcal', MEQ: 'mEq', SATO: 'SatO', LPM: 'lpm', RPM: 'rpm', UI: 'UI', CMH: 'cmH', USB: 'USB', ONEDRIVE: 'OneDrive' };
  const PROPIOS = new Set('CAPRINI WELLS GLASGOW GOOGLE DRIVE WORD WINDOWS APACHE MURPHY MCBURNEY ROVSING BLUMBERG KEHR WAGNER ALVARADO CHILD PUGH FORREST TOKIO ROCKALL BLATCHFORD RANSON ATLANTA BALTHAZAR HINCHEY BOEY CLAVIEN DINDO GUSTILO ANDERSON FOURNIER PARKLAND LAPLACE GRAM RINGER FOLEY LEVIN PENROSE JACKSON PRATT LICHTENSTEIN BASSINI SHOULDICE RUTKOW ROMBERG BABINSKI CORO BENAIM WALLACE GOLDMAN LEE MIRIZZI CHARCOT REYNOLDS DOUGLAS GIORDANO NYHUS LUND'.split(' '));
  const esLetra = (c) => c.toLowerCase() !== c.toUpperCase();
  const esMinuscula = (c) => esLetra(c) && c === c.toLowerCase();

  /** Rótulos de la pantalla: en mayúsculas en Clásico; en los demás temas, como una oración. */
  function rotulo(t) {
    t = String(t == null ? '' : t);
    if (actual() === 'CLASICO') return t;
    if (t.includes('\n')) return t.split('\n').map(rotulo).join('\n');
    let min = 0;
    for (const c of t) if (esMinuscula(c)) min++;
    const mixto = min > 3;
    let s = '', p = '';
    const cerrar = (fin) => {
      if (!p) return;
      if (mixto && p.length < 7) s += p;
      else if (p.length === 1) s += 'AEOUY'.includes(p) && !fin && !s.endsWith('-') ? p.toLowerCase() : p;
      else if (UNIDADES[p]) s += UNIDADES[p];
      else if (SIGLAS.has(p) || [...p].some(esMinuscula)) s += p;
      else if (PROPIOS.has(p)) s += p[0] + p.slice(1).toLowerCase();
      else s += p.toLocaleLowerCase('es');
      p = '';
    };
    for (const c of t) if (esLetra(c)) p += c; else { cerrar(c === ')' || c === '+' || c === '-'); s += c; }
    cerrar(true);
    if (['mg', 'mL', 'kg', 'mmHg', 'lpm', 'rpm'].some((u) => s.startsWith(u))) return s;
    // mayúscula al empezar (no si empieza por un número: "4 pacientes") y después de un punto ("Sin actividades. Toque…")
    let r = '', alta = true, previa = 0;
    for (let i = 0; i < s.length; i++) {
      const c = s[i];
      if (esLetra(c)) { r += alta ? c.toUpperCase() : c; alta = false; previa++; continue; }
      if (c >= '0' && c <= '9') alta = false;
      if (c === '.' && (previa > 3 || s[i - 1] === ')') && s[i + 1] === ' ') alta = true;
      previa = 0; r += c;
    }
    return r;
  }
  /** Clases cuyo texto es siempre un rótulo (h() los pasa por rotulo). */
  const ROTULOS = new Set(['cab-sub', 'cab-volver', 'cab-datos', 'enlace', 'vacio', 'etiqueta', 'etiqueta-suave', 'filtro', 'recordatorio', 'dato-t', 'm-t', 't2', 't3',
    'hojas', 'nav-t', 'titulo-ayudas', 'chip', 'sugerencia', 'seccion-titulo', 'pildora', 'ed-modulo', 'cat-categoria', 'cat-boton', 'ev-tipo', 'mes', 'nota', 'carpeta-guardia-t', 'casillas-resumen']);

  const saludo = () => { const x = new Date().getHours(); return x >= 5 && x < 12 ? 'Buenos días' : x >= 12 && x < 19 ? 'Buenas tardes' : 'Buenas noches'; };

  // ------------------------------------------------------------------ dibujos

  /** Trazo de ECG que se dibuja de izquierda a derecha (Clásico). */
  function ecg(clase = '') {
    const s = h('div.ecg' + (clase ? '.' + clase : ''), { 'aria-hidden': 'true' });
    let d = 'M0 38', x = 26;
    for (; x < 1500; x += 118) d += `H${x}q7-9 14 0h10l4 5 6-36 7 52 5-21h10q10-14 20 0`;
    s.innerHTML = `<svg viewBox="0 0 1500 62" preserveAspectRatio="xMinYMid slice"><path pathLength="1" d="${d}H1500"/></svg>`;
    return s;
  }
  const ORGANO = `<svg viewBox="0 0 172 182" aria-hidden="true"><defs>
<radialGradient id="tg1" cx=".34" cy=".26" r=".95"><stop offset="0" stop-color="#fff"/><stop offset=".36" stop-color="#F2F1F6"/><stop offset=".7" stop-color="#C3C9DE"/><stop offset="1" stop-color="#8390BD"/></radialGradient>
<linearGradient id="tg2" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#fff" stop-opacity=".95"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></linearGradient>
<filter id="tf1" x="-30%" y="-30%" width="160%" height="160%"><feGaussianBlur stdDeviation="7"/></filter><filter id="tf2" x="-30%" y="-30%" width="160%" height="160%"><feGaussianBlur stdDeviation="2.6"/></filter></defs>
<path d="M66 8c13-4 20 3 20 13 0 14 1 21 9 23 10-26 44-31 56-4 12 29 2 72-26 97-23 20-55 25-78 13-11-6-17-1-19 9-2 12-22 11-21-3 1-24 17-40 40-34 22 5 39-5 40-24 1-18-10-29-13-49-2-15-3-37-8-41z" fill="#2B55B8" opacity=".35" filter="url(#tf1)" transform="translate(6 12)"/><path d="M66 8c13-4 20 3 20 13 0 14 1 21 9 23 10-26 44-31 56-4 12 29 2 72-26 97-23 20-55 25-78 13-11-6-17-1-19 9-2 12-22 11-21-3 1-24 17-40 40-34 22 5 39-5 40-24 1-18-10-29-13-49-2-15-3-37-8-41z" fill="url(#tg1)"/>
<path d="M111 40c11-13 28-8 32 8 5 21-1 45-14 63" fill="none" stroke="url(#tg2)" stroke-width="13" stroke-linecap="round" filter="url(#tf2)"/>
<path d="M72 14c6 0 7 7 7 13 1 12 3 26 9 36" fill="none" stroke="#fff" stroke-width="4.5" stroke-linecap="round" opacity=".85" filter="url(#tf2)"/>
<path d="M118 138c-20 15-48 18-66 7" fill="none" stroke="#5F6FA8" stroke-width="7" stroke-linecap="round" opacity=".38" filter="url(#tf2)"/>
<path d="M101 60c7 24 11 45-3 62M117 50c12 26 11 54-8 80" fill="none" stroke="#8B97C2" stroke-width="2.6" stroke-linecap="round" opacity=".34" filter="url(#tf2)"/></svg>`;
  const organo = () => h('div.organo', { html: ORGANO });
  const flecha = () => h('span.icono.fle', { html: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M7 17 17 7M8.5 7H17v8.5"/></svg>' });

  /** Anillo de Cálido: ingresos de hoy sobre el total de pacientes. */
  function anillo(fraccion, texto) {
    const l = 2 * Math.PI * 42, f = Math.max(0.02, Math.min(1, fraccion || 0));
    return h('div.anillo', { style: `--l:${l.toFixed(1)};--v:${(l * (1 - f)).toFixed(1)}`, html: `<svg viewBox="0 0 106 106" aria-hidden="true"><circle cx="53" cy="53" r="42" class="base"/><circle cx="53" cy="53" r="42" class="v" transform="rotate(-90 53 53)"/>` +
      `<text x="53" y="63" text-anchor="middle" font-size="29" font-weight="800">${texto}</text></svg>` });
  }

  /** Cálido: tamaño de cada bloque sin dejar huecos (mosaico de 6 columnas). cortos = los nombres caben en un tercio del ancho. */
  function repartir(n, cortos) {
    const l = [];
    for (let q = n, i = 0; q > 0; i++) {
      const turno = cortos ? [4, 3, 2][i % 3] : [4, 2][i % 2];
      const k = turno <= q ? turno : q >= 2 ? (cortos ? Math.min(q, 3) : 2) : 1;
      l.push(...({ 4: [[3, 3], [3, 2], [3, 2], [3, 1]], 3: [[2, 2], [2, 2], [2, 2]], 2: [[3, 2], [3, 2]] }[k] || [[6, 1]]));
      q -= k;
    }
    return l;
  }

  // ------------------------------------------------------------------ Verde: puntos y círculos

  /** Marca del tema: cuatro pétalos en cruz. */
  const petalo = () => h('div.petalo', { 'aria-hidden': 'true', html: '<svg viewBox="0 0 42 42" fill="currentColor"><circle cx="21" cy="10.6" r="9.9"/><circle cx="31.4" cy="21" r="9.9"/><circle cx="21" cy="31.4" r="9.9"/><circle cx="10.6" cy="21" r="9.9"/><circle cx="21" cy="21" r="5"/></svg>' });

  /** Una columna por día y un punto por documento; al pasar el dedo o el ratón se lee cada día. */
  function puntos(valores, dias) {
    const filas = 10, n = valores.length, porPunto = Math.max(1, Math.ceil(Math.max(0, ...valores) / filas));
    let s = '';
    for (let i = 0; i < n; i++) for (let j = 0; j < filas; j++) {
      const on = j < Math.ceil(valores[i] / porPunto);
      s += `<circle cx="${i * 12 + 6}" cy="${(filas - j) * 12 - 6}" r="4.7" class="${on ? 'on ' : ''}c${i}"${on ? ` style="--n:${i + j}"` : ''}/>`;
    }
    const et = h('span.dia-et', { hidden: true });
    const el = h('div.dias', { role: 'img', 'aria-label': `Documentos de los últimos ${n} días: ${valores.reduce((a, b) => a + b, 0)}. Hoy: ${valores[n - 1]}` },
      h('div.dias-g', { html: `<svg viewBox="0 0 ${n * 12} ${filas * 12}" aria-hidden="true">${s}</svg>` }), et, h('div.dias-p', h('span', dias[0]), h('span', 'hoy')));
    let antes = -1, t = null;
    const leer = (e) => {
      const r = el.getBoundingClientRect(), i = Math.max(0, Math.min(n - 1, Math.floor((e.clientX - r.left) / r.width * n)));
      clearTimeout(t); if (i === antes) return;
      el.querySelectorAll('.ve').forEach((x) => x.classList.remove('ve')); el.querySelectorAll('.c' + i).forEach((x) => x.classList.add('ve')); el.classList.add('leyendo'); antes = i;
      et.hidden = false; et.textContent = `${dias[i]}, ${valores[i]}`;
      et.style.left = Math.max(44, Math.min(r.width - 44, (i + 0.5) / n * r.width)) + 'px';
      et.style.top = Math.max(0, (filas - Math.ceil(valores[i] / porPunto)) / filas * (r.width * filas / n) - 32) + 'px';
    };
    const soltar = (ms) => { clearTimeout(t); t = setTimeout(() => { el.classList.remove('leyendo'); el.querySelectorAll('.ve').forEach((x) => x.classList.remove('ve')); et.hidden = true; antes = -1; }, ms); };
    el.addEventListener('pointerdown', leer); el.addEventListener('pointermove', leer);
    el.addEventListener('pointerup', () => soltar(1800)); el.addEventListener('pointerleave', () => soltar(500)); el.addEventListener('pointercancel', () => soltar(300));
    return el;
  }

  /** Barra gruesa con la punta inclinada: lo de hoy frente al día más cargado del mes. */
  const sesgada = (fraccion, dentro, fuera, tocar) => h('button.sesgo' + (fraccion >= 0.98 ? '.llena' : ''), { type: 'button', style: `--v:${Math.round(100 * Math.min(1, fraccion))}%`, onclick: tocar }, h('span.sesgo-t', dentro), h('span.sesgo-f', fuera));

  const redondos = (l) => h('div.circulos', l.map((f) => { const b = h('button.circulo', { type: 'button', onclick: f.tocar }, h('span.circ', icono(f.icono)), h('b', (f.fijada ? '★ ' : '') + f.titulo)); if (f.preparar) f.preparar(b); return b; }));

  /** Grupo de formatos: cerrado, los círculos están encimados; al tocarlo se reparten con su nombre debajo. */
  function grupo(titulo, l, abierto, alCambiar, nota) {
    const el = h('section.losa' + (abierto ? '.ab' : ''));
    const cab = h('button.losa-cab', { type: 'button', 'aria-expanded': String(!!abierto) }, h('span.losa-t', `${titulo} (${l.length})`), h('span.losa-b', icono('mas')));
    const rej = redondos(l);
    el.append(cab, rej, nota ? h('div.losa-nota', nota) : '');
    const accesibles = () => rej.querySelectorAll('.circulo').forEach((b) => { b.tabIndex = el.classList.contains('ab') ? 0 : -1; });
    accesibles();
    const alternar = () => {
      const antes = [...rej.children].map((b) => b.firstChild.getBoundingClientRect()), alto = el.offsetHeight;
      const ab = el.classList.toggle('ab'); cab.setAttribute('aria-expanded', String(ab)); accesibles(); alCambiar(ab);
      if (quieto()) return;
      const curva = { duration: 420, easing: 'cubic-bezier(.25,.9,.3,1)' };
      el.animate([{ height: alto + 'px' }, { height: el.offsetHeight + 'px' }], curva);
      [...rej.children].forEach((b, i) => {
        const c = b.firstChild, d = c.getBoundingClientRect(), a = antes[i];
        if (a.width && d.width) c.animate([{ transform: `translate(${a.left + a.width / 2 - d.left - d.width / 2}px, ${a.top + a.height / 2 - d.top - d.height / 2}px) scale(${a.width / d.width})` }, { transform: 'none' }], curva);
        if (ab) b.lastChild.animate([{ opacity: 0 }, { opacity: 0, offset: 0.5 }, { opacity: 1 }], curva);
      });
    };
    // cerrada, toda la losa es un solo botón
    el.addEventListener('click', (e) => { if (cab.contains(e.target) || !el.classList.contains('ab')) { e.stopPropagation(); e.preventDefault(); alternar(); } }, true);
    return el;
  }

  /** Los puntos crecen desde el dedo hasta cubrir la pantalla; al quitarse queda el editor. */
  function lluvia(z, alCubrir) {
    const c = h('canvas.lluvia'), k = Math.min(2, devicePixelRatio || 1), w = innerWidth, a = innerHeight;
    c.width = w * k; c.height = a * k; document.body.append(c);
    const g = c.getContext('2d'); g.scale(k, k); g.fillStyle = getComputedStyle(document.documentElement).getPropertyValue('--tinta') || '#000';
    const x0 = z ? z.x + z.w / 2 : w / 2, y0 = z ? z.y + z.h / 2 : a / 2, s = Math.max(46, Math.sqrt(w * a / 220)), lejos = Math.hypot(Math.max(x0, w - x0), Math.max(y0, a - y0)), t0 = performance.now();
    let listo = false;
    const fin = () => { if (!listo) { listo = true; alCubrir(); const x = c.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 220, fill: 'both' }); x.onfinish = () => c.remove(); setTimeout(() => c.remove(), 500); } };
    const paso = (ahora) => {
      if (listo) return;
      const q = Math.min(1, (ahora - t0) / 430), t = q * q * (3 - 2 * q);
      g.clearRect(0, 0, w, a); g.beginPath();
      for (let y = s / 2; y < a + s; y += s) for (let x = s / 2; x < w + s; x += s) {
        const e = Math.max(0, Math.min(1, t * 1.6 - Math.hypot(x - x0, y - y0) / lejos * 0.6));
        if (e > 0) { g.moveTo(x + s * 0.72 * e, y); g.arc(x, y, s * 0.72 * e, 0, 7); }
      }
      g.fill();
      if (q < 1) requestAnimationFrame(paso); else fin();
    };
    requestAnimationFrame(paso); setTimeout(fin, 700);
  }

  /** Bienvenida: cruz de puntos que se enciende desde el centro. */
  function cruz() {
    let s = '';
    for (let i = 0; i < 13; i++) for (let j = 0; j < 13; j++) { const x = Math.abs(i - 6), y = Math.abs(j - 6), on = (x <= 1 && y <= 5) || (y <= 1 && x <= 5); s += `<circle cx="${i * 18 + 9}" cy="${j * 18 + 9}" r="${on ? 7.6 : 3.6}" class="${on ? 'on' : ''}" style="--n:${Math.hypot(x, y).toFixed(1)}"/>`; }
    return h('div.cruz', { 'aria-hidden': 'true', html: `<svg viewBox="0 0 234 234">${s}</svg>` });
  }

  // ------------------------------------------------------------------ grupos de formatos

  /** l: [{ id, icono, titulo, sub, puesto, fijada, preparar(boton), tocar }]. Cada tema arma su propia cuadrícula. */
  function cuadricula(l) {
    const t = actual();
    const nombre = (f) => (f.fijada ? '★ ' : '') + f.titulo;
    const poner = (b, f) => { if (f.preparar) f.preparar(b); return b; };
    if (t === 'SUAVE') return h('div.hojitas', l.map((f, i) => poner(h('button.hojita', { type: 'button', style: `--n:${Math.min(i, 9)}`, onclick: f.tocar }, icono(f.icono), h('span.crece', h('b', nombre(f)), f.sub ? h('small', f.sub) : null)), f)));
    if (t === 'CALIDO') {
      const cortos = l.every((f) => f.titulo.length <= 18 && f.titulo.split(' ').every((p) => p.length <= 11));
      const tramos = repartir(l.length, cortos);
      return h('div.mos', l.map((f, i) => poner(h(`button.bl.cf${f.puesto % 6}.alto${tramos[i][1]}`, { type: 'button', style: `--n:${Math.min(i, 9)};--w:${tramos[i][0]};--h:${tramos[i][1]}`, onclick: f.tocar },
        h('span.bl-t.ajustar', { 'data-grupo': 'mosaico' + (cortos ? 1 : 2) }, nombre(f)), icono(f.icono)), f)));
    }
    if (t === 'VERDE') return redondos(l);
    if (t === 'VIVO' || t === 'CRISTAL') return h('div.regs', l.map((f) => poner(h('button.reg', { type: 'button', onclick: f.tocar }, h(`span.cua.cv${f.puesto % 6}`, icono(f.icono)), h('b.ajustar', { 'data-grupo': 'regs' }, nombre(f))), f)));
    return h('div.panel', l.map((f) => poner(h('button.celda', { type: 'button', onclick: f.tocar }, icono(f.icono), h('span.crece.ajustar', { 'data-grupo': 'panel' }, nombre(f))), f)));
  }

  /** Suave: carpeta con ceja. llenar(hojas) se llama la primera vez que se abre. */
  function carpeta(i, titulo, resumen, abierta, llenar, alCambiar) {
    const hojas = h('div.hojas-c');
    let llena = false;
    const asegurar = () => { if (!llena) { llena = true; llenar(hojas); } };
    const el = h(`section.carp.cc${i % 6}`, { style: `--x:${[0, 58, 116][i % 3]}px` },
      h('button.ceja', { type: 'button' }, titulo),
      h('div.cuer', h('button.res', { type: 'button', 'aria-label': titulo }, h('span', resumen), h('span.v', '⌄')), h('div.pleg', h('div', hojas))));
    const poner = (ab) => { if (ab) asegurar(); el.classList.toggle('ab', ab); };
    if (abierta) poner(true);
    const alternar = () => { const ab = !el.classList.contains('ab'); poner(ab); if (alCambiar) alCambiar(ab, el, poner); requestAnimationFrame(() => ajustarTextos(hojas)); };
    el.querySelector('.ceja').addEventListener('click', alternar);
    el.querySelector('.res').addEventListener('click', alternar);
    el.cerrar = () => poner(false);
    return el;
  }

  /** Fila de pastillas (Vivo y Cristal: grupos de formatos, con su dibujo y en mayúsculas). */
  const DIBUJOS = { Historias: 'mod_notacg', 'Hospitalización': 'mod_evolucion', Documentos: 'mod_informe', Formatos: 'mod_curvas', Herramientas: 'mod_npt', Electivos: 'mod_electivo' };
  const pastillas = (l, elegida, alElegir) => h('div.filtros.grupos', l.map((t, i) => h('button.filtro' + (i === elegida ? '.activo' : ''), { type: 'button', onclick: () => alElegir(i) }, icono(DIBUJOS[t] || 'formatos'), h('span', t))));

  // ------------------------------------------------------------------ movimientos

  let tocado = null;
  document.addEventListener('pointerdown', (e) => {
    const b = e.target.closest && e.target.closest('button');
    if (b) { const r = b.getBoundingClientRect(); tocado = { x: r.left, y: r.top, w: r.width, h: r.height, t: Date.now() }; }
  }, true);
  const mover = (el, k, ms, curva = 'cubic-bezier(.25,.9,.3,1)') => (quieto() || !el || !el.animate ? null : el.animate(k, { duration: ms, easing: curva }));

  /** Cambio de pantalla dentro del menú. */
  function entrar(pantalla, sentido) {
    const t = actual();
    if (t === 'CLASICO') mover(pantalla, [{ transform: `translateX(${sentido * 36}px)`, opacity: 0.2 }, { transform: 'none', opacity: 1 }], 220);
    else if (t === 'SUAVE') mover(pantalla, [{ transform: 'translateY(22px)', opacity: 0 }, { transform: 'none', opacity: 1 }], 300);
    else if (t === 'CALIDO') mover(pantalla, [{ transform: 'scale(.95)', opacity: 0 }, { transform: 'none', opacity: 1 }], 320, 'cubic-bezier(.3,1.5,.5,1)');
    else if (t === 'VERDE') {   // se abre en círculo desde el botón tocado
      const z = tocado && Date.now() - tocado.t < 1500 ? tocado : null, r = pantalla.getBoundingClientRect(), x = z ? z.x + z.w / 2 - r.left : r.width / 2, y = z ? z.y + z.h / 2 - r.top : innerHeight;
      mover(pantalla, [{ clipPath: `circle(0px at ${x}px ${y}px)` }, { clipPath: `circle(${Math.ceil(Math.hypot(Math.max(x, innerWidth), Math.max(y, innerHeight)))}px at ${x}px ${y}px)` }], 520, 'cubic-bezier(.4,.1,.3,1)');
    } else mover(pantalla, [{ opacity: 0 }, { opacity: 1 }], 240);
  }

  /** Abre el editor con el movimiento del tema. */
  function abrirEditor(capa) {
    const t = actual(), z = tocado && Date.now() - tocado.t < 4000 ? tocado : null;
    if (t === 'VERDE') { if (quieto()) return; capa.style.visibility = 'hidden'; lluvia(z, () => { capa.style.visibility = ''; }); return; }
    if (t === 'CLASICO') mover(capa, [{ transform: 'translateX(100%)' }, { transform: 'none' }], 300);
    else if (t === 'SUAVE') mover(capa, [{ transform: 'translateY(100%)' }, { transform: 'none' }], 420);
    else if (t === 'CALIDO') {
      const x = z ? z.x + z.w / 2 : innerWidth / 2, y = z ? z.y + z.h / 2 : innerHeight / 2, r = Math.hypot(Math.max(x, innerWidth - x), Math.max(y, innerHeight - y));
      mover(capa, [{ clipPath: `circle(24px at ${x}px ${y}px)` }, { clipPath: `circle(${Math.ceil(r)}px at ${x}px ${y}px)` }], 520, 'cubic-bezier(.4,.1,.3,1)');
    } else {
      const cab = capa.querySelector('.ed-cabecera');
      if (!cab || !z || quieto()) { mover(capa, [{ opacity: 0 }, { opacity: 1 }], 240); return; }
      const f = cab.getBoundingClientRect(), x = h('div.expande');
      const q = (a, b, c, d) => ({ left: a + 'px', top: b + 'px', width: c + 'px', height: d + 'px' });
      document.body.append(x);
      const an = x.animate([{ ...q(z.x, z.y, z.w, z.h), borderRadius: '22px', opacity: 0.6 }, { ...q(f.left, f.top, f.width, f.height), borderRadius: '28px', opacity: 1 }], { duration: 430, easing: 'cubic-bezier(.25,.9,.3,1)', fill: 'both' });
      capa.animate([{ opacity: 0 }, { opacity: 0, offset: 0.7 }, { opacity: 1 }], { duration: 560 });
      const quitar = () => mover(x, [{ opacity: 1 }, { opacity: 0 }], 130);
      an.onfinish = () => { quitar(); setTimeout(() => x.remove(), 130); };
      setTimeout(() => x.remove(), 900);
    }
  }

  /** Suave: sello "Guardada" sobre la hoja. */
  function sello(donde) {
    if (actual() !== 'SUAVE' || !donde) return;
    donde.querySelectorAll('.sello-g').forEach((x) => x.remove());
    const s = h('div.sello-g', 'Guardada');
    donde.append(s);
    mover(s, [{ transform: 'rotate(-7deg) scale(2.4)', opacity: 0 }, { transform: 'rotate(-7deg)', opacity: 1 }], 260);
    setTimeout(() => { const a = mover(s, [{ opacity: 1 }, { opacity: 0 }], 260); if (a) a.onfinish = () => s.remove(); else s.remove(); }, 1500);
  }

  // ------------------------------------------------------------------ cambio de tema

  /** Portada al abrir la app: ya se ve el carácter del tema. */
  function portada() {
    const a = document.getElementById('arranque'); if (!a) return;
    const centro = a.querySelector('.arranque-centro'), logo = a.querySelector('.logo'), t = actual();
    if (t === 'CLASICO') logo.after(ecg('grande'));
    else if (t === 'SUAVE') { const f = h('div.arr-carpetas', [0, 1, 2].map((i) => h('i.cc' + i, { style: `--n:${i}` }))); centro.prepend(f); f.append(logo); }
    else if (t === 'CALIDO') { logo.remove(); centro.prepend(h('div.mos.arr-mos', [['mod_apendice', 2, 2], ['mod_higado', 4, 1], ['mod_carro', 2, 1], ['mod_mama', 2, 1], ['mod_colon', 3, 1], ['mod_rinon', 3, 1]].map(([ic, w, al], i) => h('div.bl.cf' + i, { style: `--n:${i};--w:${w};--h:${al}` }, icono(ic))))); }
    else if (t === 'VERDE') { logo.remove(); centro.prepend(cruz()); }
    else { logo.remove(); centro.prepend(organo()); }
    const sub = a.querySelector('.arranque-sub'); if (sub) sub.textContent = rotulo(sub.textContent);
  }

  /** La aplicación se cierra y vuelve a entrar ya con el tema elegido. */
  function cambiar(d) {
    if (d === actual()) return;
    try { localStorage.setItem('surgydocs_diseno', d); } catch (_) { return; }
    const volver = () => location.reload();
    if (quieto()) { volver(); return; }
    const marco = h('div.cierre'); document.documentElement.classList.add('cerrando');
    document.body.append(marco);
    const partes = [...document.body.children].filter((e) => e !== marco && !e.hidden && e.tagName !== 'SCRIPT');
    for (const e of partes) e.animate([{ transform: getComputedStyle(e).transform === 'none' ? 'none' : getComputedStyle(e).transform, opacity: 1 }, { transform: 'scale(.72)', opacity: 1, offset: 0.5 }, { transform: 'scale(.3)', opacity: 0 }], { duration: 460, easing: 'cubic-bezier(.5,.1,.6,1)', fill: 'both' });
    setTimeout(volver, 480);
  }

  function miniVerde() {
    const r = (x, y, a, b, q, c) => `<rect x="${x}" y="${y}" width="${a}" height="${b}" rx="${q}" fill="${c}"/>`, o = (x, y, q, c) => `<circle cx="${x}" cy="${y}" r="${q}" fill="${c}"/>`;
    let s = [0, 1, 2, 3].map((q) => o(13 + 3.2 * Math.cos(q * Math.PI / 2), 13 + 3.2 * Math.sin(q * Math.PI / 2), 3.1, '#000')).join('') + o(89, 13, 5, '#000') + r(8, 24, 52, 6, 3, '#000');
    [1, 3, 2, 5, 4, 1, 6, 3, 2, 4, 6, 2, 5].forEach((n, i) => { for (let j = 0; j < 6; j++) s += o(11 + i * 6.5, 66 - j * 5.4, 2.1, j < n ? '#000' : '#5CA68A'); });
    s += r(6, 73, 88, 11, 5.5, '#84C6AB') + r(6, 73, 52, 11, 5.5, '#000') + r(6, 88, 88, 20, 9, '#84C6AB') + [0, 1, 2, 3, 4].map((i) => `<circle cx="${17 + i * 9}" cy="98" r="6.2" fill="#C4E4D6" stroke="#84C6AB" stroke-width="1.3"/>`).join('');
    s += o(13, 121, 6.5, '#000') + [0, 1, 2, 3, 4].map((i) => o(42 + i * 12, 121, 5, i ? '#fff' : '#000')).join('');
    return `<svg viewBox="0 0 100 130" aria-hidden="true">${s}</svg>`;
  }

  /** Ajustes > Diseño: los seis temas con su dibujo en miniatura. */
  function selector() {
    const mini = {
      CLASICO: '<i class="a"></i><i class="b"></i>' + '<i class="c"></i>'.repeat(6) + '<i class="n"></i>',
      SUAVE: '<i class="t"></i><i class="f cc0"></i><i class="f cc1"></i><i class="p"></i><i class="p"></i><i class="f cc2"></i><i class="n"></i>',
      CALIDO: '<i class="t"></i><i class="g"></i><i class="k cf0"></i><i class="k cf1"></i><i class="k cf2"></i><i class="k cf3"></i><i class="n"><b></b></i>',
      VIVO: '<i class="t"></i><i class="q"></i><i class="r"></i><i class="r"></i><i class="r"></i><i class="r"></i><i class="n"><b></b></i>',
      VERDE: miniVerde(),
      CRISTAL: '<i class="t"></i><i class="q"></i><i class="r"></i><i class="r"></i><i class="r"></i><i class="r"></i><i class="n"><b></b></i>',
    };
    return h('div.temas-rej', LISTA.map(([d, nombre, desc]) => h('button.tema-op' + (d === actual() ? '.activo' : ''), { type: 'button', 'aria-label': `Tema ${nombre}` + (d === actual() ? ', en uso' : ''), onclick: () => cambiar(d) },
      h('div.mini.mini-' + d.toLowerCase(), { html: mini[d] }), h('span.tema-tx', h('b', nombre + (d === actual() ? '  ✓' : '')), h('small', desc)))));
  }

  return { LISTA, actual, rotulo, ROTULOS, saludo, ecg, organo, flecha, anillo, petalo, puntos, sesgada, grupo, cuadricula, carpeta, pastillas, entrar, abrirEditor, sello, portada, cambiar, selector };
})();
const rotulo = Temas.rotulo;
