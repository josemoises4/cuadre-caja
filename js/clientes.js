// Configuración del proyecto Supabase ARTIKA.
// La publishable key está diseñada para usarse en el navegador.
// La seguridad de los datos depende de RLS y de las políticas de la base de datos.
const SUPABASE_URL = 'https://luspuomcgephgxdgoajj.supabase.co';
const SUPABASE_PUBLISHABLE_KEY = 'sb_publishable_M-3h0OB1Fb7QyI-pACO7Bg__U0DtrcW';

const db = window.supabase.createClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY);

const $ = id => document.getElementById(id);
const campos = ['codigo', 'dni_ruc', 'cliente', 'distrito', 'vendedor',
                'ubicacion', 'referencia', 'por_orden', 'dia_semana', 'chofer'];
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
    $('tabla-clientes').innerHTML = '<tr><td colspan="11" class="empty-cell">Cargando clientes...</td></tr>';
    const { data, error } = await db.from('clientes')
        .select('*')
        .order('cliente', { ascending: true })
        .limit(5000);

    if (error) {
        $('tabla-clientes').innerHTML = '<tr><td colspan="11" class="empty-cell">No se pudieron cargar los clientes.</td></tr>';
        mostrarMensaje('list-message', error.message, 'error');
        return;
    }

    clientes = data || [];
    $('total-clientes').textContent = clientes.length;
    renderizarClientes();
}
function renderizarClientes() {
    const q = $('buscar-cliente').value.trim().toLocaleLowerCase('es');
    const filtrados = clientes.filter(c =>
        [c.codigo, c.dni_ruc, c.cliente, c.distrito, c.vendedor]
            .some(v => texto(v).toLocaleLowerCase('es').includes(q))
    );

    if (!filtrados.length) {
        $('tabla-clientes').innerHTML = `<tr><td colspan="11" class="empty-cell">${q ? 'No se encontraron coincidencias.' : 'Todavía no hay clientes registrados.'}</td></tr>`;
        return;
    }

    $('tabla-clientes').innerHTML = filtrados.map(c => {
        const ubicacion = texto(c.ubicacion);
        const link = /^https?:\/\//i.test(ubicacion)
            ? `<a href="${escaparHTML(ubicacion)}" target="_blank" rel="noopener">Ver mapa</a>` : '—';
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
            <td><div class="actions">
                <button class="action-edit" type="button" data-edit="${c.id}">Editar</button>
                <button class="button-danger" type="button" data-delete="${c.id}">Eliminar</button>
            </div></td>
        </tr>`;
    }).join('');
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
    campos.forEach(k => $(k).value = c[k] ?? '');
    $('form-title').textContent = 'Editar cliente';
    $('btn-guardar').textContent = 'Guardar cambios';
    $('btn-cancelar-edicion').classList.remove('hidden');
    $('form-title').scrollIntoView({ behavior: 'smooth', block: 'center' });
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
    const registro = {};
    campos.forEach(k => registro[k] = $(k).value.trim());
    registro.codigo = registro.codigo.toUpperCase();
    registro.cliente = registro.cliente.toUpperCase();

    const boton = $('btn-guardar');
    boton.disabled = true;
    try {
        let resultado;
        if (id) {
            resultado = await db.from('clientes').update(registro).eq('id', id);
        } else {
            resultado = await db.from('clientes').insert(registro);
        }
        if (resultado.error) throw resultado.error;
        mostrarMensaje('form-message', id ? 'Cliente actualizado.' : 'Cliente registrado.');
        limpiarFormulario();
        await cargarClientes();
    } catch (error) {
        mostrarMensaje('form-message', error.code === '23505'
            ? 'Ya existe un cliente con ese código.' : `No se pudo guardar: ${error.message}`, 'error');
    } finally {
        boton.disabled = false;
    }
});
$('btn-cancelar-edicion').addEventListener('click', limpiarFormulario);
$('buscar-cliente').addEventListener('input', renderizarClientes);

$('tabla-clientes').addEventListener('click', async e => {
    const editId = e.target.dataset.edit;
    const deleteId = e.target.dataset.delete;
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
