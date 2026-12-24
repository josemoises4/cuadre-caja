// ============================================================
// ARTIKA CRM - MÓDULO DE RUTAS
// Supabase + Leaflet + OSRM
// ============================================================

// ------------------------------------------------------------
// 1. CONFIGURACIÓN
// ------------------------------------------------------------

const SUPABASE_URL = 'https://luspuomcgephgxdgoajj.supabase.co';
const SUPABASE_PUBLISHABLE_KEY = 'sb_publishable_M-3h0OB1Fb7QyI-pACO7Bg__U0DtrcW';

const db = window.supabase?.createClient(
  SUPABASE_URL,
  SUPABASE_PUBLISHABLE_KEY
);

const $ = (id) => document.getElementById(id);

// Elementos principales
const loginPanel = $('login-panel');
const appPanel = $('app-panel');
const loginError = $('login-error');
const btnCerrarSesion = $('btn-cerrar-sesion');
const listaClientes = $('lista-clientes-ruta');
const estadoCarga = $('estado-carga');
const estadoRuta = $('estado-ruta');
const contadorSeleccionados = $('contador-seleccionados');



// Estado del módulo
let clientesAsignados = [];
let clientesSeleccionados = new Set();

// Seguimiento semanal de visitas
let visitasRuta = [];
let rutaSemanalExistente = false;
let semanaActual = null;
let ordenRutaGuardado = [];

// Estado del mapa
let ubicacionChofer = null;
let mapa = null;
let marcadores = [];
let capaRuta = null;
let rutaGenerada = [];

// Paginación del listado
const CLIENTES_POR_PAGINA = 10;
let paginaActual = 1;

// Control de solicitudes
let solicitudClientes = 0;

// Marcadores de la ruta, indexados por id de cliente.
let marcadoresClientes = new Map();
let marcadorChofer = null;

// Clave gratuita de CARTO para un mapa de colores más suaves.
// Si se deja vacía, se usa OpenStreetMap como hasta ahora.
// Se obtiene en https://carto.com/basemaps/apikey/
const CARTO_API_KEY = 'cb1_5ure_1_c97ca7a59cc692298f7567cd';

// Memoria local: permite recuperar la selección y la ruta
// después de actualizar la página.
let claveRutaActual = null;
let clientesRetenidos = false;
let sesionRestaurada = false;

function leerLocal(clave) {
  try {
    return JSON.parse(localStorage.getItem(clave));
  } catch {
    return null;
  }
}

function escribirLocal(clave, valor) {
  try {
    localStorage.setItem(clave, JSON.stringify(valor));
  } catch (error) {
    console.warn('No se pudo guardar en este navegador:', error);
  }
}

// Guarda datos de la ruta cargada (semana + chofer + día).
function recordarRuta(cambios) {
  if (!claveRutaActual) return;

  escribirLocal(claveRutaActual, {
    ...leerLocal(claveRutaActual),
    ...cambios
  });
}

function recordarSeleccion() {
  recordarRuta({ seleccionados: [...clientesSeleccionados] });
}

function actualizarBotonRetener() {
  const btn = $('btn-retener');

  btn.textContent = clientesRetenidos
    ? '🔒 Soltar clientes'
    : 'Retener clientes';
  btn.className = clientesRetenidos
    ? 'button button-primary'
    : 'button button-light';
  btn.disabled = !claveRutaActual;

  // Mientras estén retenidos, la selección no se puede cambiar.
  $('btn-seleccionar-todos').disabled = clientesRetenidos;
  $('btn-limpiar-seleccion').disabled = clientesRetenidos;
}

function alternarRetencion() {
  if (!claveRutaActual) return;

  ocultarMensaje(estadoCarga);

  if (!clientesRetenidos) {
    if (!obtenerSeleccionados().length) {
      mostrarMensaje(estadoCarga, 'Marca al menos un cliente para retener.', 'error');
      return;
    }

    clientesRetenidos = true;
    recordarRuta({
      retenido: true,
      seleccionados: [...clientesSeleccionados]
    });

    // La clave termina en ":chofer:día".
    const [chofer, dia] = claveRutaActual.split(':').slice(-2);
    escribirLocal('artika:retenida', { chofer, dia });

    mostrarMensaje(
      estadoCarga,
      `${clientesSeleccionados.size} clientes retenidos. Se mantendrán aunque actualices la página.`,
      'success'
    );

  } else {
    clientesRetenidos = false;
    clientesSeleccionados.clear();
    recordarRuta({ retenido: false, seleccionados: [], ruta: null });
    limpiarVistaRuta();
    ocultarMensaje(estadoRuta);
    mostrarMensaje(estadoCarga, 'Clientes liberados. Ya puedes marcar otros.', 'success');
  }

  actualizarBotonRetener();
  renderizarClientes();
  actualizarContador();
}

function restaurarRutaDibujada(ruta) {
  if (!ruta) return;

  const clientes = ruta.ids
    .map(id => clientesAsignados.find(c => String(c.id) === id))
    .filter(Boolean)
    .map(c => ({ ...c, coordenadas: obtenerCoordenadasCliente(c) }))
    .filter(c => c.coordenadas);

  if (!clientes.length) return;

  try {
    rutaGenerada = clientes;
    dibujarRuta(clientes, ruta.origen, ruta.geometria);
    mostrarOrdenRuta(clientes);
    mostrarResumen(clientes, ruta.metodo, ruta.metros);
    $('btn-google-maps').classList.remove('hidden');
  } catch (error) {
    console.error('No se pudo restaurar la ruta:', error);
  }
}

// Al abrir la página, vuelve a mostrar la última selección
// retenida de esta semana. Si no hay ninguna, no carga nada.
function restaurarClientesRetenidos() {
  if (sesionRestaurada) return;
  sesionRestaurada = true;

  const retenida = leerLocal('artika:retenida');
  if (!retenida) return;

  const clave =
    `artika:ruta:${obtenerInicioSemanaPeru()}:${retenida.chofer}:${retenida.dia}`;

  if (!leerLocal(clave)?.retenido) return;

  $('filtro-chofer').value = retenida.chofer;
  $('filtro-dia').value = retenida.dia;
  cargarClientes();
}

// ------------------------------------------------------------
// 2. UTILIDADES GENERALES
// ------------------------------------------------------------

function mostrarMensaje(elemento, mensaje, tipo = 'info') {
  if (!elemento) return;

  elemento.textContent = mensaje;
  elemento.className = `message ${tipo}`;
  elemento.classList.remove('hidden');
}

function ocultarMensaje(elemento) {
  if (!elemento) return;

  elemento.textContent = '';
  elemento.classList.add('hidden');
}

function normalizar(valor) {
  return String(valor ?? '')
    .trim()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toUpperCase();
}

function obtenerInicioSemanaPeru() {
  const ahora = new Date();

  // Obtener la fecha actual de Perú, independientemente
  // de la zona horaria del dispositivo.
  const partes = new Intl.DateTimeFormat('en-US', {
    timeZone: 'America/Lima',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit'
  }).formatToParts(ahora);

  const obtenerParte = tipo =>
    Number(partes.find(p => p.type === tipo).value);

  const anio = obtenerParte('year');
  const mes = obtenerParte('month');
  const dia = obtenerParte('day');

  // Trabajar en UTC para evitar problemas de horario.
  const fecha = new Date(Date.UTC(anio, mes - 1, dia));

  // Obtener el lunes de la semana actual.
  const diaSemana = fecha.getUTCDay();
  const diferencia = diaSemana === 0 ? 6 : diaSemana - 1;

  fecha.setUTCDate(fecha.getUTCDate() - diferencia);

  return fecha.toISOString().slice(0, 10);
}

