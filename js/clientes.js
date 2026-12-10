// Configuración del proyecto Supabase ARTIKA.
// La publishable key está diseñada para usarse en el navegador.
// La seguridad de los datos depende de RLS y de las políticas de la base de datos.
const SUPABASE_URL = 'https://luspuomcgephgxdgoajj.supabase.co';
const SUPABASE_PUBLISHABLE_KEY = 'sb_publishable_M-3h0OB1Fb7QyI-pACO7Bg__U0DtrcW';

const db = window.supabase.createClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY);

const $ = id => document.getElementById(id);
const campos = ['codigo', 'dni_ruc', 'cliente', 'distrito', 'vendedor',
                'ubicacion', 'referencia', 'por_orden', 'dia_semana', 'chofer'];

let paginaActual = 1;
const CLIENTES_POR_PAGINA = 25;
let ultimaBusqueda = '';
let clientes = [];
let filasExcel = [];

function mostrarMensaje(id, mensaje, tipo = 'success') {
    const el = $(id);
    el.textContent = mensaje;
    el.className = `message ${tipo}`;
    el.classList.remove('hidden');
}
function ocultarMensaje(id) {
    $(id).textContent = '';
    $(id).classList.add('hidden');
}
function normalizarEncabezado(valor) {
    return String(valor ?? '').trim().toUpperCase()
        .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
        .replace(/[^A-Z0-9]/g, '');
}
function texto(valor) {
    if (valor === null || valor === undefined) return '';
    return String(valor).trim();
}
function mostrarPanelAutenticado(autenticado) {
    $('login-panel').classList.toggle('hidden', autenticado);
    $('app-panel').classList.toggle('hidden', !autenticado);
    $('btn-cerrar-sesion').classList.toggle('hidden', !autenticado);
}
function escaparHTML(valor) {
    return String(valor ?? '').replace(/[&<>"']/g, c => ({
        '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
    })[c]);
}


async function cargarClientes() {
    $('tabla-clientes').innerHTML =
        '<tr><td colspan="11" class="empty-cell">Cargando clientes...</td></tr>';

    try {
        const tamanoPagina = 1000;
        const todos = [];

        for (let desde = 0; ; desde += tamanoPagina) {
            const { data, error } = await db
                .from('clientes')
                .select('*')
                .order('codigo', { ascending: true })
                .range(desde, desde + tamanoPagina - 1);

            if (error) throw error;

            const pagina = data || [];
            todos.push(...pagina);

            if (pagina.length < tamanoPagina) break;
        }

        clientes = todos;

        $('total-clientes').textContent = clientes.length;

        renderizarClientes();

    } catch (error) {
        $('tabla-clientes').innerHTML =
            '<tr><td colspan="11" class="empty-cell">No se pudieron cargar los clientes.</td></tr>';

        mostrarMensaje('list-message', error.message, 'error');
    }
}


