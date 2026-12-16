export function crearModuloListado({
    db,
    $,
    mostrarMensaje,
    texto,
    escaparHTML
}) {
    let clientes = [];
    let paginaActual = 1;
    let ultimaBusqueda = '';

    const CLIENTES_POR_PAGINA = 25;
    const TAMANO_PAGINA_SUPABASE = 1000;

    function obtenerClientesFiltrados() {
        const busqueda = $('buscar-cliente')
            .value
            .trim()
            .toLocaleLowerCase('es');

        if (busqueda !== ultimaBusqueda) {
            paginaActual = 1;
            ultimaBusqueda = busqueda;
        }

        return clientes.filter(cliente =>
            [
                cliente.codigo,
                cliente.dni_ruc,
                cliente.cliente,
                cliente.distrito,
                cliente.vendedor
            ].some(valor =>
                texto(valor).toLocaleLowerCase('es').includes(busqueda)
            )
        );
    }

    async function cargarClientes() {
        $('tabla-clientes').innerHTML = `
            <tr>
                <td colspan="11" class="empty-cell">
                    Cargando clientes...
                </td>
            </tr>
        `;

        try {
            const todos = [];

            for (
                let desde = 0;
                ;
                desde += TAMANO_PAGINA_SUPABASE
            ) {
                const { data, error } = await db
                    .from('clientes')
                    .select('*')
                    .order('codigo', { ascending: true })
                    .range(
                        desde,
                        desde + TAMANO_PAGINA_SUPABASE - 1
                    );

                if (error) throw error;

                const pagina = data || [];
                todos.push(...pagina);

                if (pagina.length < TAMANO_PAGINA_SUPABASE) {
                    break;
                }
            }

            clientes = todos;

            $('total-clientes').textContent = clientes.length;

            renderizarClientes();

        } catch (error) {
            $('tabla-clientes').innerHTML = `
                <tr>
                    <td colspan="11" class="empty-cell">
                        No se pudieron cargar los clientes.
                    </td>
                </tr>
            `;

            mostrarMensaje('list-message', error.message, 'error');
        }
    }

    function renderizarPaginacion(totalClientes, totalPaginas) {
        const paginacion = $('paginacion-clientes');

        if (!paginacion) return;

        paginacion.innerHTML = `
            <button
                type="button"
                class="button button-light"
                data-pagina="${paginaActual - 1}"
                ${paginaActual === 1 ? 'disabled' : ''}
            >
                Anterior
            </button>

            <span class="pagination-info">
                Página ${paginaActual} de ${totalPaginas}
                · ${totalClientes} clientes
            </span>

            <button
                type="button"
                class="button button-light"
                data-pagina="${paginaActual + 1}"
                ${paginaActual === totalPaginas ? 'disabled' : ''}
            >
                Siguiente
            </button>
        `;
    }

    function renderizarClientes() {
        const busqueda = $('buscar-cliente')
            .value
            .trim()
            .toLocaleLowerCase('es');

        const filtrados = obtenerClientesFiltrados();

        const totalPaginas = Math.max(
            1,
            Math.ceil(filtrados.length / CLIENTES_POR_PAGINA)
        );

        if (paginaActual > totalPaginas) {
            paginaActual = totalPaginas;
        }

        const inicio = (paginaActual - 1) * CLIENTES_POR_PAGINA;

        const clientesPagina = filtrados.slice(
            inicio,
            inicio + CLIENTES_POR_PAGINA
        );

        if (!filtrados.length) {
            $('tabla-clientes').innerHTML = `
                <tr>
                    <td colspan="11" class="empty-cell">
                        ${
                            busqueda
                                ? 'No se encontraron coincidencias.'
                                : 'Todavía no hay clientes registrados.'
                        }
                    </td>
                </tr>
            `;
        } else {
            $('tabla-clientes').innerHTML = clientesPagina.map(cliente => {
                const ubicacion = texto(cliente.ubicacion);

                const link = /^https?:\/\//i.test(ubicacion)
                    ? `
                        <a
                            href="${escaparHTML(ubicacion)}"
                            target="_blank"
                            rel="noopener"
                            title="Abrir ubicación en Google Maps"
                        >
                            <img
                                src="img/maps.png"
                                alt="Maps"
                                class="maps-icon"
                            >
                        </a>
                    `
                    : '—';

                return `
                    <tr>
                        <td>${escaparHTML(cliente.codigo)}</td>
                        <td>${escaparHTML(cliente.dni_ruc || '—')}</td>
                        <td><strong>${escaparHTML(cliente.cliente)}</strong></td>
                        <td>${escaparHTML(cliente.distrito || '—')}</td>
                        <td>${escaparHTML(cliente.vendedor || '—')}</td>
                        <td>${link}</td>
                        <td>${escaparHTML(cliente.referencia || '—')}</td>
                        <td>${escaparHTML(cliente.por_orden || '—')}</td>
                        <td>${escaparHTML(cliente.dia_semana || '—')}</td>
                        <td>${escaparHTML(cliente.chofer || '—')}</td>
                        <td>
                            <div class="actions">
                                <button
                                    class="action-edit icon-button"
                                    type="button"
                                    data-edit="${escaparHTML(cliente.id)}"
                                    title="Editar cliente"
                                >
                                    <img src="img/editar.png" alt="Editar">
                                </button>

                                <button
                                    class="button-danger icon-button"
                                    type="button"
                                    data-delete="${escaparHTML(cliente.id)}"
                                    title="Eliminar cliente"
                                >
                                    <img src="img/borrar.png" alt="Eliminar">
                                </button>

                                <button
                                    class="button-copy icon-button"
                                    type="button"
                                    data-copy="${escaparHTML(cliente.id)}"
                                    title="Copiar datos del cliente"
                                >
                                    <img src="img/copiar.png" alt="Copiar">
                                </button>
                            </div>
                        </td>
                    </tr>
                `;
            }).join('');
        }

        renderizarPaginacion(filtrados.length, totalPaginas);
    }

    function cambiarPagina(pagina) {
        const totalPaginas = Math.max(
            1,
            Math.ceil(
                obtenerClientesFiltrados().length / CLIENTES_POR_PAGINA
            )
        );

        if (pagina < 1 || pagina > totalPaginas) return;

        paginaActual = pagina;
        renderizarClientes();
    }

    function obtenerClientePorId(id) {
        return clientes.find(cliente => cliente.id === id);
    }

    function inicializarEventos(cargarEnFormulario) {
        $('tabla-clientes').addEventListener('click', async evento => {
            const editButton = evento.target.closest('[data-edit]');
            const deleteButton = evento.target.closest('[data-delete]');
            const copyButton = evento.target.closest('[data-copy]');

            const editId = editButton?.dataset.edit;
            const deleteId = deleteButton?.dataset.delete;
            const copyId = copyButton?.dataset.copy;

            // COPIAR DATOS DEL CLIENTE
            if (copyId) {
                const cliente = obtenerClientePorId(copyId);

                if (!cliente) return;

                const datos = [
                    `CLIENTE: ${texto(cliente.cliente)}`,
                    `DISTRITO: ${texto(cliente.distrito)}`,
                    `UBICACION: ${texto(cliente.ubicacion)}`,
                    `VENDEDOR: ${texto(cliente.vendedor)}`
                ].join('\n');

                try {
                    await navigator.clipboard.writeText(datos);

                    mostrarMensaje(
                        'list-message',
                        'Datos del cliente copiados correctamente.'
                    );
                } catch (error) {
                    mostrarMensaje(
                        'list-message',
                        'No se pudieron copiar los datos del cliente.',
                        'error'
                    );
                }

                return;
            }
            
            if (editId) {
                const cliente = obtenerClientePorId(editId);

                if (cliente) {
                    cargarEnFormulario(cliente);
                }

                return;
            }

            if (deleteId) {
                const cliente = obtenerClientePorId(deleteId);

                if (
                    !cliente ||
                    !confirm(`¿Eliminar al cliente ${cliente.cliente} (${cliente.codigo})?`)
                ) {
                    return;
                }

                const { error } = await db
                    .from('clientes')
                    .delete()
                    .eq('id', deleteId);

                if (error) {
                    mostrarMensaje(
                        'list-message',
                        `No se pudo eliminar: ${error.message}`,
                        'error'
                    );
                } else {
                    mostrarMensaje('list-message', 'Cliente eliminado.');
                    await cargarClientes();
                }
            }
        });

        $('paginacion-clientes').addEventListener('click', evento => {
            const boton = evento.target.closest('[data-pagina]');

            if (!boton || boton.disabled) return;

            cambiarPagina(Number(boton.dataset.pagina));
        });
    }

    return {
        cargarClientes,
        renderizarClientes,
        obtenerClientePorId,
        inicializarEventos
    };
}