async function cargarVisitasRuta(chofer, dia) {
  semanaActual = obtenerInicioSemanaPeru();

  const { data, error } = await db
    .from('visitas_ruta')
    .select(`
      id,
      cliente_id,
      chofer,
      dia_semana,
      semana_inicio,
      orden_ruta,
      estado
    `)
    .eq('chofer', chofer)
    .eq('dia_semana', dia)
    .eq('semana_inicio', semanaActual)
    .order('orden_ruta', { ascending: true });

  if (error) {
    console.error('Error al consultar visitas:', error);
    mostrarMensaje(estadoCarga, 'No se pudo consultar el seguimiento de la ruta.', 'error');
    return false;
  }

  visitasRuta = data || [];
  rutaSemanalExistente = visitasRuta.length > 0;

  ordenRutaGuardado = visitasRuta.map(visita => ({
    cliente_id: visita.cliente_id,
    orden_ruta: visita.orden_ruta
  }));

  return true;
}


// ------------------------------------------------------------
// GUARDAR NUEVAS VISITAS EN SUPABASE
// ------------------------------------------------------------

async function guardarVisitasRuta(clientesOrdenados) {
  const chofer = $('filtro-chofer').value;
  const dia = $('filtro-dia').value;
  const semanaInicio = obtenerInicioSemanaPeru();

  if (!chofer || !dia) {
    throw new Error('No se pudo identificar el chofer o día de reparto.');
  }

  // Consultar los registros existentes para esta ruta.
  const { data: existentes, error: errorConsulta } = await db
    .from('visitas_ruta')
    .select('cliente_id, orden_ruta, estado')
    .eq('chofer', chofer)
    .eq('dia_semana', dia)
    .eq('semana_inicio', semanaInicio);

  if (errorConsulta) {
    console.error('Error consultando visitas existentes:', errorConsulta);
    throw new Error('No se pudieron consultar las visitas existentes.');
  }

  const visitasExistentes = existentes || [];

  // Identificar clientes que todavía no tienen registro.
  const clientesRegistrados = new Set(
    visitasExistentes.map(visita => visita.cliente_id)
  );

  const nuevosClientes = clientesOrdenados.filter(
    cliente => !clientesRegistrados.has(cliente.id)
  );

  // No insertar nuevamente clientes existentes.
  if (!nuevosClientes.length) {
    visitasRuta = visitasExistentes;
    rutaSemanalExistente = visitasExistentes.length > 0;

    return;
  }

  // Obtener el último orden registrado.
  const ultimoOrden = visitasExistentes.reduce(
    (maximo, visita) => Math.max(maximo, visita.orden_ruta),
    0
  );

  // Preparar únicamente las visitas nuevas.
  const nuevasVisitas = nuevosClientes.map((cliente, indice) => ({
    cliente_id: cliente.id,
    chofer,
    dia_semana: dia,
    semana_inicio: semanaInicio,
    orden_ruta: ultimoOrden + indice + 1,
    estado: 'pendiente'
  }));

  // Insertar sin sobrescribir registros existentes.
  const { error: errorInsercion } = await db
    .from('visitas_ruta')
    .upsert(nuevasVisitas, {
      onConflict: 'cliente_id,chofer,dia_semana,semana_inicio',
      ignoreDuplicates: true
    });

  if (errorInsercion) {
    console.error('Error guardando visitas:', errorInsercion);
    throw new Error('No se pudieron guardar las visitas en Supabase.');
  }

  // Actualizar el seguimiento local.
  const consultaCorrecta = await cargarVisitasRuta(chofer, dia);

  if (!consultaCorrecta) {
    throw new Error('Las visitas se guardaron, pero no se pudo actualizar su seguimiento.');
  }

  console.log(
    `${nuevasVisitas.length} nuevas visitas registradas correctamente.`
  );
}


function escapeHtml(valor) {
  return String(valor ?? '').replace(/[&<>"']/g, caracter => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;'
  })[caracter]);
}

function numeroOrden(cliente) {
  const valor = String(cliente.por_orden ?? '').trim();

  if (!valor || !/^\d+(?:[.,]\d+)?$/.test(valor)) {
    return null;
  }

  const numero = Number(valor.replace(',', '.'));

  return Number.isFinite(numero) ? numero : null;
}


// ------------------------------------------------------------
// 3. ORDENAMIENTO DE CLIENTES
// ------------------------------------------------------------

function compararOrdenManual(a, b) {
  const ordenA = numeroOrden(a);
  const ordenB = numeroOrden(b);

  // Los clientes numerados van primero.
  if (ordenA !== null && ordenB === null) return -1;
  if (ordenA === null && ordenB !== null) return 1;

  // Ambos tienen número: orden ascendente.
  if (ordenA !== null && ordenB !== null) {
    if (ordenA !== ordenB) {
      return ordenA - ordenB;
    }

    // Si tienen el mismo número, se conserva su
    // posición original de carga.
    return a._posicionOriginal - b._posicionOriginal;
  }

  // Los clientes sin número se ordenan por código.
  return String(a.codigo ?? '').localeCompare(
    String(b.codigo ?? ''),
    'es',
    { numeric: true }
  ) || a._posicionOriginal - b._posicionOriginal;
}

function actualizarContador() {
  if (!contadorSeleccionados) return;

  contadorSeleccionados.textContent =
    `${clientesSeleccionados.size} seleccionados`;
}


// ------------------------------------------------------------
// 4. MAPA
// ------------------------------------------------------------

function inicializarMapa() {
  if (mapa) return;

  if (!window.L) {
    throw new Error('No se pudo cargar la librería Leaflet.');
  }

  mapa = window.L.map('mapa-ruta').setView(
    [-12.0464, -77.0428],
    11
  );

  const urlMapa = CARTO_API_KEY
    ? `https://basemaps.cartocdn.com/rastertiles/voyager/{z}/{x}/{y}.png?key=${CARTO_API_KEY}`
    : 'https://tile.openstreetmap.org/{z}/{x}/{y}.png';

  window.L.tileLayer(urlMapa, {
    maxZoom: 19,
    attribution: CARTO_API_KEY
      ? '&copy; OpenStreetMap &copy; CARTO'
      : '&copy; OpenStreetMap'
  }).addTo(mapa);

  agregarBotonPantallaCompleta();

  setTimeout(() => {
    mapa?.invalidateSize();
  }, 200);
}

function limpiarMapa() {
  if (!mapa) return;

  marcadores.forEach(marcador => {
    mapa.removeLayer(marcador);
  });

  marcadores = [];
  marcadoresClientes.clear();
  marcadorChofer = null;

  if (capaRuta) {
    mapa.removeLayer(capaRuta);
    capaRuta = null;
  }
}

function agregarBotonPantallaCompleta() {
  const control = window.L.control({ position: 'topright' });

  control.onAdd = () => {
    const boton = window.L.DomUtil.create('button', 'boton-mapa');
    boton.type = 'button';
    boton.textContent = '⛶ Ampliar';

    window.L.DomEvent.disableClickPropagation(boton);
    window.L.DomEvent.on(boton, 'click', () => {
      const ampliado = $('mapa-ruta').classList.toggle('mapa-completo');
      boton.textContent = ampliado ? '✕ Cerrar' : '⛶ Ampliar';
      mapa.invalidateSize();
    });

    return boton;
  };

  control.addTo(mapa);
}

function estaVisitado(clienteId) {
  return visitasRuta.some(
    visita =>
      String(visita.cliente_id) === String(clienteId) &&
      visita.estado === 'visitado'
  );
}

function crearIcono(texto, clase) {
  return window.L.divIcon({
    className: '',
    html: `<div class="pin ${clase}"><span>${texto}</span></div>`,
    iconSize: [34, 42],
    iconAnchor: [17, 42],
    popupAnchor: [0, -40]
  });
}

function mostrarChofer(coordenadas) {
  if (marcadorChofer) mapa.removeLayer(marcadorChofer);

  marcadorChofer = window.L.marker([coordenadas.lat, coordenadas.lng], {
    icon: window.L.divIcon({
      className: '',
      html: '<div class="punto-chofer"></div>',
      iconSize: [22, 22],
      iconAnchor: [11, 11]
    })
  })
    .addTo(mapa)
    .bindPopup('Tu ubicación');

  marcadores.push(marcadorChofer);
}