function renderizarClientes() {
    const q = $('buscar-cliente').value.trim().toLocaleLowerCase('es');

    // Si cambia la búsqueda, regresar a la primera página.
    if (q !== ultimaBusqueda) {
        paginaActual = 1;
        ultimaBusqueda = q;
    }

    const filtrados = clientes.filter(c =>
        [c.codigo, c.dni_ruc, c.cliente, c.distrito, c.vendedor]
            .some(v => texto(v).toLocaleLowerCase('es').includes(q))
    );

    const totalPaginas = Math.max(
        1,
        Math.ceil(filtrados.length / CLIENTES_POR_PAGINA)
    );

    if (paginaActual > totalPaginas) {
        paginaActual = totalPaginas;
    }

    const inicio = (paginaActual - 1) * CLIENTES_POR_PAGINA;
    const fin = inicio + CLIENTES_POR_PAGINA;

    const clientesPagina = filtrados.slice(inicio, fin);

    if (!filtrados.length) {
        $('tabla-clientes').innerHTML = `
            <tr>
                <td colspan="11" class="empty-cell">
                    ${q ? 'No se encontraron coincidencias.' : 'Todavía no hay clientes registrados.'}
                </td>
            </tr>
        `;
    } else {
        $('tabla-clientes').innerHTML = clientesPagina.map(c => {
            const ubicacion = texto(c.ubicacion);

            const link = /^https?:\/\//i.test(ubicacion)
                ? `<a href="${escaparHTML(ubicacion)}" target="_blank" rel="noopener" title="Abrir ubicación en Google Maps">
                    <img src="img/maps.png" alt="Maps" class="maps-icon">
                </a>`
                : '—';

            return `<tr>
                <td>${escaparHTML(c.codigo)}</td>
                <td>${escaparHTML(c.dni_ruc || '—')}</td>
                <td><strong>${escaparHTML(c.cliente)}</strong></td>
                <td>${escaparHTML(c.distrito || '—')}</td>
                <td>${escaparHTML(c.vendedor || '—')}</td>
                <td>${link}</td>
                <td>${escaparHTML(c.referencia || '—')}</td>
                <td>${escaparHTML(c.por_orden || '—')}</td>
                <td>${escaparHTML(c.dia_semana || '—')}</td>
                <td>${escaparHTML(c.chofer || '—')}</td>
                <td>
                    <div class="actions">
                        <button class="action-edit icon-button" type="button" data-edit="${c.id}" title="Editar cliente">
                            <img src="img/editar.png" alt="Editar">
                        </button>

                        <button class="button-danger icon-button" type="button" data-delete="${c.id}" title="Eliminar cliente">
                            <img src="img/borrar.png" alt="Eliminar">
                        </button>
                    </div>
                </td>
            </tr>`;
        }).join('');
    }

    // Dibujar controles de paginación.
    const paginacion = $('paginacion-clientes');

    if (paginacion) {
        paginacion.innerHTML = `
            <button
                type="button"
                class="button button-light"
                onclick="cambiarPagina(${paginaActual - 1})"
                ${paginaActual === 1 ? 'disabled' : ''}
            >
                Anterior
            </button>

            <span class="pagination-info">
                Página ${paginaActual} de ${totalPaginas}
                · ${filtrados.length} clientes
            </span>

            <button
                type="button"
                class="button button-light"
                onclick="cambiarPagina(${paginaActual + 1})"
                ${paginaActual === totalPaginas ? 'disabled' : ''}
            >
                Siguiente
            </button>
        `;
    }
}

function cambiarPagina(pagina) {
    const totalPaginas = Math.max(
        1,
        Math.ceil(
            clientes.filter(c => {
                const q = $('buscar-cliente').value.trim().toLocaleLowerCase('es');

                return [c.codigo, c.dni_ruc, c.cliente, c.distrito, c.vendedor]
                    .some(v => texto(v).toLocaleLowerCase('es').includes(q));
            }).length / CLIENTES_POR_PAGINA
        )
    );

    if (pagina < 1 || pagina > totalPaginas) return;

    paginaActual = pagina;
    renderizarClientes();
}

function limpiarFormulario() {
    $('form-cliente').reset();
    $('cliente-id').value = '';
    $('form-title').textContent = 'Registrar cliente';
    $('btn-guardar').textContent = 'Guardar cliente';
    $('btn-cancelar-edicion').classList.add('hidden');
    ocultarMensaje('form-message');
}
function cargarEnFormulario(c) {
    $('cliente-id').value = c.id;

    campos.forEach(k => {
        if (k === 'vendedor') {
            const select = $('vendedor');
            const valor = c[k] ?? '';

            // Conservar vendedores antiguos que no estén en las opciones.
            if (valor && !Array.from(select.options).some(o => o.value === valor)) {
                const opcion = document.createElement('option');
                opcion.value = valor;
                opcion.textContent = valor;
                select.appendChild(opcion);
            }

            select.value = valor;
        } else {
            $(k).value = c[k] ?? '';
        }
    });

    $('form-title').textContent = 'Editar cliente';
    $('btn-guardar').textContent = 'Guardar cambios';
    $('btn-cancelar-edicion').classList.remove('hidden');

    $('form-title').scrollIntoView({
        behavior: 'smooth',
        block: 'center'
    });
}

$('form-login').addEventListener('submit', async e => {
    e.preventDefault();
    ocultarMensaje('login-error');
    const { error } = await db.auth.signInWithPassword({
        email: $('login-email').value.trim(),
        password: $('login-password').value
    });
    if (error) {
        mostrarMensaje('login-error', 'No se pudo iniciar sesión. Verifica tu correo y contraseña.', 'error');
        console.error(error);
        return;
    }
    mostrarPanelAutenticado(true);
    await cargarClientes();
});
$('btn-cerrar-sesion').addEventListener('click', async () => {
    await db.auth.signOut();
    mostrarPanelAutenticado(false);
});
db.auth.onAuthStateChange((_event, session) => {
    if (!session) mostrarPanelAutenticado(false);
});

