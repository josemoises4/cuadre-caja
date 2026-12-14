// Configuración de Supabase ARTIKA.
const SUPABASE_URL = 'https://luspuomcgephgxdgoajj.supabase.co';
const SUPABASE_PUBLISHABLE_KEY = 'sb_publishable_M-3h0OB1Fb7QyI-pACO7Bg__U0DtrcW';

const db = window.supabase?.createClient(
    SUPABASE_URL,
    SUPABASE_PUBLISHABLE_KEY
);

import { crearModuloListado } from './clientes-listado.js';
import { inicializarModuloExcel } from './clientes-excel.js';
import { inicializarModuloUbicacion } from './clientes-ubicacion.js';

const $ = id => document.getElementById(id);

const campos = [
    'codigo',
    'dni_ruc',
    'cliente',
    'distrito',
    'vendedor',
    'ubicacion',
    'referencia',
    'por_orden',
    'dia_semana',
    'chofer'
];

function mostrarMensaje(id, mensaje, tipo = 'success') {
    const elemento = $(id);

    elemento.textContent = mensaje;
    elemento.className = `message ${tipo}`;
    elemento.classList.remove('hidden');
}

function ocultarMensaje(id) {
    $(id).textContent = '';
    $(id).classList.add('hidden');
}

function texto(valor) {
    return String(valor ?? '').trim();
}

function normalizarEncabezado(valor) {
    return texto(valor)
        .toUpperCase()
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .replace(/[^A-Z0-9]/g, '');
}

function escaparHTML(valor) {
    return String(valor ?? '').replace(/[&<>"']/g, caracter => ({
        '&': '&amp;',
        '<': '&lt;',
        '>': '&gt;',
        '"': '&quot;',
        "'": '&#39;'
    })[caracter]);
}

function mostrarPanelAutenticado(autenticado) {
    $('login-panel').classList.toggle('hidden', autenticado);
    $('app-panel').classList.toggle('hidden', !autenticado);
    $('btn-cerrar-sesion').classList.toggle('hidden', !autenticado);
}

// Inicializar módulos.
const listado = crearModuloListado({
    db,
    $,
    mostrarMensaje,
    texto,
    escaparHTML
});

inicializarModuloExcel({
    db,
    $,
    mostrarMensaje,
    ocultarMensaje,
    normalizarEncabezado,
    texto,
    cargarClientes: listado.cargarClientes
});

inicializarModuloUbicacion({
    $,
    mostrarMensaje
});

// Autenticación.
$('form-login').addEventListener('submit', async evento => {
    evento.preventDefault();
    ocultarMensaje('login-error');

    const { error } = await db.auth.signInWithPassword({
        email: $('login-email').value.trim(),
        password: $('login-password').value
    });

    if (error) {
        mostrarMensaje(
            'login-error',
            'No se pudo iniciar sesión. Verifica tu correo y contraseña.',
            'error'
        );

        console.error(error);
        return;
    }

    mostrarPanelAutenticado(true);
    await listado.cargarClientes();
});

$('btn-cerrar-sesion').addEventListener('click', async () => {
    await db.auth.signOut();
    mostrarPanelAutenticado(false);
});

db?.auth.onAuthStateChange((_evento, session) => {
    if (!session) {
        mostrarPanelAutenticado(false);
    }
});

// Formulario de clientes.
function limpiarFormulario() {
    $('form-cliente').reset();
    $('cliente-id').value = '';
    $('form-title').textContent = 'Registrar cliente';
    $('btn-guardar').textContent = 'Guardar cliente';
    $('btn-cancelar-edicion').classList.add('hidden');

    ocultarMensaje('form-message');
}

function cargarEnFormulario(cliente) {
    $('cliente-id').value = cliente.id;

    campos.forEach(campo => {
        if (campo === 'vendedor') {
            const select = $('vendedor');
            const valor = cliente[campo] ?? '';

            // Conservar vendedores antiguos que no estén en las opciones.
            if (
                valor &&
                !Array.from(select.options).some(opcion => opcion.value === valor)
            ) {
                const opcion = document.createElement('option');

                opcion.value = valor;
                opcion.textContent = valor;

                select.appendChild(opcion);
            }

            select.value = valor;
        } else {
            $(campo).value = cliente[campo] ?? '';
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

$('form-cliente').addEventListener('submit', async evento => {
    evento.preventDefault();
    ocultarMensaje('form-message');

    const id = $('cliente-id').value;
    const codigoActual = $('codigo').value;
    const registro = {};

    campos.forEach(campo => {
        registro[campo] = $(campo).value.trim();
    });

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

        await listado.cargarClientes();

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
$('buscar-cliente').addEventListener('input', listado.renderizarClientes);

// Eventos de la tabla.
listado.inicializarEventos(cargarEnFormulario);

// Menú de reparto.
$('btn-reparto').addEventListener('click', () => {
    $('submenu-reparto').classList.toggle('open');
    $('btn-reparto').classList.toggle('open');
});

// Inicialización de la aplicación.
async function iniciar() {
    if (!window.supabase || !db || !window.XLSX) {
        mostrarMensaje(
            'login-error',
            'No se pudieron cargar las bibliotecas. Revisa tu conexión a Internet.',
            'error'
        );

        return;
    }

    const { data: { session } } = await db.auth.getSession();

    mostrarPanelAutenticado(!!session);

    if (session) {
        await listado.cargarClientes();
    }
}

iniciar();

// Desactivar sugerencias y autocompletado del navegador.
document.querySelectorAll('form').forEach(formulario => {
    formulario.setAttribute('autocomplete', 'off');
});

document.querySelectorAll('input, textarea, select').forEach(campo => {
    campo.setAttribute(
        'autocomplete',
        campo.type === 'password' ? 'new-password' : 'off'
    );
});