// Tarjeta que aparece al tocar un marcador.
function crearTarjetaCliente(cliente, numero) {
  const tarjeta = document.createElement('div');
  tarjeta.className = 'tarjeta-mapa';

  const visitado = estaVisitado(cliente.id);

  tarjeta.innerHTML = `
    <strong>${numero}. ${escapeHtml(cliente.cliente)}</strong>
    <span>${escapeHtml(cliente.distrito || 'Sin distrito')}</span>
    ${
      cliente.referencia
        ? `<span>Ref.: ${escapeHtml(cliente.referencia)}</span>`
        : ''
    }
    ${
      visitado
        ? '<span class="visit-status">✓ Visitado</span>'
        : `<div class="visit-actions">
             <button type="button" class="button button-light" data-accion="ir">Ir</button>
             <button type="button" class="button button-primary" data-accion="visitado">Visitado</button>
           </div>`
    }
  `;

  tarjeta.querySelector('[data-accion="ir"]')
    ?.addEventListener('click', () => navegarCliente(cliente));

  tarjeta.querySelector('[data-accion="visitado"]')
    ?.addEventListener('click', async evento => {
      const boton = evento.currentTarget;
      boton.disabled = true;
      await marcarVisita(cliente.id);
      boton.disabled = false;
    });

  return tarjeta;
}

// Refleja en el mapa qué paradas ya fueron visitadas.
function actualizarMarcadores() {
  rutaGenerada.forEach((cliente, indice) => {
    const marcador = marcadoresClientes.get(String(cliente.id));
    if (!marcador) return;

    const visitado = estaVisitado(cliente.id);

    marcador.setIcon(
      crearIcono(visitado ? '✓' : indice + 1, visitado ? 'pin-visitado' : '')
    );
    marcador.setPopupContent(crearTarjetaCliente(cliente, indice + 1));
  });
}

function enfocarCliente(clienteId) {
  const marcador = marcadoresClientes.get(String(clienteId));
  if (!marcador) return;

  $('mapa-ruta').scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  mapa.setView(marcador.getLatLng(), 16);
  marcador.openPopup();
}

function limpiarVistaRuta() {
  limpiarMapa();

  rutaGenerada = [];

  $('orden-ruta').innerHTML =
    '<li class="empty-state">Genera una ruta para ver el orden de visitas.</li>';

  $('resumen-ruta').classList.add('hidden');
  $('btn-google-maps').classList.add('hidden');
}


// ------------------------------------------------------------
// 5. INTERPRETACIÓN DE UBICACIONES
// ------------------------------------------------------------


function extraerCoordenadas(urlOriginal) {
  if (!urlOriginal) return null;

  // Coordenadas pegadas directamente, por ejemplo: -12.1121, -77.0183
  const directas = String(urlOriginal).trim().match(
    /^\(?\s*(-?\d{1,2}\.\d+)\s*,\s*(-?\d{1,3}\.\d+)\s*\)?$/
  );

  if (directas) {
    const lat = Number(directas[1]);
    const lng = Number(directas[2]);

    if (Math.abs(lat) <= 90 && Math.abs(lng) <= 180) {
      return { lat, lng };
    }
  }

  try {
    const textoOriginal = String(urlOriginal).trim();

    const url = new URL(
      textoOriginal.startsWith('http')
        ? textoOriginal
        : `https://${textoOriginal}`
    );

    const textos = [
      url.href,
      url.searchParams.get('q') || '',
      url.searchParams.get('query') || '',
      url.searchParams.get('ll') || '',
      url.searchParams.get('destination') || ''
    ];

    const patrones = [
      // Coordenadas exactas del establecimiento.
      /!3d(-?\d{1,2}\.\d+)!4d(-?\d{1,3}\.\d+)/,

      // Coordenadas del mapa.
      /@(-?\d{1,2}\.\d+),\s*(-?\d{1,3}\.\d+)/,

      // Otros formatos de coordenadas.
      /(-?\d{1,2}\.\d+),\s*(-?\d{1,3}\.\d+)/
    ];

    for (const texto of textos) {
      for (const patron of patrones) {
        const coincidencia = texto.match(patron);

        if (!coincidencia) continue;

        const lat = Number(coincidencia[1]);
        const lng = Number(coincidencia[2]);

        if (
          Number.isFinite(lat) &&
          Number.isFinite(lng) &&
          Math.abs(lat) <= 90 &&
          Math.abs(lng) <= 180
        ) {
          return { lat, lng };
        }
      }
    }

  } catch (error) {
    console.warn(
      'No se pudo interpretar la ubicación:',
      urlOriginal
    );
  }

  return null;
}


function obtenerCoordenadasCliente(cliente) {
  // Primero utilizar las coordenadas almacenadas en Supabase.
  const lat = Number(cliente.latitud);
  const lng = Number(cliente.longitud);

  const coordenadasValidas =
    cliente.latitud !== null &&
    cliente.latitud !== undefined &&
    cliente.latitud !== '' &&
    cliente.longitud !== null &&
    cliente.longitud !== undefined &&
    cliente.longitud !== '' &&
    Number.isFinite(lat) &&
    Number.isFinite(lng) &&
    Math.abs(lat) <= 90 &&
    Math.abs(lng) <= 180;

  if (coordenadasValidas) {
    return { lat, lng };
  }

  // Alternativa temporal: interpretar el enlace de Google Maps.
  return extraerCoordenadas(cliente.ubicacion);
}


// ------------------------------------------------------------
// 6. CARGAR CLIENTES DESDE SUPABASE
// ------------------------------------------------------------


// Supabase devuelve como máximo 1000 filas por consulta (valor
// predeterminado). Se piden solo las del chofer y por bloques,
// para que ningún cliente se quede fuera.
async function consultarClientesChofer(chofer) {
  const clientes = [];

  while (true) {
    const { data, error } = await db
      .from('clientes')
      .select(`
        id,
        codigo,
        cliente,
        distrito,
        ubicacion,
        latitud,
        longitud,
        referencia,
        por_orden,
        dia_semana,
        chofer
      `)
      .ilike('chofer', `%${chofer}%`)
      .order('codigo', { ascending: true })
      .order('id', { ascending: true })
      .range(clientes.length, clientes.length + 999);

    if (error) throw error;

    // Se detiene con un bloque vacío: así funciona aunque el
    // proyecto tenga un límite menor de 1000.
    if (!data?.length) return clientes;

    clientes.push(...data);
  }
}


// Completa las coordenadas de los enlaces cortos mediante la
// Edge Function "resolver-ubicacion" y las guarda en Supabase,
// así cada enlace se procesa una sola vez.
async function completarCoordenadas(clientes, solicitud) {
  const faltantes = clientes.filter(
    cliente =>
      !obtenerCoordenadasCliente(cliente) &&
      /(maps\.app\.goo\.gl|goo\.gl\/maps)/i.test(cliente.ubicacion || '')
  );

  let sinGuardar = 0;

  for (const [indice, cliente] of faltantes.entries()) {
    if (solicitud !== solicitudClientes) return 0;

    mostrarMensaje(
      estadoCarga,
      `Obteniendo ubicaciones: ${indice + 1} de ${faltantes.length}...`
    );

    const { data, error } = await db.functions.invoke('resolver-ubicacion', {
      body: { url: cliente.ubicacion }
    });

    // Si la función falla o no está instalada, no seguir insistiendo.
    if (error) {
      console.warn('No se pudo usar resolver-ubicacion:', error);
      break;
    }

    if (!Number.isFinite(data?.lat) || !Number.isFinite(data?.lng)) {
      console.warn('Enlace sin coordenadas:', cliente.cliente, data);
      continue;
    }

    cliente.latitud = data.lat;
    cliente.longitud = data.lng;

    const guardado = await db
      .from('clientes')
      .update({ latitud: data.lat, longitud: data.lng })
      .eq('id', cliente.id)
      .select('id');

    if (guardado.error || !guardado.data?.length) {
      console.warn('No se guardaron las coordenadas:', guardado.error);
      sinGuardar++;
    }
  }

  ocultarMensaje(estadoCarga);

  return sinGuardar;
}