$('form-cliente').addEventListener('submit', async e => {
    e.preventDefault();
    ocultarMensaje('form-message');

    const id = $('cliente-id').value;
    const codigoActual = $('codigo').value;
    const registro = {};

    campos.forEach(k => registro[k] = $(k).value.trim());

    // El código nunca se modifica manualmente.
    delete registro.codigo;

    registro.cliente = registro.cliente.toUpperCase();

    const boton = $('btn-guardar');
    boton.disabled = true;

    try {
        let resultado;
        let codigoGenerado = codigoActual;

        if (id) {
            // Actualizar sin modificar el código.
            resultado = await db
                .from('clientes')
                .update(registro)
                .eq('id', id);

        } else {
            // Supabase genera automáticamente el código.
            resultado = await db
                .from('clientes')
                .insert(registro)
                .select('codigo')
                .single();

            if (!resultado.error) {
                codigoGenerado = resultado.data.codigo;
            }
        }

        if (resultado.error) {
            throw resultado.error;
        }

        limpiarFormulario();

        $('buscar-cliente').value = '';

        mostrarMensaje(
            'form-message',
            id
                ? `Cliente ${codigoActual} actualizado correctamente en Supabase.`
                : `Cliente ${codigoGenerado} registrado correctamente en Supabase.`
        );

        await cargarClientes();

    } catch (error) {
        mostrarMensaje(
            'form-message',
            error.code === '23505'
                ? 'Ya existe un cliente con ese código.'
                : `No se pudo guardar: ${error.message}`,
            'error'
        );

    } finally {
        boton.disabled = false;
    }
});
$('btn-cancelar-edicion').addEventListener('click', limpiarFormulario);
$('buscar-cliente').addEventListener('input', renderizarClientes);

$('tabla-clientes').addEventListener('click', async e => {
    const editButton = e.target.closest('[data-edit]');
    const deleteButton = e.target.closest('[data-delete]');

    const editId = editButton?.dataset.edit;
    const deleteId = deleteButton?.dataset.delete;
    if (editId) {
        const c = clientes.find(x => x.id === editId);
        if (c) cargarEnFormulario(c);
    }
    if (deleteId) {
        const c = clientes.find(x => x.id === deleteId);
        if (!c || !confirm(`¿Eliminar al cliente ${c.cliente} (${c.codigo})?`)) return;
        const { error } = await db.from('clientes').delete().eq('id', deleteId);
        if (error) mostrarMensaje('list-message', `No se pudo eliminar: ${error.message}`, 'error');
        else {
            mostrarMensaje('list-message', 'Cliente eliminado.');
            await cargarClientes();
        }
    }
});

$('archivo-excel').addEventListener('change', async e => {
    ocultarMensaje('import-message');
    $('preview-importacion').classList.add('hidden');
    filasExcel = [];
    const archivo = e.target.files[0];
    $('nombre-archivo').textContent = archivo ? archivo.name : 'Ningún archivo seleccionado';
    $('btn-importar').disabled = true;
    if (!archivo) return;

    try {
        const buffer = await archivo.arrayBuffer();
        const libro = XLSX.read(buffer, { type: 'array', cellDates: false });
        const hoja = libro.Sheets[libro.SheetNames[0]];
        const datos = XLSX.utils.sheet_to_json(hoja, { defval: '', raw: false });
        if (!datos.length) throw new Error('El archivo no contiene filas de datos.');

        const equivalencias = {
            CODIGO: 'codigo', DNIRUC: 'dni_ruc', CLIENTE: 'cliente',
            DISTRITO: 'distrito', VENDEDOR: 'vendedor', UBICACION: 'ubicacion',
            REFERENCIA: 'referencia', PORORDEN: 'por_orden',
            'DIADELA SEMANA': 'dia_semana', DIADELASEMANA: 'dia_semana',
            CHOFER: 'chofer'
        };
        filasExcel = datos.map(fila => {
            const registro = {};
            Object.entries(fila).forEach(([encabezado, valor]) => {
                const destino = equivalencias[normalizarEncabezado(encabezado)];
                if (destino) registro[destino] = texto(valor);
            });
            if (registro.codigo) registro.codigo = registro.codigo.toUpperCase();
            if (registro.cliente) registro.cliente = registro.cliente.toUpperCase();
            return registro;
        }).filter(r => r.codigo && r.cliente);

        const omitidas = datos.length - filasExcel.length;
        if (!filasExcel.length) throw new Error('No se encontraron filas válidas. Revisa que la primera fila tenga los encabezados CODIGO y CLIENTE.');
        const codigos = new Set();
        const unicas = [];
        let duplicadosArchivo = 0;
        filasExcel.forEach(r => {
            if (codigos.has(r.codigo)) duplicadosArchivo++;
            else { codigos.add(r.codigo); unicas.push(r); }
        });
        filasExcel = unicas;
        $('preview-importacion').textContent =
            `Se encontraron ${filasExcel.length} clientes válidos. ${omitidas} filas sin código o cliente serán omitidas. ${duplicadosArchivo} códigos repetidos dentro del Excel serán omitidos.`;
        $('preview-importacion').classList.remove('hidden');
        $('btn-importar').disabled = false;
    } catch (error) {
        mostrarMensaje('import-message', `No se pudo leer el Excel: ${error.message}`, 'error');
    }
});

