// 7.0: pantalla principal (igual que MainActivity de Android): Inicio, Pacientes, Agenda, Formatos y Ajustes.
const App = (() => {
  let modulos = [];
  let actual = 0;
  let carpetaAbierta = null;
  let porGuardias = INSTITUCION.clave === 'coro';      // 8.19 / 8.22 (solo SurgyDocs C): secciones por fecha, se puede apagar
  const guardiaAbierta = new Map();
  let filtroTexto = '';
  let filtroTipo = null;
  let diaAgenda = Fecha.hoy();
  let mesAgenda = (() => { const d = new Date(); d.setDate(1); return d; })();
  let pantalla, contenedor, barra, fab, capaEditor;

  const modulo = (id) => modulos.find((m) => m.id === id) || modulos[0];
  const HISTORIAS = () => modulos.filter((m) => !m.seguimiento);
  const SEGUIMIENTO = () => modulos.filter((m) => m.seguimiento);
  const segPorIds = (ids) => ids.map((id) => modulos.find((m) => m.id === id && m.seguimiento)).filter(Boolean);
  const grupos = () => [
    ['Emergencia · nuevo ingreso', HISTORIAS()],
    ['Hospitalización', segPorIds(Carpetas.HOSPITALIZACION)],
    ['Documentos', segPorIds(Carpetas.DOCUMENTOS)],
    ['Formatos', segPorIds(Carpetas.FORMATOS_CORO)],
    ['Herramientas', segPorIds(HerrOrden.ordenar(Carpetas.HERRAMIENTAS))],
    ['Electivos', segPorIds(Carpetas.ELECTIVOS)],
  ];

  // ------------------------------------------------------------------ navegación

  let vistaAnterior = '';
  function mostrar(i) {
    const sentido = i >= actual ? 1 : -1;
    actual = i;
    if (i !== 1) carpetaAbierta = null;
    pantalla.textContent = '';
    if (i === 0) inicio();
    else if (i === 1) {
      if (carpetaAbierta && Carpetas.agrupar(Almacen.listar()).some((c) => c.clave === carpetaAbierta)) carpeta(carpetaAbierta);
      else { carpetaAbierta = null; pacientes(); }
    } else if (i === 2) agenda();
    else if (i === 3) formatos();
    else ajustes();
    fab.hidden = i > 2;
    pantalla.dataset.vista = i;
    // 8.39: el movimiento del tema solo al pasar de una pantalla a otra (no al redibujar la misma)
    const vista = i + '|' + (carpetaAbierta || '');
    if (vistaAnterior && vista !== vistaAnterior) Temas.entrar(pantalla, sentido);
    vistaAnterior = vista;
    requestAnimationFrame(() => ajustarTextos(pantalla));
    barra.querySelectorAll('.nav-item').forEach((b, k) => b.classList.toggle('activo', k === i));
    ubicarMarca();
    contenedor.scrollTop = 0;
  }

  /** Marca del menú (raya, ficha o punto, según el tema): se desliza hasta la pantalla elegida. */
  function ubicarMarca() {
    const m = barra.querySelector('.nav-marca'), b = barra.querySelector('.nav-item.activo');
    if (!m) return;
    m.style.opacity = b && b.offsetWidth ? '1' : '0';
    if (b && b.offsetWidth) { m.style.width = b.offsetWidth + 'px'; m.style.transform = `translateX(${b.offsetLeft}px)`; }
  }

  const abrirHistoria = (id) => Editor.abrir({ id });
  const nuevaHistoria = (tipo) => Editor.abrir({ tipo });

  function mostrarEditor(el, tipo) {
    capaEditor.textContent = '';
    capaEditor.append(el);
    capaEditor.className = 'capa-editor cf' + (puesto(tipo) % 6);
    capaEditor.hidden = false;
    Temas.abrirEditor(capaEditor);
    document.body.classList.add('con-editor');
  }
  function cerrarEditor() {
    capaEditor.hidden = true;
    capaEditor.textContent = '';
    document.body.classList.remove('con-editor');
    mostrar(actual);
    sincronizarPronto();
  }

  // ------------------------------------------------------------------ CUENTA DE GOOGLE (8.3, app de Windows)

  let temporizadorSync = null;
  /** Sincroniza en segundo plano; avisar = mostrar el resultado (botón de Ajustes). Redibuja solo si los datos cambiaron. */
  async function sincronizarFondo(avisar = false) {
    if (!Nube.disponible() || !Nube.cuenta()) return;
    if (avisar && Nube.necesitaReconectar()) { reconectar(); return; }
    // Con un documento abierto no se sincroniza: lo bajado de Drive se reemplazaría por la versión del formulario al autoguardar.
    // Se sincroniza al cerrar el documento (cerrarEditor).
    if (Editor.abierto()) { if (avisar) aviso('Cierre el documento para sincronizar', true); return; }
    const r = await Nube.sincronizar();
    if (avisar) aviso(r.ok ? 'Sincronizado' : 'No se pudo sincronizar: ' + (r.error === 'reconectar' ? 'hay que entrar de nuevo con Google' : r.error), true);
    if ((avisar || r.cambio || Nube.necesitaReconectar()) && !Editor.abierto()) mostrar(actual);
  }
  /** Tras guardar un documento: se espera unos segundos para no sincronizar a cada tecla. */
  function sincronizarPronto() {
    if (!Nube.disponible() || !Nube.cuenta()) return;
    clearTimeout(temporizadorSync);
    temporizadorSync = setTimeout(() => sincronizarFondo(), 4000);
  }

  let capaLogin = null;
  function mostrarLogin() {
    if (capaLogin) return;
    const error = h('p.login-error', { hidden: true });
    const continuar = h('button.boton.cian.ancho', { type: 'button', onclick: async () => { await Nube.omitir(); quitarLogin(); mostrar(actual); } }, h('span', 'Continuar'));
    const boton = h('button.boton.marino.ancho', { type: 'button', onclick: async () => {
      boton.disabled = true; error.hidden = true;
      boton.querySelector('span').textContent = 'Esperando a Google…';
      const r = await Nube.entrar();
      boton.disabled = false; boton.querySelector('span').textContent = 'Continuar con Google Drive';
      if (r.error) { error.textContent = r.error; error.hidden = false; return; }
      confirmarCuenta(r.correo, r.token);
    } }, h('span', 'Continuar con Google Drive'));
    capaLogin = h('div.login',
      ['VIVO', 'CRISTAL'].includes(diseno()) ? Temas.organo() : diseno() === 'VERDE' ? Temas.petalo() : h('div.logo.grande', h('img', { src: diseno() === 'CLASICO' ? 'iconos/logo.svg' : 'iconos/logo-' + diseno().toLowerCase() + '.svg', alt: '' })),
      h('div.arranque-t', INSTITUCION.nombreApp),
      h('p.login-texto', 'Use la app de forma normal, con sus pacientes solo en este equipo, o conéctela con su cuenta de Google Drive para ver los mismos pacientes en cualquier equipo.'),
      continuar, h('div.login-sep'), boton, error);
    document.body.append(capaLogin);
  }
  function quitarLogin() { if (capaLogin) { capaLogin.remove(); capaLogin = null; } }

  /** Si este equipo tenía pacientes de otra cuenta, se pregunta antes de mezclarlos con la nueva. */
  async function confirmarCuenta(correo, token) {
    const anterior = Nube.cuentaAnterior();
    const n = Almacen.listar().length;
    if (anterior && anterior.toLowerCase() !== correo.toLowerCase() && n > 0) {
      const w = await dialogo('Otra cuenta de Google',
        `Este equipo tiene ${n} documentos de ${anterior} y usted entró con ${correo}.\n\n¿Qué desea hacer?`,
        ['Combinarlos', 'Borrar los de este equipo'], { lista: true });
      if (w < 0) return;
      if (w === 1) await Almacen.limpiarLocal();
    }
    const listo = esperando('Sincronizando…');
    const ok = await Nube.completarInicio(correo, token);
    listo();
    quitarLogin();
    aviso(ok ? 'Sesión iniciada: ' + correo : 'Sesión iniciada. No se pudo sincronizar ahora; se intentará de nuevo.', true);
    mostrar(actual);
  }

  /** Google pide el permiso otra vez: se vuelve a abrir el navegador. */
  async function reconectar() {
    const r = await Nube.entrar();
    if (r.error) { aviso(r.error, true); return; }
    confirmarCuenta(r.correo, r.token);
  }

  // ------------------------------------------------------------------ piezas

  const cabecera = (titulo, sub, persona = false) => h('header.cabecera' + (persona ? '.persona' : ''), h('div.cab-textos', h('div.cab-sub', sub), h('div.cab-titulo', persona ? titulo : rotulo(titulo))), clasico() ? Temas.ecg('chico') : diseno() === 'VERDE' ? Temas.petalo() : null);
  const cuerpo = () => h('div.cuerpo');
  function subtitulo(t, accion) {
    return h('div.subtitulo', h('span', rotulo(mayus(t))), accion ? h('button.enlace', { type: 'button', onclick: accion[1] }, mayus(accion[0])) : null);
  }
  const tarjeta = (...hijos) => h('div.tarjeta', ...hijos);
  const dato = (t, v) => h('div.dato', h('div.dato-t', mayus(t)), h('div.dato-v', v));
  const vacio = (t) => h('div.vacio', t);

  // ------------------------------------------------------------------ INICIO

  let grupoVivo = 0;              // Vivo: grupo de formatos que se está viendo
  const abiertosVerde = new Set(['Nuevo ingreso']);   // Verde: grupos de círculos abiertos
  let carpetaSuave = 'Nuevo ingreso';   // Suave: carpeta abierta en el Inicio

  /** 8.39: puesto de cada formato dentro de su grupo: un formato lleva siempre el mismo color, en el Inicio y al abrirlo. */
  function puesto(id) {
    for (const l of [HISTORIAS().map((m) => m.id), Carpetas.HOSPITALIZACION, Carpetas.DOCUMENTOS, Carpetas.FORMATOS_CORO, Carpetas.HERRAMIENTAS, Carpetas.ELECTIVOS]) { const i = l.indexOf(id); if (i >= 0) return i; }
    return 0;
  }
  /** Formatos de un grupo listos para dibujarse con la cuadrícula de cada tema (Temas.cuadricula). */
  function fichas(mods, alFijar) {
    const fijas = alFijar ? HerrOrden.fijas() : [];
    return mods.map((m) => {
      const f = info(m.id);
      return { id: m.id, icono: f.icono, puesto: puesto(m.id), fijada: fijas.includes(m.id), titulo: rotulo(m.seguimiento ? TITULOS[m.id] || f.corto : f.corto),
        preparar: (b) => { b.setAttribute('aria-label', m.seguimiento ? m.nombre : 'Nueva historia de ' + m.nombre); if (alFijar) { b.classList.add('fijable'); pulsacionLarga(b, m.id, alFijar); } },
        tocar: () => { if (!m.seguimiento) nuevaHistoria(m.id); else if (Date.now() >= ignorarClicHasta) elegirOrigen(m.id); } };
    });
  }
  const cuadriculaDe = (ids) => Temas.cuadricula(fichas(segPorIds(ids)));
  const gruposInicio = () => [['Hospitalización', Carpetas.HOSPITALIZACION], ['Documentos', Carpetas.DOCUMENTOS], ['Formatos', Carpetas.FORMATOS_CORO]].filter((g) => segPorIds(g[1]).length);
  const nPacientes = (n) => `${n} ${n === 1 ? 'paciente' : 'pacientes'}`;
  const nIngresos = (n) => (n === 0 ? 'Sin ingresos hoy' : n === 1 ? '1 ingreso hoy' : `${n} ingresos hoy`);
  const detalle = (r) => `${rotulo(mayus(nombreCorto(r.tipo)))}, editada ${Fecha.haceCuanto(r.modificado)}`;

  function avisosInicio(c, p) {
    if (Nube.disponible() && Nube.cuenta() && Nube.necesitaReconectar()) {
      c.append(h('button.recordatorio', { type: 'button', onclick: reconectar },
        'SU CUENTA DE GOOGLE NECESITA CONECTARSE DE NUEVO Y SUS PACIENTES NO SE ESTÁN SINCRONIZANDO.\nTOQUE AQUÍ PARA RECONECTAR.'));
    }
    const dias = Copia.diasSinCopia();
    if (p.todas.length && (dias == null || dias >= 7)) {
      c.append(h('button.recordatorio', { type: 'button', onclick: guardarCopia },
        (dias == null ? 'AÚN NO HA GUARDADO UNA COPIA DE SEGURIDAD.' : `HACE ${dias} DÍAS DE SU ÚLTIMA COPIA DE SEGURIDAD.`) +
        (esWindows ? '\nTOQUE AQUÍ PARA GUARDARLA (USB, ONEDRIVE O GOOGLE DRIVE).' : '\nTOQUE AQUÍ PARA GUARDARLA EN ARCHIVOS O GOOGLE DRIVE.')));
    }
  }
  function agendaInicio(c, p) {
    if (!p.hoy.length && !p.manana.length) return;
    c.append(subtitulo('Agenda', ['Ver agenda', () => mostrar(2)]));
    const t = tarjeta(); t.classList.add('agenda-hoy');
    for (const [cuando, l] of [['HOY', p.hoy], ['MAÑANA', p.manana]]) if (l.length) {
      t.append(h('div.etiqueta-suave', cuando));
      for (const e of l) t.append(filaEvento(e, true));
    }
    c.append(t);
  }
  /** 8.11: herramientas fijadas y más usadas primero; el resto con "Ver todas" (mantén pulsada una para fijarla). */
  function herramientasInicio() {
    const cont = h('div');
    const llenar = () => {
      cont.textContent = '';
      const l = fichas(segPorIds(HerrOrden.ordenar(Carpetas.HERRAMIENTAS)), llenar);
      cont.append(Temas.cuadricula(herrTodas ? l : l.slice(0, 8)));
      if (l.length > 8) cont.append(h('button.enlace.ver-todas', { type: 'button', onclick: () => { herrTodas = !herrTodas; llenar(); } }, herrTodas ? 'VER MENOS' : `VER TODAS (${l.length})`));
      cont.append(h('div.etiqueta-suave.centro', 'MANTÉN PULSADA UNA HERRAMIENTA PARA FIJARLA ARRIBA'));
      requestAnimationFrame(() => ajustarTextos(pantalla));
    };
    llenar();
    return cont;
  }
  /** Final del Inicio: electivos, próximas cirugías y pacientes recientes. */
  function finInicio(c, p) {
    const electivos = p.todas.filter((r) => Carpetas.ELECTIVOS.includes(r.tipo));
    if (electivos.length) {
      const cuenta = new Map();
      for (const r of electivos) { const e = (Almacen.cargar(r.id).el_estado || '').trim() || 'EN PREPARACIÓN'; cuenta.set(e, (cuenta.get(e) || 0) + 1); }
      c.append(h('button.enlace.estados', { type: 'button', onclick: () => { filtroTipo = 'ELECTIVOS'; mostrar(1); } },
        [...cuenta.entries()].map(([k, v]) => `${v} ${k}`).join('  ·  ')));
    }
    const qx = Agenda.cirugias().filter((e) => e.fecha >= Fecha.hoy()).sort((a, b) => (a.fecha < b.fecha ? -1 : 1));
    if (qx.length) {
      c.append(subtitulo('Próximas cirugías'));
      for (const e of qx.slice(0, 5)) c.append(filaEvento(e, false));
    }
    if (p.carpetas.length) {
      c.append(subtitulo('Pacientes recientes', ['Ver todos', () => mostrar(1)]));
      p.carpetas.slice(0, 3).forEach((cp, i) => c.append(tarjetaCarpeta(cp, i)));
    } else c.append(vacio('AÚN NO HAY PACIENTES GUARDADOS.\nELIJA UN FORMATO ARRIBA O TOQUE NUEVO.'));
  }

  /** 8.39: el Inicio de cada tema es distinto; lo que hace cada botón es lo mismo en los cuatro. */
  function inicio() {
    const todas = Almacen.listar(), hoyTxt = Fecha.dmaCorto(new Date());
    const p = { todas, carpetas: Carpetas.agrupar(todas), ingresos: todas.filter((r) => r.fecha.trim() === hoyTxt).length, ultima: todas[0],
      firma: Preferencias.firma(), hoy: Agenda.delDia(Fecha.hoy()), manana: Agenda.delDia(Fecha.manana()) };
    const c = cuerpo();
    ({ SUAVE: inicioSuave, CALIDO: inicioCalido, VIVO: inicioVivo, VERDE: inicioVerde, CRISTAL: inicioVivo }[diseno()] || inicioClasico)(c, p);
    finInicio(c, p);
    pantalla.append(c);
  }

  function inicioClasico(c, p) {
    pantalla.append(h('header.cabecera.monitor',
      h('div.cab-fila', h('div.crece', h('div.cab-titulo.chico', INSTITUCION.nombreApp), h('div.cab-sub', p.firma ? `${p.firma} · CIRUGÍA GENERAL` : 'CIRUGÍA GENERAL')), h('div.logo', h('img', { src: diseno() === 'CLASICO' ? 'iconos/logo.svg' : 'iconos/logo-' + diseno().toLowerCase() + '.svg', alt: '' }))),
      Temas.ecg(),
      h('div.datos', dato('Hoy', Fecha.corto(new Date())), dato('Ingresos hoy', String(p.ingresos)), dato('Pacientes', String(p.carpetas.length)))));
    avisosInicio(c, p);
    agendaInicio(c, p);
    if (p.ultima) c.append(subtitulo('Continuar'), h('button.continuar', { type: 'button', onclick: () => abrirHistoria(p.ultima.id) },
      h('div.textos', h('div.t1', p.ultima.nombre), h('div.t2', `${mayus(nombreCorto(p.ultima.tipo))} · EDITADA ${mayus(Fecha.haceCuanto(p.ultima.modificado))}`)), icono('siguiente', 'cian')));
    c.append(subtitulo('Emergencia · nuevo ingreso', ['Ver formatos', () => mostrar(3)]), Temas.cuadricula(fichas(HISTORIAS())));
    for (const [t, ids] of gruposInicio()) c.append(subtitulo(t), cuadriculaDe(ids));
    c.append(subtitulo('Herramientas'), herramientasInicio());
    if (Carpetas.ELECTIVOS.length) c.append(subtitulo('Electivos'), cuadriculaDe(Carpetas.ELECTIVOS));
  }

  function inicioSuave(c, p) {
    const dia = new Date().toLocaleDateString('es', { weekday: 'long', day: 'numeric', month: 'long' }).replace(',', '');
    pantalla.append(h('header.cabecera', h('div.cab-sub', dia[0].toUpperCase() + dia.slice(1)), h('div.cab-titulo', nIngresos(p.ingresos)),
      h('div.cab-nota', `${nPacientes(p.carpetas.length)} en el archivador${p.firma ? ', ' + p.firma : ''}`)));
    c.classList.add('archivador');
    avisosInicio(c, p);
    agendaInicio(c, p);
    const l = [];
    const agregar = (titulo, resumen, llenar) => {
      const el = Temas.carpeta(l.length, titulo, resumen, carpetaSuave === titulo, llenar, (abierta) => {
        carpetaSuave = abierta ? titulo : '';
        if (!abierta) return;
        for (const o of l) if (o !== el) o.cerrar();
        setTimeout(() => { const y = el.getBoundingClientRect().top; if (el.isConnected && (y < 0 || y > innerHeight * 0.45)) contenedor.scrollBy({ top: y - 14, behavior: 'smooth' }); }, 360);
      });
      l.push(el);
    };
    const cuantos = (n) => (n === 1 ? '1 formato' : `${n} formatos`);
    if (p.ultima) agregar('Continuar', p.ultima.nombre, (x) => x.append(Temas.cuadricula(p.todas.slice(0, 3).map((r) => ({ icono: info(r.tipo).icono, titulo: r.nombre, sub: detalle(r), tocar: () => abrirHistoria(r.id) })))));
    const grupo = (t, mods) => agregar(t, cuantos(mods.length), (x) => x.append(Temas.cuadricula(fichas(mods))));
    grupo('Nuevo ingreso', HISTORIAS());
    for (const [t, ids] of gruposInicio()) grupo(t, segPorIds(ids));
    agregar('Herramientas', cuantos(segPorIds(Carpetas.HERRAMIENTAS).length), (x) => x.append(herramientasInicio()));
    if (Carpetas.ELECTIVOS.length) grupo('Electivos', segPorIds(Carpetas.ELECTIVOS));
    c.append(h('div.arch', l));
  }

  function inicioCalido(c, p) {
    const s = Temas.saludo().split(' ');
    pantalla.append(h('header.cabecera.saludo', h('div.cab-titulo.crece', s[0], h('br'), s[1]),
      h('button.anillo-caja', { type: 'button', 'aria-label': 'Pacientes', onclick: () => mostrar(1) }, Temas.anillo(p.carpetas.length ? p.ingresos / p.carpetas.length : 0, p.carpetas.length), h('span', p.carpetas.length === 1 ? 'paciente' : 'pacientes'))));
    avisosInicio(c, p);
    c.append(h('button.bl.portada', { type: 'button', style: '--n:0', onclick: () => (p.ultima ? abrirHistoria(p.ultima.id) : elegirFormato()) },
      h('span.p-n', h('big', String(p.ingresos)), h('span', p.ingresos === 1 ? 'ingreso' : 'ingresos', h('br'), 'hoy')),
      h('span.p-s', p.ultima ? 'Siga con ' + p.ultima.nombre : 'Empiece una historia'), icono(p.ultima ? info(p.ultima.tipo).icono : 'mod_nota')));
    agendaInicio(c, p);
    c.append(subtitulo('Nuevo ingreso', ['Ver formatos', () => mostrar(3)]), Temas.cuadricula(fichas(HISTORIAS())));
    for (const [t, ids] of gruposInicio()) c.append(subtitulo(t), cuadriculaDe(ids));
    c.append(subtitulo('Herramientas'), herramientasInicio());
    if (Carpetas.ELECTIVOS.length) c.append(subtitulo('Electivos'), cuadriculaDe(Carpetas.ELECTIVOS));
  }

  function inicioVivo(c, p) {
    const medico = Preferencias.medico();
    pantalla.append(h('header.cabecera.perfil', h('div.insignia.ava', medico ? iniciales(medico.replace('DRA.', '').replace('DR.', '')) : 'CG'),
      h('div.crece', h('div.cab-sub', Temas.saludo()), h('div.cab-titulo.chico', p.firma || INSTITUCION.nombreApp)),
      h('button.redondo', { type: 'button', 'aria-label': 'Buscar paciente', onclick: () => mostrar(1) }, icono('buscar'))));
    avisosInicio(c, p);
    c.append(h('div.hero', { onclick: elegirFormato }, h('p', nIngresos(p.ingresos)), h('h2', 'Nuevo', h('br'), 'ingreso'), h('p', nPacientes(p.carpetas.length)), Temas.organo(),
      h('button.negro', { type: 'button', onclick: (e) => { e.stopPropagation(); elegirFormato(); } }, 'Elegir formato')));
    agendaInicio(c, p);
    if (p.ultima) {
      const r = p.ultima;
      c.append(subtitulo('Continuar', ['Ver todos', () => mostrar(1)]), h('button.tar', { type: 'button', onclick: () => abrirHistoria(r.id) },
        h('span.fila', insignia(iniciales(r.nombre), 'marino'), h('span.textos', h('span.t1', r.nombre), h('span.t2', rotulo(mayus(nombreCorto(r.tipo))))), h('span.est', 'En curso')),
        h('span.pie', (r.edad && String(r.edad).trim() ? `${r.edad} años, ` : '') + `editada ${Fecha.haceCuanto(r.modificado)}`)));
    }
    // Un grupo a la vez: las pastillas cambian las tarjetas sin salir del Inicio
    const l = [['Historias', null], ...gruposInicio(), ['Herramientas', null], ...(Carpetas.ELECTIVOS.length ? [['Electivos', Carpetas.ELECTIVOS]] : [])];
    const zona = h('div');
    const llenar = (animar) => {
      if (grupoVivo >= l.length) grupoVivo = 0;
      const antes = zona.firstChild ? zona.firstChild.scrollLeft : 0;
      zona.textContent = '';
      const pas = Temas.pastillas(l.map((g) => g[0]), grupoVivo, (i) => { grupoVivo = i; llenar(true); });
      const [t, ids] = l[grupoVivo];
      const g = t === 'Historias' ? Temas.cuadricula(fichas(HISTORIAS())) : t === 'Herramientas' ? herramientasInicio() : cuadriculaDe(ids);
      if (animar) g.classList.add('aparece');
      zona.append(pas, g);
      pas.scrollLeft = antes;
    };
    llenar(false);
    c.append(subtitulo('Formatos', ['Ver detalle', () => mostrar(3)]), zona);
  }

  /** Verde: los días del último mes en puntos, la barra de hoy y los formatos en círculos encimados que se reparten al tocar el grupo. */
  function inicioVerde(c, p) {
    const medico = Preferencias.medico();
    // "DR. EJEMPLO PRUEBA (R2)" -> "Dr. Ejemplo Prueba, R2"
    const [nom, grado] = p.firma ? p.firma.replace(')', '').split(' (') : [];
    const firma = nom ? nom.split(' ').map((x) => x.slice(0, 1) + x.slice(1).toLocaleLowerCase('es')).join(' ') + (grado === 'E' ? ', especialista' : grado ? ', ' + grado : '') : INSTITUCION.nombreApp;
    const porDia = new Map();
    for (const r of p.todas) { const f = r.fecha.trim(); porDia.set(f, (porDia.get(f) || 0) + 1); }
    const n = [], dias = [];
    for (let i = 29; i >= 0; i--) { const d = new Date(); d.setDate(d.getDate() - i); n.push(porDia.get(Fecha.dmaCorto(d)) || 0); dias.push(d.toLocaleDateString('es', { day: 'numeric', month: 'short' }).replace('.', '')); }
    const docs = (x) => (x === 1 ? '1 documento' : `${x} documentos`), total = n.reduce((a, b) => a + b, 0), tope = Math.max(...n), hoy = n[29];
    pantalla.append(h('header.cabecera.dias-cab',
      h('div.cab-fila', Temas.petalo(), h('span.crece'), h('button.insignia', { type: 'button', 'aria-label': 'Ajustes', onclick: () => mostrar(4) }, medico ? iniciales(medico.replace('DRA.', '').replace('DR.', '')) : 'CG')),
      h('div.saludo-v' + (firma.length > 22 ? '.largo' : ''), `${Temas.saludo()},`, h('br'), `(${firma})`),
      Temas.puntos(n, dias), h('div.dias-tot', `${docs(total)} en 30 días`),
      Temas.sesgada(tope ? hoy / tope : 0, hoy ? `Hoy, ${docs(hoy)}` : 'Hoy, ninguno', tope ? `máximo ${tope}` : '', () => mostrar(1))));
    c.classList.add('losas');
    avisosInicio(c, p);
    if (p.ultima) c.append(h('button.seguir', { type: 'button', onclick: () => abrirHistoria(p.ultima.id) }, h('span.circ', icono(info(p.ultima.tipo).icono)),
      h('span.textos', h('b', 'Seguir con ' + p.ultima.nombre), h('small', detalle(p.ultima))), Temas.flecha()));
    agendaInicio(c, p);
    const grupo = (t, l, nota) => Temas.grupo(t, l, abiertosVerde.has(t), (ab) => (ab ? abiertosVerde.add(t) : abiertosVerde.delete(t)), nota);
    c.append(grupo('Nuevo ingreso', fichas(HISTORIAS())));
    for (const [t, ids] of gruposInicio()) c.append(grupo(t, fichas(segPorIds(ids))));
    const zona = h('div');
    const herramientas = () => { zona.textContent = ''; zona.append(grupo('Herramientas', fichas(segPorIds(HerrOrden.ordenar(Carpetas.HERRAMIENTAS)), herramientas), 'Mantén pulsada una herramienta para fijarla arriba')); };
    herramientas(); c.append(zona);
    if (Carpetas.ELECTIVOS.length) c.append(grupo('Electivos', fichas(segPorIds(Carpetas.ELECTIVOS))));
  }

  /** 7.1: nombre de cada formato en los botones del Inicio (solo el nombre, sin descripción). */
  const TITULOS = {
    NOTA: 'NOTA OPERATORIA', EVOLUCION: 'EVOLUCIÓN Y ÓRDENES MÉDICAS', PROCEDIMIENTO: 'PROCEDIMIENTOS', CURVAS: 'CURVAS',
    NPT: 'NUTRICIÓN PARENTERAL', BALANCE: 'BALANCE HÍDRICO', HDA: 'HEMORRAGIA DIGESTIVA', ABDOMEN: 'ABDOMEN AGUDO (ESCALAS)', LESIONES: 'LESIONES DE TRAUMA', HERIDAS: 'HERIDAS E INFECCIÓN', TROMBOSIS: 'TROMBOSIS (CAPRINI, WELLS)', PREOP: 'RIESGO PREOPERATORIO', HIGADO: 'FUNCIÓN HEPÁTICA', GRAVEDAD: 'GRAVEDAD (SOFA, APACHE II)', TRAUMA: 'TRAUMA (ISS, RTS)', REPOSICION: 'REPOSICIÓN (K, Mg, INSULINA)', CONVERSION: 'CONVERSIONES', NUTRICION: 'NUTRICIÓN RÁPIDA', LIQUIDOS: 'LÍQUIDOS Y GOTEO', ESCALAS: 'ESCALAS', ELECTROLITOS: 'ELECTROLITOS Y GASOMETRÍA', RENAL: 'FUNCIÓN RENAL', QUEMADOS: 'QUEMADOS', DOSIS: 'DOSIS POR PESO', IMC: 'IMC Y SUPERFICIE', EGRESO: 'EGRESOS', RESP_IC: 'RESPUESTA DE INTERCONSULTAS', NOTA_CG: 'NOTAS DE CIRUGÍA GENERAL', RECEPCION: 'NOTA DE RECEPCIÓN',
    SOLICITUDES: 'SOLICITUDES', CONSENTIMIENTO: 'CONSENTIMIENTOS INFORMADOS', INFORME: 'INFORME MÉDICO', REFERENCIA: 'INFORME DE ESTUDIOS',
    MATERIALES: 'MATERIALES', RECIPE: 'RÉCIPE E INDICACIONES', DAMERO: 'DAMERO DE LABORATORIOS', ELECTIVO: 'PACIENTES – CIRUGÍA GENERAL',
    ELECTIVO_URO: 'PACIENTES – UROLOGÍA', ELECTIVO_ORL: 'PACIENTES – ORL',
    EVAL_SEMINARIO: 'EVALUACIÓN · SEMINARIO', EVAL_FICHAS: 'EVALUACIÓN · FICHAS',
    EVAL_REVISTA: 'EVALUACIÓN · REVISTA MÉDICA', EVAL_GUARDIA: 'EVALUACIÓN · GUARDIA',
    EVAL_PROCEDIMIENTOS: 'EVALUACIÓN · PROCEDIMIENTOS', SIGNOS_VITALES: 'CONTROL DE SIGNOS VITALES',
    CURVA_TERMICA: 'CURVA TÉRMICA', CURVA_GASTO: 'CURVA DE GASTO', DAMERO_BLANCO: 'DAMERO EN BLANCO',
  };

  let herrTodas = false;
  let ignorarClicHasta = 0;   // tras fijar con pulsación larga, el dedo al soltar no debe abrir la herramienta que quedó debajo

  /** Pulsación larga (500 ms) o clic derecho sobre una herramienta: fijarla o quitarla. Funciona con el dedo (iPhone) y con el ratón. */
  function pulsacionLarga(el, id, alFijar) {
    let t = null, hecho = false, x0 = 0, y0 = 0;
    const cancelar = () => { if (t) { clearTimeout(t); t = null; } };
    const fijar = () => {
      cancelar(); hecho = true; ignorarClicHasta = Date.now() + 800;
      const ahora = HerrOrden.alternar(id);
      aviso(ahora ? 'Fijada arriba' : 'Ya no está fijada');
      alFijar();
    };
    el.addEventListener('pointerdown', (e) => { hecho = false; x0 = e.clientX; y0 = e.clientY; cancelar(); t = setTimeout(fijar, 500); });
    el.addEventListener('pointermove', (e) => { if (t && (Math.abs(e.clientX - x0) > 8 || Math.abs(e.clientY - y0) > 8)) cancelar(); });
    for (const ev of ['pointerup', 'pointercancel', 'pointerleave']) el.addEventListener(ev, cancelar);
    el.addEventListener('contextmenu', (e) => { e.preventDefault(); if (!hecho) fijar(); });
    // el clic que sigue a una pulsación larga no debe abrir la herramienta
    el.addEventListener('click', (e) => { if (hecho) { hecho = false; e.preventDefault(); e.stopImmediatePropagation(); } }, true);
  }

  // ------------------------------------------------------------------ PACIENTES

  function pacientes() {
    const todas = Almacen.listar();
    const carpetas = Carpetas.agrupar(todas);
    pantalla.append(cabecera('PACIENTES', `${carpetas.length} PACIENTES · ${todas.length} DOCUMENTOS`));
    const c = cuerpo();
    const buscar = h('input.buscar-campo', { type: 'search', placeholder: rotulo('NOMBRE O CÉDULA'), 'aria-label': 'Buscar paciente' });
    buscar.value = filtroTexto;
    buscar.setAttribute('autocapitalize', 'characters');
    buscar.addEventListener('input', () => { filtroTexto = buscar.value; llenar(); });
    c.append(h('div.buscador', icono('buscar'), buscar));
    const chips = h('div.filtros');
    for (const [tipo, nombre] of [[null, 'TODOS'], ...modulos.map((m) => [m.id, info(m.id).corto])]) {
      chips.append(h('button.filtro' + (filtroTipo === tipo ? '.activo' : ''), { type: 'button', onclick: () => { filtroTipo = tipo; mostrar(1); } }, nombre));
    }
    c.append(chips);
    if (INSTITUCION.clave === 'coro') {
      c.append(h('div.filtros', h('button.filtro' + (porGuardias ? '.activo' : ''), { type: 'button', onclick: () => { porGuardias = !porGuardias; mostrar(1); } },
        porGuardias ? '✓ AGRUPADO POR FECHAS' : 'AGRUPAR POR FECHAS')));
      // 8.35 (solo SurgyDocs C): varios documentos, del mismo paciente o de distintos, en una sola impresión
      if (todas.length) c.append(h('div.acciones', boton('Imprimir varios documentos', 'imprimir', 'cian', () => imprimirVarios(null))));
    }
    c.append(subtitulo('Carpetas', ['Recibir paciente', recibirPaciente]));
    const lista = h('div');
    c.append(lista);
    pantalla.append(c);
    function llenar() {
      lista.textContent = '';
      const f = mayus(filtroTexto.trim());
      const ds = digitos(f);
      const nf = Carpetas.claveNombre(f);
      const items = Carpetas.agrupar(Almacen.listar()).filter((cp) => (filtroTipo == null || (filtroTipo === 'ELECTIVOS' ? cp.tipos.some((t) => Carpetas.ELECTIVOS.includes(t)) : cp.tipos.includes(filtroTipo))) &&
        (!f || cp.docs.some((d) => Carpetas.claveNombre(d.nombre).includes(nf)) || (ds && cp.docs.some((d) => digitos(d.cedula).includes(ds)))));
      if (!items.length) { lista.append(vacio(carpetas.length ? 'NINGÚN PACIENTE COINCIDE CON LA BÚSQUEDA.' : 'AÚN NO HAY PACIENTES GUARDADOS.')); return; }
      if (INSTITUCION.clave === 'coro' && porGuardias) {
        // 8.22 (solo SurgyDocs C): una sección por cada día en que se creó o se modificó algún documento del paciente.
        // El día va de las 7:00 AM a las 7:00 AM del día siguiente (lo hecho de madrugada cuenta para la guardia del día anterior).
        const guardias = new Set(Agenda.todos().filter((e) => e.tipo === 'GUARDIA').map((e) => e.fecha));
        const diaDe = (t) => { const d = new Date(t - 7 * 3600000); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
        const grupos = new Map();
        for (const cp of items) {
          const dias = new Set();
          for (const d of cp.docs) { if (Number(d.id)) dias.add(diaDe(Number(d.id))); if (d.modificado) dias.add(diaDe(d.modificado)); }
          for (const dia of dias) { if (!grupos.has(dia)) grupos.set(dia, []); grupos.get(dia).push(cp); }
        }
        const dias = [...grupos.keys()].sort().reverse();
        const buscando = !!f;
        const carpetaGuardia = (clave, titulo, l, porDefecto) => {
          const abierta = buscando || (guardiaAbierta.has(clave) ? guardiaAbierta.get(clave) : porDefecto);
          lista.append(h('button.carpeta-guardia', { type: 'button', onclick: () => { guardiaAbierta.set(clave, !abierta); llenar(); } },
            h('span.carpeta-guardia-t', (abierta ? '▾  ' : '▸  ') + titulo), h('span.carpeta-guardia-n', String(l.length))));
          if (abierta) l.forEach((cp, i) => lista.append(tarjetaCarpeta(cp, i)));
        };
        dias.forEach((dia, n) => carpetaGuardia(dia, `${guardias.has(dia) ? 'GUARDIA ' : ''}${Fecha.largo(dia)} ${dia.slice(0, 4)}`, grupos.get(dia), n === 0));
        return;
      }
      items.forEach((cp, i) => lista.append(tarjetaCarpeta(cp, i)));
    }
    llenar();
  }

  function tarjetaCarpeta(cp, i = 0) {
    if (diseno() === 'SUAVE') {   // 8.39: en Suave cada paciente es una carpeta que se abre ahí mismo y muestra sus hojas
      const d = [];
      if (cp.cedula.trim()) d.push('C.I. ' + cedulaBonita(cp.cedula));
      if (cp.edad.trim()) d.push(`${cp.edad} años`);
      d.push(`${cp.docs.length} ${cp.docs.length === 1 ? 'documento' : 'documentos'}`, Fecha.haceCuanto(cp.ultima));
      const el = Temas.carpeta(i, cp.nombre, d.join(', '), false, (x) => {
        for (const r of cp.docs) x.append(tarjetaDocumento(r));
        x.append(h('div.acciones', boton('Abrir la carpeta', 'formatos', 'cian', () => { carpetaAbierta = cp.clave; mostrar(1); }),
          h('button.menu', { type: 'button', 'aria-label': 'Opciones', onclick: () => opcionesCarpeta(cp) }, icono('menu'))));
      });
      el.classList.add('paciente');
      return el;
    }
    const partes = [];
    if (cp.cedula.trim()) partes.push('C.I. ' + cedulaBonita(cp.cedula));
    if (cp.edad.trim()) partes.push(`${cp.edad} AÑOS`);
    partes.push(`${cp.docs.length} ${cp.docs.length === 1 ? 'DOCUMENTO' : 'DOCUMENTOS'}`, mayus(Fecha.haceCuanto(cp.ultima)));
    // 8.41: un renglón con su punto por cada tipo de documento (hasta 6; si hay más, "y 3 más")
    const otros = { APENDICITIS: 'APENDICITIS AGUDA', EVOLUCION: 'EVOLUCIÓN MÉDICA', CONSENTIMIENTO: 'CONSENTIMIENTO INFORMADO' };
    const nombres = cp.tipos.map((t) => (Carpetas.TIPOS_HISTORIA.includes(t) ? rotulo('HISTORIA CLÍNICA') + ' - ' : '') + rotulo(otros[t] || info(t).corto));
    const lista = nombres.length > 6 ? [...nombres.slice(0, 5), rotulo(`Y ${nombres.length - 5} MÁS`)] : nombres;
    const el = h('div.fila-tarjeta.cf' + (Math.max(0, HISTORIAS().findIndex((m) => cp.tipos.includes(m.id))) % 6),
      h('button.fila-principal', { type: 'button', 'aria-label': 'Carpeta de ' + cp.nombre, onclick: () => { carpetaAbierta = cp.clave; mostrar(1); } },
        insignia(iniciales(cp.nombre), 'marino'),
        h('div.textos', h('div.t1', cp.nombre), h('div.t2', partes.join('  ·  ')),
          h('ul.t3.docs', lista.map((t) => h('li', t))))),
      h('button.menu', { type: 'button', 'aria-label': 'Opciones', onclick: () => opcionesCarpeta(cp) }, icono('menu')));
    return el;
  }

  async function opcionesCarpeta(cp) {
    const w = await elegir(cp.nombre, ['Abrir carpeta', 'Nuevo documento', 'Enviar paciente a otro teléfono', 'Eliminar paciente']);
    if (w === 0) { carpetaAbierta = cp.clave; mostrar(1); }
    else if (w === 1) nuevoEnCarpeta(cp);
    else if (w === 2) enviarPaciente(cp);
    else if (w === 3 && await confirmar(`¿Eliminar los ${cp.docs.length} documentos de ${cp.nombre}? Esta acción no se puede deshacer.`, 'Eliminar')) {
      for (const r of cp.docs) await Almacen.borrar(r.id);
      carpetaAbierta = null; mostrar(actual);
    }
  }

  // ------------------------------------------------------------------ CARPETA DEL PACIENTE

  function carpeta(clave) {
    const cp = Carpetas.agrupar(Almacen.listar()).find((c) => c.clave === clave);
    const d = Almacen.cargar(cp.docs[0].id);
    const cab = cabecera(cp.nombre, 'CARPETA DEL PACIENTE', true);
    const partes = [];
    if (cp.cedula.trim()) partes.push('C.I. ' + cedulaBonita(cp.cedula));
    if (cp.edad.trim()) partes.push(`${cp.edad} AÑOS`);
    if ((d.NH || '').trim()) partes.push('NH ' + d.NH);
    if ((d.CAMA || '').trim()) partes.push(mayus(d.CAMA));
    if (partes.length) cab.append(h('div.cab-datos', partes.join('  ·  ')));
    cab.append(h('button.cab-volver', { type: 'button', onclick: () => { carpetaAbierta = null; mostrar(1); } }, '‹  TODOS LOS PACIENTES'));
    pantalla.append(cab);
    const c = cuerpo();
    c.append(h('div.acciones', boton('Nuevo documento', 'mas', 'cian', () => nuevoEnCarpeta(cp)), boton('Enviar', 'compartir', 'marino', () => enviarPaciente(cp))));
    if (INSTITUCION.clave === 'coro' && cp.docs.length > 1) c.append(h('div.acciones', boton('Imprimir varios documentos', 'imprimir', 'blanco', () => imprimirVarios(cp))));
    let dia = '';
    for (const r of Carpetas.lineaDeTiempo(cp)) {
      const f = Fecha.diaLargo(new Date(Carpetas.fecha(r)));
      if (f !== dia) { dia = f; c.append(subtitulo(f)); }
      c.append(tarjetaDocumento(r));
    }
    pantalla.append(c);
  }

  // ------------------------------------------------------------------ IMPRIMIR VARIOS (8.35, solo SurgyDocs C)

  /**
   * Lista para marcar varios documentos (cp = solo los de esa carpeta; null = los de todos los pacientes). Salen en un solo PDF, en el
   * orden en que se marcan. "Marcar todos" vale para los que se están viendo (p. ej. las notas de recepción de esta guardia).
   */
  const nombreCorto = (id) => modulo(id).nombre.split(' (')[0];      // "SOLICITUDES (INTERVENCIÓN…)" -> "SOLICITUDES"
  function imprimirVarios(cp) {
    const docs = (cp ? cp.docs : Almacen.listar()).filter((r) => modulos.some((m) => m.id === r.tipo && !m.herramienta)).sort((a, b) => b.modificado - a.modificado);
    if (!docs.length) { aviso('No hay documentos para imprimir'); return; }
    let marcados = [], tipo = null, tope = 60;
    const { caja, cerrar } = hojaInferior('Imprimir varios', cp ? cp.nombre : 'Salen juntos, en el orden en que los marque');
    const chips = h('div.filtros'), lista = h('div.hoja-lista'), pie = h('div.acciones.lote-pie');
    // el día va de 7:00 AM a 7:00 AM, como en la lista de pacientes
    const diaDe = (t) => Fecha.iso(new Date(t - 7 * 3600000));
    const accion = async (abrir) => {
      if (!marcados.length) { aviso('Marque los documentos que quiere imprimir'); return; }
      if (await prepararLote(marcados, abrir)) cerrar();
    };
    function dibujar() {
      const donde = lista.scrollTop;
      chips.textContent = ''; lista.textContent = ''; pie.textContent = '';
      const tipos = [...new Set(docs.map((r) => r.tipo))];
      if (tipos.length > 1) for (const t of [null, ...tipos]) {
        chips.append(h('button.filtro' + (tipo === t ? '.activo' : ''), { type: 'button', onclick: () => { tipo = t; tope = 60; dibujar(); } }, t ? info(t).corto : 'TODOS'));
      }
      const visibles = docs.filter((r) => !tipo || r.tipo === tipo);
      const grupos = new Map();
      for (const r of visibles.slice(0, tope)) { const d = diaDe(r.modificado); if (!grupos.has(d)) grupos.set(d, []); grupos.get(d).push(r); }
      for (const [d, l] of grupos) {
        const todos = l.every((r) => marcados.includes(r.id));
        lista.append(h('div.lote-dia', h('span.etiqueta-suave', Fecha.largo(d)), h('button.lote-todos', { type: 'button', onclick: () => {
          marcados = todos ? marcados.filter((id) => !l.some((r) => r.id === id)) : [...marcados, ...l.map((r) => r.id).filter((id) => !marcados.includes(id))];
          dibujar();
        } }, todos ? 'QUITAR TODOS' : 'MARCAR TODOS')));
        for (const r of l) {
          const n = marcados.indexOf(r.id) + 1;
          const t = mayus(nombreCorto(r.tipo));
          lista.append(h('button.fila-formato' + (n ? '.marcada' : ''), { type: 'button', 'aria-pressed': n ? 'true' : 'false',
            onclick: () => { marcados = n ? marcados.filter((id) => id !== r.id) : [...marcados, r.id]; dibujar(); } },
            n ? insignia(String(n), 'marino') : insigniaIcono(info(r.tipo).icono, 'cian-suave'),
            h('div.textos', h('div.t1', cp ? t : r.nombre), h('div.t2', (cp ? '' : t + '  ·  ') + (r.fecha.trim() ? r.fecha + '  ·  ' : '') + mayus(Fecha.haceCuanto(r.modificado))))));
        }
      }
      if (visibles.length > tope) lista.append(h('button.lote-todos.mas', { type: 'button', onclick: () => { tope += 60; dibujar(); } }, 'MOSTRAR MÁS'));
      const nn = marcados.length ? ` (${marcados.length})` : '';
      pie.append(boton((esWindows ? 'Abrir para imprimir' : 'Imprimir') + nn, 'imprimir', 'cian', () => accion(true)),
        boton(esWindows ? 'Guardar PDF' : 'Compartir PDF', esWindows ? 'descargar' : 'compartir', 'marino', () => accion(false)));
      pie.classList.toggle('vacio', !marcados.length);
      lista.scrollTop = donde;
    }
    dibujar();
    caja.classList.add('lote');
    caja.append(chips, lista, pie);
  }

  /** Revisa los documentos marcados (datos que faltan, lado que no coincide) y los une en un PDF. true si se generó. */
  async function prepararLote(ids, abrir) {
    const defecto = { CIRUJANO_GUARDIA: Preferencias.cirujano(), ADJUNTO: Preferencias.cirujano(), CITA_MEDICO: Preferencias.cirujano(), PROC_MEDICO: Preferencias.firma(),
      BIO_MEDICO: Preferencias.firma(), EG_RESIDENTE: Preferencias.medico(), EG_TELEFONO: Preferencias.telefono() };
    const titulo = (x) => `${x.datos.NOMBRE || 'SIN NOMBRE'} (${nombreCorto(x.mod)})`;
    let listo = esperando('Revisando los documentos…');
    let docs;
    try { docs = await Promise.all(ids.map((id) => Nucleo.loteDatos(Almacen.cargar(id), defecto))); } catch (e) { aviso('No se pudieron leer los documentos: ' + e.message, true); return false; } finally { listo(); }
    const incompletos = docs.filter((x) => x.falta);
    if (incompletos.length) {
      docs = docs.filter((x) => !x.falta);
      const w = await dialogo('Faltan datos', incompletos.map((x) => `${titulo(x)}: ${x.falta}.`).join('\n\n'),
        docs.length ? [docs.length === 1 ? 'Seguir con el otro' : `Seguir con los otros ${docs.length}`, 'Volver'] : ['Volver']);
      if (!docs.length || w !== 0) return false;
    }
    const lados = docs.filter((x) => x.lado);
    if (lados.length && await dialogo('Revise el lado', lados.map((x) => `${titulo(x)}: ${x.lado}`).join('\n\n'), ['Está bien así', 'Volver a revisar']) !== 0) return false;
    listo = esperando(`Preparando ${docs.length} ${docs.length === 1 ? 'documento' : 'documentos'}…`);
    let blob;
    try {
      const words = [];
      for (const x of docs) words.push(await Nucleo.documento(x.mod, x.datos, x.plantilla));
      const r = await Nucleo.lotePdf(words);
      blob = new Blob([deBase64(r.pdf)], { type: MIME_PDF });
    } catch (e) { aviso('No se pudo preparar la impresión: ' + e.message, true); return false; } finally { listo(); }
    const tipos = [...new Set(docs.map((x) => x.mod))], nombres = [...new Set(docs.map((x) => x.datos.NOMBRE))];
    const nombre = NombreArchivo.limpio(`${tipos.length === 1 ? nombreCorto(tipos[0]) : 'DOCUMENTOS'} ${nombres.length === 1 ? nombres[0] : 'VARIOS PACIENTES'} ${Fecha.dma(new Date())}`) + '.pdf';
    if (esWindows) { if (abrir) abrirPdf(blob, nombre); else descargar(blob, nombre); }
    else if (abrir) await imprimirPdf(blob, nombre); else await compartirLuego(blob, nombre);
    return true;
  }

  /** Windows: el programa abre el PDF con el lector del equipo; en el navegador, en una pestaña nueva. */
  function abrirPdf(blob, nombre) {
    if (enAppWindows) { abrirArchivo(blob, nombre); return; }
    const url = URL.createObjectURL(blob);
    if (!window.open(url, '_blank')) descargar(blob, nombre);
    setTimeout(() => URL.revokeObjectURL(url), 600000);
  }
  /** iPhone: la hoja de compartir tiene "Imprimir" (el teléfono solo la abre con un toque reciente: por eso se pide otro). */
  async function imprimirPdf(blob, nombre) {
    if (await dialogo('Listo para imprimir', 'Toque Continuar y elija "Imprimir" en la lista (o envíelo por WhatsApp a la computadora que tiene la impresora).', ['Cancelar', 'Continuar']) === 1) await compartirArchivo(blob, nombre);
  }
  async function compartirLuego(blob, nombre) {
    if (await dialogo('PDF listo', nombre, ['Cancelar', 'Compartir']) === 1) await compartirArchivo(blob, nombre);
  }

  function tarjetaDocumento(r) {
    return h('div.fila-tarjeta.doc.cf' + (puesto(r.tipo) % 6),
      h('button.fila-principal', { type: 'button', onclick: () => abrirHistoria(r.id) },
        insigniaIcono(info(r.tipo).icono, 'cian-suave'),
        h('div.textos', h('div.t1', rotulo(mayus(modulo(r.tipo).nombre))),
          h('div.t2', (r.fecha.trim() ? `FECHA ${r.fecha}  ·  ` : '') + 'EDITADO ' + mayus(Fecha.haceCuanto(r.modificado))))),
      h('button.menu', { type: 'button', 'aria-label': 'Opciones', onclick: () => opciones(r) }, icono('menu')));
  }

  async function opciones(r) {
    const w = await elegir(r.nombre, ['Abrir', 'Nuevo documento con estos datos', 'Duplicar', 'Eliminar', 'Ver carpeta del paciente']);
    if (w === 0) abrirHistoria(r.id);
    else if (w === 1) { const i = await elegir('Nuevo documento para ' + r.nombre, SEGUIMIENTO().map((m) => m.nombre)); if (i >= 0) crearDesde(r, SEGUIMIENTO()[i].id); }
    else if (w === 2) { await Almacen.duplicar(r.id); mostrar(actual); }
    else if (w === 3) { if (await confirmar(`¿Eliminar la historia de ${r.nombre}? Esta acción no se puede deshacer.`, 'Eliminar')) { await Almacen.borrar(r.id); mostrar(actual); } }
    else if (w === 4) { const cp = Carpetas.agrupar(Almacen.listar()).find((x) => x.docs.some((d) => d.id === r.id)); if (cp) { carpetaAbierta = cp.clave; mostrar(1); } }
  }

  function filaFormato(m, alTocar) {
    const f = info(m.id);
    return h('button.fila-formato.cf' + (puesto(m.id) % 6), { type: 'button', onclick: alTocar }, insigniaIcono(f.icono, 'marino'),
      h('div.textos', h('div.t1', rotulo(mayus(m.nombre))), h('div.t2', f.desc)), icono('siguiente', 'suave'));
  }

  function nuevoEnCarpeta(cp) {
    const { caja, cerrar } = hojaInferior('Nuevo documento', cp.nombre);
    const lista = h('div.hoja-lista');
    for (const [titulo, mods0] of [...grupos().slice(1), grupos()[0]]) {
      // las herramientas no se crean dentro del paciente, salvo la nutrición parenteral (SurgyDocs C la tiene en Herramientas)
      // las evaluaciones grupales tampoco son de un paciente, salvo el control de signos vitales
      const mods = titulo === 'Herramientas' ? mods0.filter((m) => m.id === 'NPT')
        : (titulo === 'Formatos' ? mods0.filter((m) => m.id === 'SIGNOS_VITALES') : mods0);
      if (!mods.length) continue;
      lista.append(h('div.etiqueta-suave.margen', mayus(titulo)));
      for (const m of mods) lista.append(filaFormato(m, () => { cerrar(); crearEnCarpeta(cp, m.id); }));
    }
    caja.append(lista);
  }

  async function crearEnCarpeta(cp, tipo) {
    const origen = Carpetas.origenPara(tipo, cp.docs);
    if (!origen) return nuevaHistoria(tipo);
    // 6.1: la evolución lleva la NPT más reciente del paciente (hidratación ajustada + nutrición parenteral)
    const npt = cp.docs.filter((x) => x.tipo === 'NPT').sort((a, b) => b.modificado - a.modificado)[0];
    let extra = tipo === 'EVOLUCION' && npt && npt.id !== origen.id ? await Nucleo.ordenesNpt(Almacen.cargar(npt.id)) : {};
    // 8.19 (Coro): si la evolución sale de una nota, el examen físico se toma de la historia de la carpeta
    if (INSTITUCION.clave === 'coro' && tipo === 'EVOLUCION' && origen.tipo !== 'EVOLUCION' && !Carpetas.TIPOS_HISTORIA.includes(origen.tipo)) {
      const hc = cp.docs.filter((x) => Carpetas.TIPOS_HISTORIA.includes(x.tipo)).sort((a, b) => a.modificado - b.modificado)[0];
      if (hc) {
        const ef = await Nucleo.traspaso({ ...Almacen.cargar(hc.id), __ID__: hc.id }, tipo, Preferencias.cirujano());
        for (const k of Object.keys(ef)) if (k.startsWith('PF_') && !(k in extra)) extra = { ...extra, [k]: ef[k] };
      }
    }
    // 8.24 (Coro): los diagnósticos salen del documento más reciente que los tenga (no siempre de la historia)
    if (INSTITUCION.clave === 'coro') {
      const docs = cp.docs.slice().sort((a, b) => b.modificado - a.modificado).map((x) => Almacen.cargar(x.id));
      const r = await Nucleo.dxMasReciente(docs, tipo);
      if (r && r.clave && r.dx) extra = { ...extra, [r.clave]: r.dx };
    }
    crearDesde(origen, tipo, extra, cp.docs);
  }

  async function crearDesde(r, tipo, extra = {}, docs = [r]) {
    const d = { ...Almacen.cargar(r.id), __ID__: r.id };
    // 8.35 (Coro): horas de ingreso y de cirugía, y "POSTOPERATORIO INMEDIATO DE…", con los demás documentos de la carpeta
    const v = await Nucleo.alCrear(tipo, { ...(await Nucleo.traspaso(d, tipo, Preferencias.cirujano())), ...extra },
      docs.slice().sort((a, b) => b.modificado - a.modificado).map((x) => Almacen.cargar(x.id)));
    const id = Almacen.nuevoId();
    await Almacen.guardar(id, v);
    abrirHistoria(id);
  }

  async function enviarPaciente(cp) {
    const ok = await confirmar(`Se enviará un archivo con los ${cp.docs.length} documentos de ${cp.nombre}.\n\nContiene datos del paciente: envíelo solo a ` +
      'colegas del servicio. En el otro teléfono o computadora, abra el archivo con la app (Pacientes › Recibir paciente).', 'Enviar', 'Enviar paciente');
    if (!ok) return;
    const listo = esperando('Preparando el archivo…');
    try {
      const r = await Copia.exportarPaciente(cp.docs.map((d) => d.id), cp.nombre, cp.cedula);
      listo();
      await compartirArchivo(r.blob, r.nombre);
    } catch (e) { listo(); aviso('No se pudo preparar el archivo: ' + e.message, true); }
  }

  async function recibirPaciente() {
    const [f] = await elegirArchivos('.zip,application/zip,application/x-zip-compressed,application/octet-stream');
    if (f) await importar(f);
  }

  /** Igual que ImportarActivity de Android: muestra qué trae el archivo y lo agrega. */
  async function importar(archivo) {
    const i = await Copia.info(archivo);
    if (!i) { aviso('Ese archivo no es de SurgyDocs', true); return; }
    const msg = i.paciente
      ? `Paciente: ${i.nombre || '(SIN NOMBRE)'}${i.cedula ? '\nC.I. ' + cedulaBonita(i.cedula) : ''}\n${i.historias} documento(s).\n\nSi un documento ya existe aquí, se conserva el más reciente.`
      : `Copia de seguridad con ${i.historias} historia(s), sus fotos, la agenda, los medicamentos y los nombres del equipo.\n\nSi una historia ya existe aquí, se conserva la más reciente.`;
    if (!await confirmar(msg, i.paciente ? 'Agregar paciente' : 'Restaurar', i.paciente ? 'Recibir paciente' : 'Restaurar copia')) return;
    const n = await Copia.restaurar(archivo);
    if (n < 0) { aviso('Ese archivo no es una copia de esta app', true); return; }
    aviso(i.paciente ? `Paciente agregado: ${n} documento(s) nuevos o actualizados` : `Copia restaurada: ${n} historias agregadas o actualizadas`, true);
    if (i.paciente) {
      const ced = digitos(i.cedula);
      const nom = Carpetas.claveNombre(i.nombre);
      carpetaAbierta = ced.length >= 5 ? 'CI:' + ced : (Carpetas.agrupar(Almacen.listar()).find((c) => Carpetas.claveNombre(c.nombre) === nom) || {}).clave || null;
      mostrar(1);
    } else mostrar(actual);
  }

  // ------------------------------------------------------------------ AGENDA

  function agenda() {
    pantalla.append(cabecera('AGENDA', 'GUARDIAS, CONSULTAS, ACTIVIDADES Y CIRUGÍAS'));
    const c = cuerpo();
    const porDia = new Map();
    for (const e of Agenda.todos()) { if (!porDia.has(e.fecha)) porDia.set(e.fecha, []); porDia.get(e.fecha).push(e); }
    const mover = (d) => { mesAgenda = new Date(mesAgenda.getFullYear(), mesAgenda.getMonth() + d, 1); mostrar(2); };
    c.append(h('div.mes-nav', h('button.flecha-mes', { type: 'button', 'aria-label': 'Mes anterior', onclick: () => mover(-1) }, '‹'),
      h('div.mes', Fecha.mesAnio(mesAgenda)), h('button.flecha-mes', { type: 'button', 'aria-label': 'Mes siguiente', onclick: () => mover(1) }, '›')));
    const rej = h('div.calendario');
    for (const d of ['L', 'M', 'M', 'J', 'V', 'S', 'D']) rej.append(h('div.cal-dia-sem', d));
    const vacios = (mesAgenda.getDay() + 6) % 7;
    for (let i = 0; i < vacios; i++) rej.append(h('div'));
    const hoy = Fecha.hoy();
    const dias = new Date(mesAgenda.getFullYear(), mesAgenda.getMonth() + 1, 0).getDate();
    for (let n = 1; n <= dias; n++) {
      const f = Fecha.iso(new Date(mesAgenda.getFullYear(), mesAgenda.getMonth(), n));
      const evs = porDia.get(f) || [];
      const puntos = h('div.puntos');
      for (const t of [...new Set(evs.map((e) => e.tipo))].slice(0, 4)) puntos.append(h('span.punto', { style: { background: Agenda.color(t) } }));
      const tinte = evs.length ? `--ev:${Agenda.color(evs[0].tipo)}` : '';
      rej.append(h('button.cal-dia' + (f === diaAgenda ? '.elegido' : f === hoy ? '.hoy' : '') + (evs.length ? '.con' : ''),
        { type: 'button', style: tinte, 'aria-label': 'Día ' + n, onclick: () => { diaAgenda = f; mostrar(2); } }, h('span', String(n)), puntos));
    }
    c.append(h('div.tarjeta.cal', rej));
    c.append(subtitulo(Fecha.largo(diaAgenda), ['Agregar', nuevoEvento]));
    const delDia = porDia.get(diaAgenda) || [];
    if (!delDia.length) c.append(vacio('SIN ACTIVIDADES. TOQUE AGREGAR PARA ANOTAR UNA GUARDIA, CONSULTA, SEMINARIO O PRESENTACIÓN.'));
    for (const e of delDia) c.append(filaEvento(e, false));
    const prox = Agenda.proximos(14).filter((e) => e.fecha !== diaAgenda);
    if (prox.length) {
      c.append(subtitulo('Próximos 14 días'));
      let dia = '';
      for (const e of prox) {
        if (e.fecha !== dia) { dia = e.fecha; c.append(h('div.etiqueta-suave.margen', Fecha.largo(e.fecha))); }
        c.append(filaEvento(e, false));
      }
    }

    // Avisos: en el iPhone los da el Calendario del teléfono; en Windows, la app al abrirse.
    c.append(subtitulo('Avisos'));
    const t = tarjeta();
    const activo = Almacen.pref('ajustes', 'rec_activo', 'SÍ') !== 'NO';
    const sw = h('input.interruptor', { type: 'checkbox' }); sw.checked = activo;
    const sw2 = h('input.interruptor', { type: 'checkbox' }); sw2.checked = Almacen.pref('ajustes', 'rec_mismo_dia', 'NO') === 'SÍ';
    const hora = h('input.campo.hora', { type: 'time' }); hora.value = Almacen.pref('ajustes', 'rec_hora', '19:00');
    const aplicar = () => Almacen.ponerPref('ajustes', { rec_activo: sw.checked ? 'SÍ' : 'NO', rec_hora: hora.value || '19:00', rec_mismo_dia: sw2.checked ? 'SÍ' : 'NO' });
    sw.addEventListener('change', aplicar); sw2.addEventListener('change', aplicar); hora.addEventListener('change', aplicar);
    t.append(h('label.fila-si-no', h('span', 'Avisarme el día anterior'), sw),
      h('label.fila-hora', h('span', rotulo('HORA DEL AVISO')), hora),
      h('label.fila-si-no', h('span', 'También el mismo día a las 6:00 AM'), sw2),
      h('p.nota', esWindows
        ? 'Ejemplo: "Mañana tienes guardia. ¡Prepárate!". En la computadora el aviso aparece al abrir la app. Para recibirlo en el teléfono, use "Agregar al calendario" y abra el archivo allí.'
        : 'Ejemplo: "Mañana tienes guardia. ¡Prepárate!". En el iPhone los avisos los da el Calendario: toque "Agregar al calendario" cada vez que anote actividades nuevas.'),
      boton('Agregar al calendario (.ics)', 'agenda', 'cian ancho', exportarCalendario),
      h('p.nota', 'Las cirugías salen de la fecha probable de cirugía de cada paciente electivo.'));
    c.append(t);
    pantalla.append(c);
  }

  async function exportarCalendario() {
    const evs = Agenda.todos().filter((e) => e.fecha >= Fecha.hoy());
    if (!evs.length) { aviso('No hay actividades próximas en la agenda'); return; }
    const blob = new Blob([Agenda.ics(evs)], { type: 'text/calendar' });
    const nombre = `Agenda_${Fecha.hoy()}.ics`;
    if (esWindows || !esIOS) { descargar(blob, nombre); aviso(`${evs.length} actividades: abra el archivo .ics para agregarlas al calendario`, true); return; }
    // iPhone: Safari muestra el archivo .ics y ofrece "Agregar todo" al Calendario
    const w = await elegir(`${evs.length} actividades`, ['Abrir en Calendario', 'Guardar el archivo (abrirlo luego desde Archivos)']);
    if (w === 0) {
      const ics = Agenda.ics(evs);
      const url = 'data:text/calendar;charset=utf-8,' + encodeURIComponent(ics);
      const v = window.open(url, '_blank');
      if (!v) location.href = url;
    } else if (w === 1) await compartirArchivo(blob, nombre);
  }

  function filaEvento(e, compacta) {
    return h('button.evento' + (compacta ? '.compacta' : ''), { type: 'button', onclick: async () => {
      if (e.tipo === Agenda.CIRUGIA) {
        // 8.2: abrir la ficha del paciente electivo o eliminarlo (y con él, la cirugía de la agenda)
        const w = await elegir(Agenda.texto(e), ['Abrir ficha del paciente electivo', 'Eliminar paciente electivo']);
        if (w === 0) abrirHistoria(e.historia);
        else if (w === 1 && await confirmar(`¿Eliminar la ficha de ${e.titulo.split(' – ')[0]}? Su cirugía también sale de la agenda. Esta acción no se puede deshacer.`, 'Eliminar')) {
          await Almacen.borrar(e.historia); mostrar(actual);
        }
        return;
      }
      const ops = e.serie ? ['Eliminar este día', 'Eliminar toda la serie'] : ['Eliminar'];
      const w = await elegir(Agenda.texto(e), ops);
      if (w >= 0) { await Agenda.borrar(e, w === 1); mostrar(actual); }
    } },
    h('span.barra-color', { style: { background: Agenda.color(e.tipo) } }),
    h('div.textos',
      e.titulo.trim() && e.titulo !== e.tipo ? h('div.ev-tipo', { style: { color: Agenda.color(e.tipo) } }, e.tipo === Agenda.CIRUGIA ? 'CIRUGÍA' : e.tipo) : null,
      h('div.t1', (!e.titulo.trim() || e.titulo === e.tipo ? e.tipo : e.titulo) + (!compacta && e.tipo === Agenda.CIRUGIA ? `  ·  ${Fecha.dmaIso(e.fecha)}` : ''))),
    e.hora ? h('div.ev-hora', Fecha.horaBonita(e.hora)) : null);
  }

  function nuevoEvento() {
    const { caja, cerrar } = hojaInferior('Nuevo en la agenda');
    const form = h('div.hoja-lista');
    let tipo = 'GUARDIA', repetir = Agenda.REPETIR[0];
    const chipsSel = (ops, val, cols, al) => {
      const cont = h('div.chips', { style: { gridTemplateColumns: `repeat(${cols}, minmax(0,1fr))` } });
      const bs = ops.map((o) => h('button.chip' + (o === val ? '.activo' : ''), { type: 'button', onclick: () => { bs.forEach((b) => b.classList.remove('activo')); bs[ops.indexOf(o)].classList.add('activo'); al(o); } }, o));
      cont.append(...bs);
      return cont;
    };
    const titulo = h('input.campo', { type: 'text', placeholder: 'EJ: SEMINARIO DE PANCREATITIS' });
    titulo.setAttribute('autocapitalize', 'characters');
    const fecha = h('input.campo', { type: 'date' }); fecha.value = diaAgenda;
    const hora = h('input.campo', { type: 'time' });
    const cada = h('input.campo', { type: 'number', min: '1', max: '60', placeholder: 'CADA CUÁNTOS DÍAS (EJ: 4 PARA GUARDIAS CADA 4 DÍAS)' }); cada.hidden = true;
    const hasta = h('input.campo', { type: 'date' });
    const filaHasta = h('div', h('div.etiqueta', 'HASTA (VACÍO = 3 MESES)'), hasta); filaHasta.hidden = true;
    form.append(h('div.etiqueta', 'TIPO'), chipsSel(Agenda.TIPOS, tipo, 3, (o) => { tipo = o; }),
      h('div.etiqueta', 'DETALLE (OPCIONAL)'), titulo,
      h('div.etiqueta', 'FECHA'), fecha, h('div.etiqueta', 'HORA (OPCIONAL)'), hora,
      h('div.etiqueta', 'REPETIR'), chipsSel(Agenda.REPETIR, repetir, 3, (o) => { repetir = o; cada.hidden = o !== 'CADA N DÍAS'; filaHasta.hidden = o === Agenda.REPETIR[0]; }),
      cada, filaHasta,
      boton('Guardar', 'guardar', 'cian ancho', async () => {
        if (!fecha.value) { aviso('Elija la fecha'); return; }
        const n = await Agenda.agregar(tipo || 'ACTIVIDAD', titulo.value, fecha.value, hora.value || '', repetir, parseInt(cada.value, 10) || 7, hasta.value || '');
        cerrar();
        diaAgenda = fecha.value;
        const d = Fecha.desdeIso(fecha.value); if (d) mesAgenda = new Date(d.getFullYear(), d.getMonth(), 1);
        aviso(n === 1 ? 'Guardado en la agenda' : `Guardado: ${n} días`);
        mostrar(2);
      }));
    caja.append(form);
  }

  // ------------------------------------------------------------------ FORMATOS

  function formatos() {
    pantalla.append(cabecera('FORMATOS', 'EMERGENCIA, HOSPITALIZACIÓN, DOCUMENTOS Y HERRAMIENTAS'));
    const c = cuerpo();
    for (const [titulo, mods] of grupos().filter((g) => g[1].length)) {
      c.append(subtitulo(titulo));
      for (const m of mods) {
        const f = info(m.id);
        const t = tarjeta(h('div.fila', insigniaIcono(f.icono, 'marino'), h('div.textos', h('div.t1', rotulo(mayus(m.nombre))), h('div.t2', f.desc))),
          h('div.hojas', f.hojas),
          boton(m.seguimiento ? 'Nuevo' : 'Nueva historia', 'mas', 'marino ancho', () => (m.seguimiento ? elegirOrigen(m.id) : nuevaHistoria(m.id))));
        t.classList.add('ficha-f', 'cf' + (puesto(m.id) % 6));
        c.append(t);
      }
    }
    pantalla.append(c);
  }

  // ------------------------------------------------------------------ AJUSTES

  async function guardarCopia() {
    const listo = esperando('Preparando la copia…');
    try {
      const r = await Copia.exportar();
      listo();
      if (esWindows) descargar(r.blob, r.nombre); else await compartirArchivo(r.blob, r.nombre);
      aviso(`Copia lista: ${r.n} historias`, true);
      if (actual === 0 || actual === 4) mostrar(actual);
    } catch (e) { listo(); aviso('No se pudo guardar la copia: ' + e.message, true); }
  }

  async function restaurarCopia() {
    const [f] = await elegirArchivos('.zip,application/zip,application/x-zip-compressed,application/octet-stream');
    if (f) await importar(f);
  }

  /** 8.18: modo claro / oscuro. Guarda la elección en este equipo y la aplica a toda la app. */
  function aplicarTema() {
    let t = 'CLARO'; try { t = localStorage.getItem('surgydocs_tema') || 'CLARO'; } catch (_) {}
    document.documentElement.setAttribute('data-tema', t === 'OSCURO' ? 'oscuro' : t === 'AUTO' ? 'auto' : 'claro');
    const d = diseno();
    document.documentElement.setAttribute('data-diseno', d.toLowerCase());
    const oscuro = t === 'OSCURO' || (t === 'AUTO' && window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches);
    const m = document.querySelector('meta[name="theme-color"]');
    if (m) m.setAttribute('content', d === 'SUAVE' ? (oscuro ? '#141715' : '#E9ECEA') : d === 'CALIDO' ? (oscuro ? '#1A140D' : '#FBF3E6') : d === 'VIVO' ? (oscuro ? '#0F161A' : '#F4F7F7') : d === 'VERDE' ? (oscuro ? '#000000' : '#6BB99A') : d === 'CRISTAL' ? (oscuro ? '#0C1226' : '#DCE8FB') : '#15233B');
  }

  /** 8.24 / 8.39: tema de la app (Ajustes > Diseño): CLASICO (por defecto), SUAVE, CALIDO, VIVO, VERDE o CRISTAL. */
  function diseno() { return Temas.actual(); }
  function clasico() { return diseno() === 'CLASICO'; }

  function ajustes() {
    pantalla.append(cabecera('AJUSTES', `VERSIÓN ${VERSION} · ${esWindows ? 'WINDOWS' : 'IPHONE / WEB'}`));
    const c = cuerpo();
    c.append(subtitulo('Perfil del médico'));
    const nombre = h('input.campo', { type: 'text', placeholder: 'EJ: DRA. PÉREZ' }); nombre.value = Preferencias.medico();
    const cir = h('input.campo', { type: 'text', placeholder: 'EJ: DRA. RODRÍGUEZ' }); cir.value = Preferencias.cirujano();
    const coroTel = typeof INSTITUCION !== 'undefined' && INSTITUCION.clave === 'coro';
    const tel = h('input.campo', { type: 'tel', placeholder: 'EJ: 0414-1234567' }); tel.value = Preferencias.telefono() || '';
    for (const x of [nombre, cir]) { x.setAttribute('autocapitalize', 'characters'); x.addEventListener('input', () => { x.value = x.value.toLocaleUpperCase('es'); }); }
    let grado = Preferencias.grado();
    const filaGrado = h('div.grados');
    const pintar = () => filaGrado.querySelectorAll('button').forEach((b) => b.classList.toggle('activo', b.dataset.g === grado));
    for (const g of Preferencias.GRADOS) {
      const b = h('button.filtro', { type: 'button', onclick: () => { grado = grado === g ? '' : g; pintar(); } }, g === 'ESPECIALISTA' ? 'ESP.' : g);
      b.dataset.g = g;
      filaGrado.append(b);
    }
    pintar();
    c.append(tarjeta(h('div.etiqueta', 'SU NOMBRE (COMO FIRMA LAS NOTAS)'), nombre, h('div.etiqueta', 'GRADO'), filaGrado,
      h('div.etiqueta', 'CIRUJANO DE GUARDIA / ADJUNTO POR DEFECTO'), cir,
      ...(coroTel ? [h('div.etiqueta', 'TELÉFONO (SALE EN EL RESUMEN DE EGRESO)'), tel] : []),
      h('p.nota', 'Su nombre y grado se escriben solos en "Realizado por" (notas de procedimiento) y "Médico remitente" (biopsias). ' +
        'El cirujano va en "Se comenta caso con", la cita del egreso y el adjunto de las interconsultas. Puede cambiarlos en cada documento.'),
      boton('Guardar', 'guardar', 'cian ancho', async () => {
        await Almacen.ponerPref('ajustes', { medico: mayus(nombre.value.trim()), grado, cirujano: mayus(cir.value.trim()), telefono: tel.value.trim() });
        const f = Preferencias.firma();
        aviso('Perfil guardado' + (f ? ': ' + f : ''));
      })));

    c.append(subtitulo('Apariencia'));
    {
      // 8.39: cada tema cambia toda la pantalla; al elegir otro la app se cierra y vuelve a entrar con él
      c.append(tarjeta(h('div.etiqueta', 'DISEÑO'), Temas.selector(),
        h('p.nota', 'Al elegir un tema, la aplicación se cierra y vuelve a abrirse con él. Sus pacientes y los documentos no cambian.')));
    }
    {
      const actual = (() => { try { return localStorage.getItem('surgydocs_tema') || 'CLARO'; } catch (_) { return 'CLARO'; } })();
      const fila = h('div.grados.tres');
      const pintarT = (t) => fila.querySelectorAll('button').forEach((b) => b.classList.toggle('activo', b.dataset.t === t));
      for (const [t, rot] of [['CLARO', 'CLARO'], ['OSCURO', 'OSCURO'], ['AUTO', 'COMO EL EQUIPO']]) {
        const b = h('button.filtro', { type: 'button', onclick: () => { try { localStorage.setItem('surgydocs_tema', t); } catch (_) {} aplicarTema(); pintarT(t); } }, rot);
        b.dataset.t = t; fila.append(b);
      }
      pintarT(actual);
      c.append(tarjeta(h('div.etiqueta', 'MODO DE PANTALLA'), fila,
        h('p.nota', 'Claro u oscuro. "Como el equipo" sigue la configuración de su teléfono o de Windows. Los documentos de Word siempre se ven y se imprimen en blanco.')));
    }

    if (Nube.disponible()) {
      c.append(subtitulo('Cuenta de Google'));
      const sync = Nube.ultimaSync();
      if (!Nube.cuenta()) c.append(tarjeta(h('p.texto', 'Sin cuenta: sus pacientes están solo en este equipo.\n\nConecte su cuenta de Google Drive para guardarlos en una carpeta privada de su Drive y verlos en cualquier equipo donde entre con la misma cuenta.'),
        boton('Conectar con Google Drive', 'descargar', 'cian ancho', mostrarLogin)));
      else c.append(tarjeta(h('p.texto', (Nube.cuenta() || 'Sin sesión') +
        '\n\nSus pacientes se sincronizan con su Google Drive (carpeta privada de la app) y aparecen en cualquier equipo donde entre con esta cuenta. ' +
        'Se sincroniza al abrir, al guardar un documento y al cerrar la app.\n\nÚltima sincronización: ' + (sync > 0 ? Fecha.conHora(sync) : 'nunca')),
        boton('Sincronizar ahora', 'descargar', 'cian ancho', () => sincronizarFondo(true)),
        boton('Cerrar sesión', 'cerrar', 'marino ancho', async () => {
          if (!await confirmar('Se sincronizará por última vez. Los pacientes quedan en este equipo y la app sigue funcionando de forma normal, sin cuenta. Puede volver a conectarla cuando quiera.', 'Cerrar sesión', 'Cerrar sesión')) return;
          const listo = esperando('Sincronizando…');
          await Nube.sincronizar();
          await Nube.cerrarSesion();
          listo();
          mostrar(actual);
        })));
    }

    c.append(subtitulo('Copia de seguridad'));
    const ult = Copia.ultima();
    c.append(tarjeta(h('p.texto', (esWindows
      ? 'Guarda todas las historias, sus fotos, la agenda, los medicamentos y los nombres del equipo en un archivo .zip. Guárdelo en una memoria USB, OneDrive o Google Drive.'
      : 'Guarda todas las historias, sus fotos, la agenda, los medicamentos y los nombres del equipo en un archivo .zip. En la ventana que se abre, elija "Guardar en Archivos" (iCloud Drive) o Google Drive.') +
      ' El mismo archivo sirve para pasar todo a Android, iPhone o Windows con "Restaurar copia".\n\nÚltima copia: ' + (ult > 0 ? Fecha.conHora(ult) : 'nunca')),
      boton('Guardar copia', 'guardar', 'cian ancho', guardarCopia),
      boton('Restaurar copia', 'descargar', 'marino ancho', restaurarCopia)));

    c.append(subtitulo('Acerca de'));
    c.append(tarjeta(h('p.texto', `${INSTITUCION.nombreApp} · CIRUGÍA GENERAL\nDiseñada por Dr. Edgardo Caripas\n${INSTITUCION.hospitalTitulo}\nVersión ${VERSION}\n\n` +
      (esWindows ? 'Las historias se guardan solo en esta computadora' : 'Las historias se guardan solo en este teléfono') +
      '; para pasar un paciente a otro equipo use Enviar en su carpeta.')));
    pantalla.append(c);
  }

  // ------------------------------------------------------------------ hojas inferiores

  function elegirOrigen(tipo) {
    const m = modulo(tipo);
    if (m.herramienta) { HerrOrden.contar(tipo); nuevaHistoria(tipo); return; }
    if (Carpetas.esDirecto(tipo) || tipo === 'SIGNOS_VITALES') { nuevaHistoria(tipo); return; }
    const { caja, cerrar } = hojaInferior(m.nombre);
    caja.append(boton('Datos nuevos', 'mas', 'marino ancho', () => { cerrar(); nuevaHistoria(tipo); }));
    const carpetas = Carpetas.agrupar(Almacen.listar());
    if (carpetas.length) {
      caja.append(h('div.etiqueta-suave.margen', 'O CON LOS DATOS DE UN PACIENTE GUARDADO'));
      const lista = h('div.hoja-lista.corta');
      for (const cp of carpetas.slice(0, 40)) {
        lista.append(h('button.fila-formato', { type: 'button', onclick: () => { cerrar(); crearEnCarpeta(cp, tipo); } },
          insignia(iniciales(cp.nombre), 'marino chica'),
          h('div.textos', h('div.t1', cp.nombre), h('div.t2', cp.tipos.slice(0, 4).map((t) => info(t).corto).join(' · ') + '  ·  ' + mayus(Fecha.haceCuanto(cp.ultima))))));
      }
      caja.append(lista);
    }
  }

  function elegirFormato() {
    const { caja, cerrar } = hojaInferior('Nuevo', 'Elija el formato');
    const lista = h('div.hoja-lista');
    for (const [titulo, mods] of grupos().filter((g) => g[1].length)) {
      lista.append(h('div.etiqueta-suave.margen', mayus(titulo)));
      for (const m of mods) lista.append(filaFormato(m, () => { cerrar(); if (m.seguimiento) elegirOrigen(m.id); else nuevaHistoria(m.id); }));
    }
    caja.append(lista);
  }

  function accionFab() {
    if (actual === 1 && carpetaAbierta) { const cp = Carpetas.agrupar(Almacen.listar()).find((x) => x.clave === carpetaAbierta); if (cp) { nuevoEnCarpeta(cp); return; } }
    if (actual === 2) { nuevoEvento(); return; }
    elegirFormato();
  }

  // ------------------------------------------------------------------ aviso de la agenda al abrir (Windows y web)

  function avisoAgenda() {
    if (Almacen.pref('ajustes', 'rec_activo', 'SÍ') === 'NO') return;
    const ahora = new Date();
    const [hh, mm] = (Almacen.pref('ajustes', 'rec_hora', '19:00') || '19:00').split(':').map((x) => parseInt(x, 10) || 0);
    const mostrarAviso = (fecha, cuando, clave) => {
      if (Almacen.pref('copia', clave) === fecha) return;
      const a = Agenda.aviso(Agenda.delDia(fecha), cuando);
      if (!a) return;
      Almacen.ponerPref('copia', { [clave]: fecha });
      aviso(a.titulo, true);
      if (enAppWindows) { window.chrome.webview.postMessage({ tipo: 'aviso', titulo: a.titulo, texto: a.lineas.join(' · ') }); return; }
      try { if ('Notification' in window && Notification.permission === 'granted') new Notification(a.titulo, { body: a.lineas.join(' · '), icon: 'iconos/icono-192.png' }); } catch (_) {}
    };
    if (ahora.getHours() * 60 + ahora.getMinutes() >= hh * 60 + mm) mostrarAviso(Fecha.manana(), 'Mañana', 'aviso_manana');
    else mostrarAviso(Fecha.hoy(), 'Hoy', 'aviso_hoy');
  }

  // ------------------------------------------------------------------ arranque

  async function iniciar() {
    const inicioCarga = performance.now();
    await Almacen.iniciar();
    modulos = await Nucleo.modulos();
    contenedor = h('main.contenedor');
    pantalla = h('div.pantalla');
    contenedor.append(pantalla);
    fab = h('button.fab', { type: 'button', onclick: accionFab }, icono('mas'), h('span', 'Nuevo'));
    barra = h('nav.barra-inferior');
    barra.append(h('i.nav-marca', { 'aria-hidden': 'true' }));
    [['INICIO', 'inicio'], ['PACIENTES', 'pacientes'], ['AGENDA', 'agenda'], ['FORMATOS', 'formatos'], ['AJUSTES', 'ajustes']].forEach(([t, ic], i) => {
      if (i === 3) barra.append(h('button.nav-mas', { type: 'button', 'aria-label': 'Nuevo', onclick: accionFab }, icono('mas')));   // Cálido: botón central
      barra.append(h('button.nav-item.nav-' + ic, { type: 'button', 'aria-label': t, onclick: () => { if (i === 1) carpetaAbierta = null; mostrar(i); } }, h('span.nav-ico', icono(ic)), h('span.nav-t.ajustar', { 'data-grupo': 'barra' }, t)));
    });
    requestAnimationFrame(() => ajustarTextos(barra));
    capaEditor = h('div.capa-editor', { hidden: true });
    document.body.append(contenedor, fab, barra, capaEditor);
    mostrar(0);
    // 7.1: la bienvenida queda al menos 2,4 s (o hasta que la toquen) y se desvanece
    const arranque = document.getElementById('arranque');
    if (arranque) {
      const quitar = () => { arranque.classList.add('fuera'); setTimeout(() => arranque.remove(), 400); };
      arranque.addEventListener('click', quitar);
      setTimeout(quitar, Math.max(0, 2400 - (performance.now() - inicioCarga)));
    }
    window.addEventListener('resize', () => { ajustarTextos(document.body); ubicarMarca(); });
    barra.addEventListener('transitionend', (e) => { if (e.target !== barra.querySelector('.nav-marca')) ubicarMarca(); });
    avisoAgenda();
    // 8.3: cuenta de Google (solo en la app de Windows): obligatoria la primera vez; después queda guardada
    if (Nube.disponible()) {
      document.addEventListener('nube-token', () => sincronizarFondo());
      Nube.avisarPrograma(!!Nube.cuenta());
      if (!Nube.cuenta() && !Nube.omitido()) mostrarLogin(); else sincronizarFondo();
      document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') { if (Editor.abierto()) Editor.guardar(); sincronizarPronto(); } });
    }
    // Windows: archivo .zip abierto con la app (doble clic en "Paciente_….zip")
    if (window.chrome?.webview) {
      window.chrome.webview.addEventListener('message', async (e) => {
        const m = e.data || {};
        // Al cerrar la ventana con sesión iniciada: se guarda lo que se estaba escribiendo y se sincroniza por última vez
        if (m.tipo === 'cerrar') {
          try {
            if (Editor.abierto()) Editor.guardar();
            // Si ya hay una sincronización en curso se espera a que termine (máx. 10 s) y se repite, para que suba la última edición
            for (let i = 0; i < 20 && Nube.ocupado(); i++) await new Promise((ok) => setTimeout(ok, 500));
            await Nube.sincronizar();
          } catch (_) {}
          window.chrome.webview.postMessage({ tipo: 'cerrar_ok' });
        }
        if (m.tipo === 'importar' && m.datos) importar(new Blob([deBase64(m.datos)], { type: 'application/zip' }));
        if (m.tipo === 'atras') { if (Editor.abierto()) Editor.cerrar(); else if (actual === 1 && carpetaAbierta) { carpetaAbierta = null; mostrar(1); } else if (actual !== 0) mostrar(0); }
      });
      window.chrome.webview.postMessage({ tipo: 'listo' });
    }
    // iPhone / navegador: archivo compartido con la app instalada (si el sistema lo permite)
    if ('launchQueue' in window) window.launchQueue.setConsumer(async (p) => { for (const a of p.files || []) importar(await a.getFile()); });
  }

  return { iniciar, modulo, mostrarEditor, cerrarEditor, mostrar };
})();