async function cargarClientes() {
  ocultarMensaje(estadoCarga);
  ocultarMensaje(estadoRuta);

  const chofer = $('filtro-chofer').value;
  const dia = $('filtro-dia').value;

  if (!chofer || !dia) {
    mostrarMensaje(
      estadoCarga,
      'Selecciona un chofer y un día de reparto.',
      'error'
    );
    return;
  }

  const btn = $('btn-cargar-clientes');
  const solicitudActual = ++solicitudClientes;

  btn.disabled = true;
  btn.textContent = 'Cargando...';

  claveRutaActual = null;
  clientesRetenidos = false;
  actualizarBotonRetener();
  clientesAsignados = [];
  clientesSeleccionados.clear();

  visitasRuta = [];
  rutaSemanalExistente = false;
  ordenRutaGuardado = [];

  actualizarContador();
  limpiarVistaRuta();

  listaClientes.innerHTML =
    '<p class="empty-state">Consultando clientes...</p>';
  paginaActual = 1;
  mostrarPaginacion(0);

  try {
    const data = await consultarClientesChofer(chofer);

    if (solicitudActual !== solicitudClientes) return;

    const clientesDelDia = (data || [])
      .filter(cliente => {
        const choferCoincide =
          normalizar(cliente.chofer) === normalizar(chofer);

        const dias = normalizar(cliente.dia_semana)
          .split(/[;,/]/)
          .map(valor => valor.trim());

        return choferCoincide && dias.includes(normalizar(dia));
      })
      .map((cliente, indice) => ({
        ...cliente,
        _posicionOriginal: indice
      }));

    const sinGuardar = await completarCoordenadas(
      clientesDelDia,
      solicitudActual
    );

    if (solicitudActual !== solicitudClientes) return;

    // Consultar el progreso semanal.
    const consultaCorrecta = await cargarVisitasRuta(
      chofer,
      dia
    );

    if (!consultaCorrecta) {
      throw new Error(
        'No se pudo recuperar el progreso de la ruta.'
      );
    }

    if (solicitudActual !== solicitudClientes) return;

    // Si la ruta ya existe, mostrar únicamente pendientes.
    // Consultar el estado de cada cliente en el seguimiento semanal.
    const visitasPorCliente = new Map(
      visitasRuta.map(visita => [
        String(visita.cliente_id),
        visita
      ])
    );

    // Mostrar todos los clientes asignados, incluidos los visitados.
    clientesAsignados = [...clientesDelDia].sort((a, b) => {
      const visitaA = visitasPorCliente.get(String(a.id));
      const visitaB = visitasPorCliente.get(String(b.id));

      if (visitaA && visitaB) {
        return visitaA.orden_ruta - visitaB.orden_ruta;
      }

      if (visitaA && !visitaB) return -1;
      if (!visitaA && visitaB) return 1;

      return compararOrdenManual(a, b);
    });

    // Seleccionar automáticamente solo los pendientes.
    clientesAsignados.forEach(cliente => {
      const visita = visitasPorCliente.get(String(cliente.id));

      if (visita?.estado !== 'visitado') {
        clientesSeleccionados.add(String(cliente.id));
      }
    });

    $('buscador-clientes').value = '';

    // Recuperar lo que se había elegido en este navegador.
    claveRutaActual = `artika:ruta:${semanaActual}:${chofer}:${dia}`;

    const memoria = leerLocal(claveRutaActual);

    clientesRetenidos = Boolean(memoria?.retenido);
    actualizarBotonRetener();

    if (clientesRetenidos) {
      const elegidos = new Set(memoria.seleccionados);

      [...clientesSeleccionados].forEach(id => {
        if (!elegidos.has(id)) clientesSeleccionados.delete(id);
      });
    }

    actualizarContador();
    renderizarClientes();

    if (rutaSemanalExistente) {
      const entregados = clientesAsignados.filter(cliente => {
        const visita = visitasPorCliente.get(String(cliente.id));
        return visita?.estado === 'visitado';
      }).length;

      const pendientes = clientesAsignados.length - entregados;

      mostrarMensaje(
        estadoCarga,
        `${clientesAsignados.length} clientes mostrados: ${entregados} entregados y ${pendientes} pendientes de ${chofer} - ${dia}.`,
        'success'
      );
    }

    if (clientesRetenidos) restaurarRutaDibujada(memoria.ruta);

    if (sinGuardar) {
      mostrarMensaje(
        estadoCarga,
        `Se obtuvieron ubicaciones, pero ${sinGuardar} no se pudieron guardar. Revisa los permisos de la tabla clientes.`,
        'error'
      );
    }

  } catch (error) {
    console.error('Error al cargar clientes:', error);

    if (solicitudActual === solicitudClientes) {
      listaClientes.innerHTML =
        '<p class="empty-state">No se pudieron cargar los clientes.</p>';

      mostrarMensaje(
        estadoCarga,
        error.message || 'Error al consultar Supabase.',
        'error'
      );
    }

  } finally {
    if (solicitudActual === solicitudClientes) {
      btn.disabled = false;
      btn.textContent = 'Cargar clientes';
    }
  }
}



// ------------------------------------------------------------
// 7. LISTADO Y SELECCIÓN DE CLIENTES
// ------------------------------------------------------------

// Botones "Anterior / Siguiente" debajo del listado.
function mostrarPaginacion(total) {
  let barra = $('paginacion-clientes');

  if (!barra) {
    barra = document.createElement('nav');
    barra.id = 'paginacion-clientes';
    barra.className = 'paginacion';
    barra.setAttribute('aria-label', 'Páginas de clientes');
    listaClientes.after(barra);

    barra.addEventListener('click', evento => {
      const boton = evento.target.closest('button[data-paso]');
      if (!boton) return;

      paginaActual += Number(boton.dataset.paso);
      renderizarClientes();
      listaClientes.scrollIntoView({ behavior: 'smooth', block: 'start' });
    });
  }

  const paginas = Math.ceil(total / CLIENTES_POR_PAGINA);
  barra.classList.toggle('hidden', paginas <= 1);

  barra.innerHTML = `
    <button type="button" class="button button-light" data-paso="-1"
      ${paginaActual <= 1 ? 'disabled' : ''}>‹ Anterior</button>
    <span>Página ${paginaActual} de ${paginas} · ${total} clientes</span>
    <button type="button" class="button button-light" data-paso="1"
      ${paginaActual >= paginas ? 'disabled' : ''}>Siguiente ›</button>
  `;
}