$('btn-importar').addEventListener('click', async () => {
    if (!filasExcel.length) return;
    const boton = $('btn-importar');
    boton.disabled = true;
    boton.textContent = 'Importando...';
    ocultarMensaje('import-message');
    try {
        // ignoreDuplicates evita reemplazar registros que ya existen con el mismo código.
        const { error } = await db.from('clientes').upsert(filasExcel, {
            onConflict: 'codigo',
            ignoreDuplicates: true
        });
        if (error) throw error;
        mostrarMensaje('import-message', `Importación finalizada. Se procesaron ${filasExcel.length} filas; los códigos que ya existían fueron conservados sin cambios.`);
        filasExcel = [];
        $('archivo-excel').value = '';
        $('nombre-archivo').textContent = 'Ningún archivo seleccionado';
        $('preview-importacion').classList.add('hidden');
        await cargarClientes();
    } catch (error) {
        mostrarMensaje('import-message', `Error al importar: ${error.message}`, 'error');
    } finally {
        boton.disabled = false;
        boton.textContent = 'Importar clientes';
    }
});

$('btn-reparto').addEventListener('click', () => {
    $('submenu-reparto').classList.toggle('open');
    $('btn-reparto').classList.toggle('open');
});

(async function iniciar() {
    if (!window.supabase || !window.XLSX) {
        mostrarMensaje('login-error', 'No se pudieron cargar las bibliotecas. Revisa tu conexión a Internet.', 'error');
        return;
    }
    const { data: { session } } = await db.auth.getSession();
    mostrarPanelAutenticado(!!session);
    if (session) await cargarClientes();
})();


$('btn-mi-ubicacion').addEventListener('click', () => {

    const boton = $('btn-mi-ubicacion');
    const icono = '<img src="img/maps.png" alt="">';

    if (!navigator.geolocation) {
        alert('Tu navegador no permite obtener la ubicación.');
        return;
    }

    boton.disabled = true;

    navigator.geolocation.getCurrentPosition(
        posicion => {

            const latitud = posicion.coords.latitude.toFixed(6);
            const longitud = posicion.coords.longitude.toFixed(6);

            const enlace = `https://maps.google.com/?q=${latitud},${longitud}`;

            $('ubicacion').value = enlace;

            boton.disabled = false;

            mostrarMensaje(
                'form-message',
                'Ubicación obtenida correctamente.'
            );
        },
        error => {

            boton.disabled = false;

            alert(
                'No se pudo obtener tu ubicación. Verifica los permisos del navegador.'
            );

        },
        {
            enableHighAccuracy: true,
            timeout: 15000,
            maximumAge: 0
        }
    );
});


// Desactivar sugerencias y autocompletado del navegador.
document.querySelectorAll('form').forEach(form => {
    form.setAttribute('autocomplete', 'off');
});

document.querySelectorAll('input, textarea, select').forEach(campo => {
    if (campo.type === 'password') {
        campo.setAttribute('autocomplete', 'new-password');
    } else {
        campo.setAttribute('autocomplete', 'off');
    }
});