function renderizarClientes() {
  mostrarPaginacion(0);

  if (!clientesAsignados.length) {
    listaClientes.innerHTML =
      '<p class="empty-state">No hay clientes asignados a este chofer para ese día.</p>';

    return;
  }

  const busqueda = normalizar(
    $('buscador-clientes')?.value || ''
  );

  // Filtrar por nombre, código o distrito.
  const clientesFiltrados = clientesAsignados.filter(cliente => {
    const informacion = normalizar([
      cliente.cliente,
      cliente.codigo,
      cliente.distrito
    ].join(' '));

    return informacion.includes(busqueda);
  });

  if (!clientesFiltrados.length) {
    listaClientes.innerHTML =
      '<p class="empty-state">No se encontraron clientes con esa búsqueda.</p>';

    return;
  }

  const paginas = Math.ceil(clientesFiltrados.length / CLIENTES_POR_PAGINA);
  paginaActual = Math.min(Math.max(paginaActual, 1), paginas);

  const inicio = (paginaActual - 1) * CLIENTES_POR_PAGINA;
  const clientesPagina = clientesFiltrados.slice(
    inicio,
    inicio + CLIENTES_POR_PAGINA
  );

  mostrarPaginacion(clientesFiltrados.length);

  listaClientes.innerHTML = clientesPagina.map(cliente => {
    const checked = clientesSeleccionados.has(String(cliente.id))
      ? 'checked'
      : '';

      const visita = visitasRuta.find(
      item => String(item.cliente_id) === String(cliente.id)
    );

    const visitado = visita?.estado === 'visitado';
    const orden = numeroOrden(cliente);
    const coordenadas = obtenerCoordenadasCliente(cliente);

    return `
      <label class="route-client">
        <input
          type="checkbox"
          data-cliente-id="${escapeHtml(cliente.id)}"
          ${checked}
          ${visitado || clientesRetenidos ? 'disabled' : ''}
        >

        <span class="route-client-info">

          <span class="route-client-name">
            ${escapeHtml(cliente.cliente || 'Cliente sin nombre')}
          </span>

          <span class="route-client-meta">
            Código: ${escapeHtml(cliente.codigo || '—')}
            ·
            ${escapeHtml(cliente.distrito || 'Sin distrito')}
          </span>

          <span class="order-chip ${orden !== null ? 'priority' : ''}">
            ${
              orden !== null
                ? `Prioridad: ${escapeHtml(cliente.por_orden)}`
                : 'Sin número de orden'
            }
          </span>

          ${
            visitado
              ? '<span class="visit-status">✓ Pedido entregado</span>'
              : '<span class="pending-status">Pendiente de entrega</span>'
          }

          ${
            !coordenadas
              ? '<span class="route-client-meta missing-location">Ubicación no interpretable automáticamente</span>'
              : ''
          }

        </span>
      </label>
    `;
  }).join('');
}

function obtenerSeleccionados() {
  return clientesAsignados.filter(cliente => {
    const visita = visitasRuta.find(
      item => String(item.cliente_id) === String(cliente.id)
    );

    return (
      clientesSeleccionados.has(String(cliente.id)) &&
      visita?.estado !== 'visitado'
    );
  });
}

function seleccionarTodos() {
  clientesAsignados.forEach(cliente => {
    const visita = visitasRuta.find(
      item => String(item.cliente_id) === String(cliente.id)
    );

    if (visita?.estado !== 'visitado') {
      clientesSeleccionados.add(String(cliente.id));
    }
  });

  renderizarClientes();
  actualizarContador();
  recordarRuta({ ruta: null });
}

function limpiarSeleccion() {
  clientesSeleccionados.clear();

  renderizarClientes();
  actualizarContador();
  recordarRuta({ ruta: null });
}


// ------------------------------------------------------------
// 8. UBICACIÓN GPS DEL CHOFER
// ------------------------------------------------------------

function obtenerUbicacionGPS() {
  return new Promise((resolve, reject) => {
    if (!navigator.geolocation) {
      reject(
        new Error('Este navegador no permite obtener la ubicación.')
      );
      return;
    }

    navigator.geolocation.getCurrentPosition(
      posicion => {
        resolve({
          lat: posicion.coords.latitude,
          lng: posicion.coords.longitude
        });
      },

      error => {
        if (error.code === 1) {
          reject(
            new Error('Debes permitir el acceso a tu ubicación.')
          );
        } else if (error.code === 2) {
          reject(
            new Error('No se pudo determinar tu ubicación actual.')
          );
        } else if (error.code === 3) {
          reject(
            new Error('Se agotó el tiempo de espera al obtener el GPS.')
          );
        } else {
          reject(
            new Error('No se pudo obtener el GPS.')
          );
        }
      },

      {
        enableHighAccuracy: true,
        timeout: 20000,
        maximumAge: 0
      }
    );
  });
}

async function asegurarUbicacion() {
  // Se solicita una ubicación actual cada vez que se genera
  // una ruta, evitando utilizar coordenadas antiguas.
  ubicacionChofer = await obtenerUbicacionGPS();

  return ubicacionChofer;
}


// ------------------------------------------------------------
// 9. VALIDACIÓN DE CLIENTES
// ------------------------------------------------------------


function validarPuntos(seleccionados) {
  const clientes = seleccionados.map(cliente => ({
    ...cliente,
    coordenadas: obtenerCoordenadasCliente(cliente)
  }));

  const sinUbicacion = clientes.filter(
    cliente => !cliente.coordenadas
  );

  if (sinUbicacion.length) {
    const nombres = sinUbicacion
      .map(cliente => cliente.cliente)
      .join(', ');

    throw new Error(
      `Hay ${sinUbicacion.length} cliente(s) sin coordenadas válidas: ${nombres}. Revisa sus ubicaciones.`
    );
  }

  return clientes;
}



// ------------------------------------------------------------
// 10. COMUNICACIÓN CON OSRM
// ------------------------------------------------------------

async function consultarOSRM(url) {
  const controlador = new AbortController();

  const temporizador = setTimeout(() => {
    controlador.abort();
  }, 25000);

  try {
    const respuesta = await fetch(url, {
      signal: controlador.signal
    });

    if (!respuesta.ok) {
      throw new Error(
        'El servicio de rutas no respondió correctamente.'
      );
    }

    const json = await respuesta.json();

    if (json.code !== 'Ok') {
      throw new Error(
        json.message || 'No se pudo calcular la ruta por carretera.'
      );
    }

    return json;

  } catch (error) {
    if (error.name === 'AbortError') {
      throw new Error(
        'El servicio de rutas tardó demasiado en responder.'
      );
    }

    throw error;

  } finally {
    clearTimeout(temporizador);
  }
}


// ------------------------------------------------------------
// 11. MATRIZ DE DISTANCIAS
// ------------------------------------------------------------

async function obtenerMatrizDistancias(puntos) {
  if (puntos.length < 2) {
    throw new Error('No hay suficientes puntos para calcular la ruta.');
  }

  const coordenadas = puntos
    .map(punto => `${punto.lng},${punto.lat}`)
    .join(';');

  const url =
    `https://router.project-osrm.org/table/v1/driving/${coordenadas}?annotations=distance`;

  const json = await consultarOSRM(url);

  if (!Array.isArray(json.distances)) {
    throw new Error(
      'No se pudo obtener la matriz de distancias.'
    );
  }

  if (json.distances.length !== puntos.length) {
    throw new Error(
      'La matriz de distancias recibida está incompleta.'
    );
  }

  return json.distances;
}

function distanciaSecuencia(indices, matriz) {
  let total = 0;

  for (let i = 0; i < indices.length - 1; i++) {
    const origen = indices[i];
    const destino = indices[i + 1];

    const distancia = matriz[origen]?.[destino];

    if (
      distancia === null ||
      distancia === undefined ||
      !Number.isFinite(distancia)
    ) {
      return Infinity;
    }

    total += distancia;
  }

  return total;
}


// ------------------------------------------------------------
// 12. ALGORITMO DE RUTA AUTOMÁTICA
// ------------------------------------------------------------

function rutaVecinoMasCercano(cantidadClientes, matriz) {
  const restantes = new Set();

  // El índice 0 de la matriz corresponde al GPS.
  // Los clientes comienzan en el índice 1.
  for (let i = 0; i < cantidadClientes; i++) {
    restantes.add(i);
  }

  const orden = [];
  let actual = 0;

  while (restantes.size > 0) {
    let mejorCliente = null;
    let menorDistancia = Infinity;

    for (const indiceCliente of restantes) {
      const indiceMatriz = indiceCliente + 1;
      const distancia = matriz[actual]?.[indiceMatriz];

      if (
        distancia !== null &&
        distancia !== undefined &&
        Number.isFinite(distancia) &&
        distancia < menorDistancia
      ) {
        menorDistancia = distancia;
        mejorCliente = indiceCliente;
      }
    }

    if (mejorCliente === null) {
      throw new Error(
        'No se encontró conexión por carretera entre algunos puntos.'
      );
    }

    orden.push(mejorCliente);

    restantes.delete(mejorCliente);
    actual = mejorCliente + 1;
  }

  return orden;
}

function calcularDistanciaOrden(orden, matriz) {
  const indices = [
    0,
    ...orden.map(indice => indice + 1)
  ];

  return distanciaSecuencia(indices, matriz);
}


// Mejora el recorrido inicial probando inversiones de segmentos.
// No modifica la matriz ni los clientes originales.
function optimizarDosOpt(ordenInicial, matriz) {
  let mejorOrden = [...ordenInicial];
  let mejorDistancia = calcularDistanciaOrden(mejorOrden, matriz);

  // Limitar las iteraciones evita cálculos excesivos
  // cuando existen muchos clientes.
  for (let intento = 0; intento < 2; intento++) {
    let huboMejora = false;

    for (let i = 0; i < mejorOrden.length - 1; i++) {
      for (let j = i + 1; j < mejorOrden.length; j++) {
        const candidato = [...mejorOrden];

        const segmentoInvertido = candidato
          .slice(i, j + 1)
          .reverse();

        candidato.splice(
          i,
          segmentoInvertido.length,
          ...segmentoInvertido
        );

        const distancia = calcularDistanciaOrden(
          candidato,
          matriz
        );

        if (distancia < mejorDistancia) {
          mejorOrden = candidato;
          mejorDistancia = distancia;
          huboMejora = true;
        }
      }
    }

    if (!huboMejora) break;
  }

  return {
    orden: mejorOrden,
    distancia: mejorDistancia
  };
}


// ------------------------------------------------------------
// 13. GEOMETRÍA REAL DE LA RUTA
// ------------------------------------------------------------

async function obtenerGeometriaRuta(origen, clientes) {
  const puntos = [
    origen,
    ...clientes.map(cliente => cliente.coordenadas)
  ];

  const coordenadas = puntos
    .map(punto => `${punto.lng},${punto.lat}`)
    .join(';');

  const url =
    `https://router.project-osrm.org/route/v1/driving/${coordenadas}?overview=full&geometries=geojson&steps=false`;

  try {
    const json = await consultarOSRM(url);

    return json.routes?.[0]?.geometry || null;

  } catch (error) {
    console.warn(
      'No se pudo obtener la geometría de la ruta:',
      error
    );

    // Se permite dibujar una línea de referencia
    // si falla la obtención de la geometría.
    return null;
  }
}


// ------------------------------------------------------------
// 14. DIBUJAR RUTA EN EL MAPA
// ------------------------------------------------------------

function dibujarRuta(clientes, coordenadasChofer, geometria = null) {
  inicializarMapa();
  limpiarMapa();

  const L = window.L;

  const puntos = [
    coordenadasChofer,
    ...clientes.map(cliente => cliente.coordenadas)
  ];

  const bounds = [];

  // Punto de partida.
  mostrarChofer(coordenadasChofer);

  bounds.push([
    coordenadasChofer.lat,
    coordenadasChofer.lng
  ]);

  // Marcadores numerados de clientes.
  clientes.forEach((cliente, indice) => {
    const coordenadas = [
      cliente.coordenadas.lat,
      cliente.coordenadas.lng
    ];

    const visitado = estaVisitado(cliente.id);

    const marcador = L.marker(coordenadas, {
      icon: crearIcono(
        visitado ? '✓' : indice + 1,
        visitado ? 'pin-visitado' : ''
      ),
      title: cliente.cliente
    })
      .addTo(mapa)
      .bindPopup(crearTarjetaCliente(cliente, indice + 1));

    marcadores.push(marcador);
    marcadoresClientes.set(String(cliente.id), marcador);
    bounds.push(coordenadas);
  });

  // Geometría de carretera o línea de referencia,
  // con un borde blanco para que destaque sobre las calles.
  const trazo = geometria
    ? estilo => L.geoJSON(geometria, { style: estilo })
    : estilo => L.polyline(
        puntos.map(punto => [punto.lat, punto.lng]),
        { ...estilo, dashArray: '8 8' }
      );

  capaRuta = L.featureGroup([
    trazo({ color: '#ffffff', weight: 9, opacity: 0.9 }),
    trazo({ color: '#176b45', weight: 5, opacity: 0.9 })
  ]).addTo(mapa);

  if (bounds.length === 1) {
    mapa.setView(bounds[0], 15);
  } else {
    mapa.fitBounds(bounds, {
      padding: [30, 30]
    });
  }
}


// ------------------------------------------------------------
// 15. MOSTRAR RESULTADOS
// ------------------------------------------------------------

function mostrarOrdenRuta(clientes) {
  $('orden-ruta').innerHTML = clientes.map((cliente, indice) => {
    const visitado = estaVisitado(cliente.id);

    return `
      <li class="${visitado ? 'visitado' : ''}" data-parada="${escapeHtml(cliente.id)}">
        <strong>
          ${indice + 1}. ${escapeHtml(cliente.cliente)}
        </strong>

        <small>
          ${escapeHtml(cliente.distrito || 'Sin distrito')}
          ·
          ${
            numeroOrden(cliente) !== null
              ? `Orden original: ${escapeHtml(cliente.por_orden)}`
              : 'Sin orden asignado'
          }
        </small>

        <div class="visit-actions">
          ${
            visitado
              ? '<span class="visit-status">✓ Visitado</span>'
              : `
                <button
                  type="button"
                  class="button button-light"
                  data-accion="ir"
                  data-cliente-id="${escapeHtml(cliente.id)}"
                >
                  Ir
                </button>

                <button
                  type="button"
                  class="button button-primary"
                  data-accion="visitado"
                  data-cliente-id="${escapeHtml(cliente.id)}"
                >
                  Visitado
                </button>
              `
          }
        </div>
      </li>
    `;
  }).join('');

  actualizarBotonGoogleMaps();
}

function mostrarResumen(clientes, metodo, metros = null) {
  let distancia = '—';

  if (metros !== null && Number.isFinite(metros)) {
    distancia = `${(metros / 1000).toFixed(1)} km`;
  }

  $('resumen-ruta').innerHTML = `
    <div>
      <strong>${clientes.length}</strong>
      <span>paradas</span>
    </div>

    <div>
      <strong>${distancia}</strong>
      <span>distancia estimada</span>
    </div>

    <div>
      <strong>${escapeHtml(metodo)}</strong>
      <span>modalidad</span>
    </div>
  `;

  $('resumen-ruta').classList.remove('hidden');
}

// ------------------------------------------------------------
// GOOGLE MAPS - RECORRIDO COMPLETO Y NAVEGACIÓN INDIVIDUAL
// ------------------------------------------------------------

// Google Maps limita las paradas por enlace: 3 intermedias en
// navegadores móviles y 9 en el resto. Por eso se abre por tramos.
function obtenerSiguienteTramo() {
  const esTactil = window.matchMedia('(pointer: coarse)').matches;
  const maximo = (esTactil ? 3 : 9) + 1; // intermedias + destino

  const pendientes = rutaGenerada
    .map((cliente, indice) => ({ cliente, numero: indice + 1 }))
    .filter(parada => !estaVisitado(parada.cliente.id));

  return {
    paradas: pendientes.slice(0, maximo),
    totalPendientes: pendientes.length
  };
}

function actualizarBotonGoogleMaps() {
  const btn = $('btn-google-maps');
  const { paradas, totalPendientes } = obtenerSiguienteTramo();

  btn.disabled = !paradas.length;

  if (!paradas.length) {
    btn.textContent = '✓ Recorrido completado';
  } else if (paradas.length === totalPendientes) {
    btn.textContent = `Navegar en Google Maps (${totalPendientes} paradas)`;
  } else {
    btn.textContent =
      `Navegar en Google Maps (próximas ${paradas.length} de ${totalPendientes})`;
  }
}

function abrirRecorridoGoogleMaps() {
  const { paradas } = obtenerSiguienteTramo();

  if (!paradas.length) {
    mostrarMensaje(
      estadoRuta,
      'No quedan paradas pendientes.',
      'error'
    );
    return;
  }

  const puntos = paradas.map(
    ({ cliente }) =>
      `${cliente.coordenadas.lat},${cliente.coordenadas.lng}`
  );

  // Sin "origin", Google Maps parte de la ubicación actual.
  const parametros = new URLSearchParams({
    api: '1',
    destination: puntos[puntos.length - 1],
    travelmode: 'driving'
  });

  if (puntos.length > 1) {
    parametros.set('waypoints', puntos.slice(0, -1).join('|'));
  }

  window.open(
    `https://www.google.com/maps/dir/?${parametros.toString()}`,
    '_blank',
    'noopener,noreferrer'
  );
}


async function navegarCliente(cliente) {
  try {
    if (!ubicacionChofer) {
      await asegurarUbicacion();
    }

    const destino =
      `${cliente.coordenadas.lat},${cliente.coordenadas.lng}`;

    const parametros = new URLSearchParams({
      api: '1',
      origin: `${ubicacionChofer.lat},${ubicacionChofer.lng}`,
      destination: destino,
      travelmode: 'driving'
    });

    window.open(
      `https://www.google.com/maps/dir/?${parametros.toString()}`,
      '_blank',
      'noopener,noreferrer'
    );

  } catch (error) {
    mostrarMensaje(
      estadoRuta,
      error.message,
      'error'
    );
  }
}

// ------------------------------------------------------------
// MARCAR CLIENTE COMO VISITADO
// ------------------------------------------------------------

async function marcarVisita(clienteId) {
  try {
    const chofer = $('filtro-chofer').value;
    const dia = $('filtro-dia').value;
    const semanaInicio = obtenerInicioSemanaPeru();

    const { data, error } = await db
      .from('visitas_ruta')
      .update({ estado: 'visitado' })
      .eq('cliente_id', clienteId)
      .eq('chofer', chofer)
      .eq('dia_semana', dia)
      .eq('semana_inicio', semanaInicio)
      .select('id');

    if (error) throw error;

    if (!data || !data.length) {
      throw new Error(
        'No se encontró el registro de visita para actualizar.'
      );
    }

    visitasRuta = visitasRuta.map(visita =>
      String(visita.cliente_id) === String(clienteId)
        ? { ...visita, estado: 'visitado' }
        : visita
    );

    clientesSeleccionados.delete(String(clienteId));
    recordarSeleccion();

    renderizarClientes();
    actualizarContador();
    mostrarOrdenRuta(rutaGenerada);
    actualizarMarcadores();

    mostrarMensaje(
      estadoRuta,
      'Cliente marcado como visitado correctamente.',
      'success'
    );

  } catch (error) {
    console.error('Error actualizando visita:', error);

    mostrarMensaje(
      estadoRuta,
      error.message || 'No se pudo actualizar la visita.',
      'error'
    );
  }
}


// ------------------------------------------------------------
// 16. GENERAR RUTA MANUAL
// ------------------------------------------------------------

async function generarRutaManual() {
  ocultarMensaje(estadoRuta);

  const seleccionados = obtenerSeleccionados();

  if (!seleccionados.length) {
    mostrarMensaje(
      estadoRuta,
      'Selecciona al menos un cliente.',
      'error'
    );
    return;
  }

  const btn = $('btn-ruta-manual');

  btn.disabled = true;

  try {
    mostrarMensaje(
      estadoRuta,
      'Obteniendo ubicación y preparando la ruta...',
      'info'
    );

    const origen = await asegurarUbicacion();

    const clientes = validarPuntos(seleccionados)
      .sort(compararOrdenManual);

    const geometria = await obtenerGeometriaRuta(
      origen,
      clientes
    );

    // Guardar las visitas antes de mostrar el resultado.
    await guardarVisitasRuta(clientes);

    rutaGenerada = [...clientes];

    dibujarRuta(clientes, origen, geometria);

    mostrarOrdenRuta(clientes);

    $('btn-google-maps').classList.remove('hidden');
    mostrarResumen(clientes, 'Manual');

    recordarSeleccion();
    recordarRuta({
      ruta: {
        ids: clientes.map(c => String(c.id)),
        origen,
        geometria,
        metodo: 'Manual',
        metros: null
      }
    });

    mostrarMensaje(
      estadoRuta,
      'Ruta manual generada. Se conservó el orden ascendente de los clientes numerados.',
      'success'
    );

  } catch (error) {
    console.error('Error al generar ruta manual:', error);

    mostrarMensaje(
      estadoRuta,
      error.message || 'No se pudo generar la ruta manual.',
      'error'
    );

  } finally {
    btn.disabled = false;
  }
}


// ------------------------------------------------------------
// 17. GENERAR RUTA AUTOMÁTICA
// ------------------------------------------------------------

async function generarRutaAutomatica() {
  ocultarMensaje(estadoRuta);

  const seleccionados = obtenerSeleccionados();

  if (!seleccionados.length) {
    mostrarMensaje(
      estadoRuta,
      'Selecciona al menos un cliente.',
      'error'
    );
    return;
  }

  const btn = $('btn-ruta-auto');

  btn.disabled = true;
  btn.textContent = 'Calculando ruta...';

  try {
    mostrarMensaje(
      estadoRuta,
      'Calculando distancias por carretera...',
      'info'
    );

    const origen = await asegurarUbicacion();

    const clientes = validarPuntos(seleccionados);

    const matriz = await obtenerMatrizDistancias([
      origen,
      ...clientes.map(cliente => cliente.coordenadas)
    ]);

    // --------------------------------------------------------
    // RUTA BASE: RESPETA EL ORDEN MANUAL
    // --------------------------------------------------------

    const base = [...clientes].sort(compararOrdenManual);

    const indicePorId = new Map(
      clientes.map((cliente, indice) => [
        cliente.id,
        indice
      ])
    );

    const baseIndices = base.map(cliente =>
      indicePorId.get(cliente.id)
    );

    const distanciaBase = calcularDistanciaOrden(
      baseIndices,
      matriz
    );

    // --------------------------------------------------------
    // CANDIDATO: VECINO MÁS CERCANO
    // --------------------------------------------------------

    let candidatoIndices = rutaVecinoMasCercano(
      clientes.length,
      matriz
    );

    // Se mejora el candidato mediante 2-opt.
    const candidatoOptimizado = optimizarDosOpt(
      candidatoIndices,
      matriz
    );

    candidatoIndices = candidatoOptimizado.orden;

    const distanciaCandidato = candidatoOptimizado.distancia;

    const candidato = candidatoIndices.map(indice =>
      clientes[indice]
    );

    // --------------------------------------------------------
    // DECISIÓN: CONSERVAR PRIORIDAD O REORDENAR
    // --------------------------------------------------------

    let mejora = 0;

    if (
      !Number.isFinite(distanciaBase) &&
      Number.isFinite(distanciaCandidato)
    ) {
      mejora = 1;

    } else if (
      Number.isFinite(distanciaBase) &&
      distanciaBase > 0 &&
      Number.isFinite(distanciaCandidato)
    ) {
      mejora =
        (distanciaBase - distanciaCandidato) / distanciaBase;
    }

    // Se mantiene el criterio de mejora mínima del 15%.
    const usarCandidato =
      Number.isFinite(distanciaCandidato) &&
      (
        !Number.isFinite(distanciaBase) ||
        mejora >= 0.15
      );

    const resultado = usarCandidato
      ? candidato
      : base;

    const distanciaFinal = usarCandidato
      ? distanciaCandidato
      : distanciaBase;

    if (!Number.isFinite(distanciaFinal)) {
      throw new Error(
        'No se pudo encontrar un recorrido válido entre todos los clientes.'
      );
    }

    // --------------------------------------------------------
    // MOSTRAR RESULTADO
    // --------------------------------------------------------

    const geometria = await obtenerGeometriaRuta(
      origen,
      resultado
    );

    // Guardar las visitas respetando el resultado calculado.
    await guardarVisitasRuta(resultado);

    rutaGenerada = [...resultado];

    dibujarRuta(resultado, origen, geometria);

    mostrarOrdenRuta(resultado);

    $('btn-google-maps').classList.remove('hidden');

    const metodo = usarCandidato
      ? 'Automático optimizado'
      : 'Automático (prioridad por orden)';

    mostrarResumen(resultado, metodo, distanciaFinal);

    recordarSeleccion();
    recordarRuta({
      ruta: {
        ids: resultado.map(c => String(c.id)),
        origen,
        geometria,
        metodo,
        metros: distanciaFinal
      }
    });

    if (usarCandidato) {
      mostrarMensaje(
        estadoRuta,
        `Se encontró un recorrido aproximadamente ${(mejora * 100).toFixed(0)}% más corto. Se ajustó el orden para reducir la distancia.`,
        'success'
      );

    } else {
      mostrarMensaje(
        estadoRuta,
        'Se conservó el orden que asignaste: el cálculo no encontró una mejora suficiente para justificar cambios.',
        'success'
      );
    }

  } catch (error) {
    console.error('Error al generar ruta automática:', error);

    mostrarMensaje(
      estadoRuta,
      error.message || 'No se pudo calcular la ruta automática.',
      'error'
    );

  } finally {
    btn.disabled = false;
    btn.innerHTML =
      '<span aria-hidden="true">⟳</span> Recalcular automáticamente';
  }
}


// ------------------------------------------------------------
// 18. AUTENTICACIÓN
// ------------------------------------------------------------

async function iniciarSesion() {
  ocultarMensaje(loginError);

  const email = $('login-email').value.trim();
  const password = $('login-password').value;

  if (!email || !password) {
    mostrarMensaje(
      loginError,
      'Ingresa tu correo y contraseña.',
      'error'
    );
    return;
  }

  try {
    const { error } = await db.auth.signInWithPassword({
      email,
      password
    });

    if (error) throw error;

  } catch (error) {
    mostrarMensaje(
      loginError,
      error.message || 'No se pudo iniciar sesión.',
      'error'
    );
  }
}

function actualizarInterfazSesion(session) {
  const autenticado = Boolean(session);

  loginPanel.classList.toggle('hidden', autenticado);
  appPanel.classList.toggle('hidden', !autenticado);

  btnCerrarSesion.classList.toggle('hidden', !autenticado);

  if (autenticado) {
    setTimeout(() => {
      try {
        inicializarMapa();
        mapa?.invalidateSize();
      } catch (error) {
        console.error('Error al inicializar el mapa:', error);
      }

      restaurarClientesRetenidos();
    }, 150);

  } else {
    sesionRestaurada = false;
    claveRutaActual = null;
    clientesRetenidos = false;
    actualizarBotonRetener();
    clientesAsignados = [];
    clientesSeleccionados.clear();
    ubicacionChofer = null;

    actualizarContador();
    limpiarVistaRuta();
  }
}

async function cargarSesionInicial() {
  try {
    const { data, error } = await db.auth.getSession();

    if (error) throw error;

    actualizarInterfazSesion(data.session);

  } catch (error) {
    console.error('Error al comprobar sesión:', error);

    mostrarMensaje(
      loginError,
      'No se pudo comprobar la sesión. Recarga la página.',
      'error'
    );
  }
}

async function cerrarSesion() {
  try {
    const { error } = await db.auth.signOut();

    if (error) throw error;

  } catch (error) {
    console.error('Error al cerrar sesión:', error);

    mostrarMensaje(
      estadoRuta,
      'No se pudo cerrar la sesión.',
      'error'
    );
  }
}


// ------------------------------------------------------------
// 19. EVENTOS
// ------------------------------------------------------------

function registrarEventos() {

  // Inicio de sesión.
  $('form-login').addEventListener('submit', async evento => {
    evento.preventDefault();
    await iniciarSesion();
  });

  // Cerrar sesión.
  btnCerrarSesion.addEventListener('click', cerrarSesion);

  // Cargar clientes.
  $('btn-cargar-clientes').addEventListener(
    'click',
    cargarClientes
  );

  // Retener o soltar la selección.
  $('btn-retener').addEventListener('click', alternarRetencion);

  // Seleccionar todos.
  $('btn-seleccionar-todos').addEventListener(
    'click',
    seleccionarTodos
  );

  // Limpiar selección.
  $('btn-limpiar-seleccion').addEventListener(
    'click',
    limpiarSeleccion
  );

  // Buscador de clientes.
  $('buscador-clientes').addEventListener('input', () => {
    paginaActual = 1;
    renderizarClientes();
  });

  // Selección individual mediante delegación de eventos.
  listaClientes.addEventListener('change', evento => {
    const input = evento.target;

    if (
      !input.matches('input[type="checkbox"][data-cliente-id]')
    ) {
      return;
    }

    const id = input.dataset.clienteId;

    if (input.checked) {
      clientesSeleccionados.add(id);
    } else {
      clientesSeleccionados.delete(id);
    }

    actualizarContador();
    recordarRuta({ ruta: null });
  });

  // Obtener ubicación GPS.
  $('btn-ubicacion').addEventListener('click', async evento => {
    const btn = evento.currentTarget;

    btn.disabled = true;

    try {
      mostrarMensaje(
        estadoRuta,
        'Obteniendo ubicación actual...',
        'info'
      );

      ubicacionChofer = await obtenerUbicacionGPS();

      inicializarMapa();
      mostrarChofer(ubicacionChofer);

      mapa.setView([
        ubicacionChofer.lat,
        ubicacionChofer.lng
      ], 15);

      mostrarMensaje(
        estadoRuta,
        'Ubicación GPS actualizada.',
        'success'
      );

    } catch (error) {
      mostrarMensaje(
        estadoRuta,
        error.message,
        'error'
      );

    } finally {
      btn.disabled = false;
    }
  });

  // Generar rutas.
  $('btn-ruta-manual').addEventListener(
    'click',
    generarRutaManual
  );

  $('btn-ruta-auto').addEventListener(
    'click',
    generarRutaAutomatica
  );
  
  // Abrir recorrido completo en Google Maps.
$('btn-google-maps').addEventListener(
  'click',
  abrirRecorridoGoogleMaps
);

// Navegación y seguimiento individual de clientes.
$('orden-ruta').addEventListener('click', async evento => {
  const boton = evento.target.closest('button[data-accion]');

  if (!boton) {
    // Tocar una parada de la lista la muestra en el mapa.
    const parada = evento.target.closest('li[data-parada]');
    if (parada) enfocarCliente(parada.dataset.parada);
    return;
  }

  const clienteId = boton.dataset.clienteId;
  const accion = boton.dataset.accion;

  const cliente = rutaGenerada.find(
    item => String(item.id) === String(clienteId)
  );

  if (!cliente) return;

  if (accion === 'ir') {
    await navegarCliente(cliente);
  }

  if (accion === 'visitado') {
    boton.disabled = true;
    await marcarVisita(clienteId);
    boton.disabled = false;
  }
});
}


// ------------------------------------------------------------
// 20. INICIALIZACIÓN DEL MÓDULO
// ------------------------------------------------------------

if (!db) {
  mostrarMensaje(
    loginError,
    'No se pudo inicializar Supabase. Verifica que la librería esté cargada.',
    'error'
  );

} else {
  registrarEventos();

  // Los filtros siempre empiezan vacíos.
  $('filtro-chofer').value = '';
  $('filtro-dia').value = '';

  // Escuchar cambios de autenticación.
  db.auth.onAuthStateChange((_evento, session) => {
    actualizarInterfazSesion(session);
  });

  // Comprobar sesión al cargar la página.
  cargarSesionInicial();
}