export function inicializarModuloExcel({
    db,
    $,
    mostrarMensaje,
    ocultarMensaje,
    normalizarEncabezado,
    texto,
    cargarClientes
}) {
    let filasExcel = [];

    $('archivo-excel').addEventListener('change', async evento => {
        ocultarMensaje('import-message');

        $('preview-importacion').classList.add('hidden');

        filasExcel = [];

        const archivo = evento.target.files[0];

        $('nombre-archivo').textContent = archivo
            ? archivo.name
            : 'Ningún archivo seleccionado';

        $('btn-importar').disabled = true;

        if (!archivo) return;

        try {
            const buffer = await archivo.arrayBuffer();

            const libro = XLSX.read(buffer, {
                type: 'array',
                cellDates: false
            });

            const hoja = libro.Sheets[libro.SheetNames[0]];

            const datos = XLSX.utils.sheet_to_json(hoja, {
                defval: '',
                raw: false
            });

            if (!datos.length) {
                throw new Error('El archivo no contiene filas de datos.');
            }

            const equivalencias = {
                CODIGO: 'codigo',
                DNIRUC: 'dni_ruc',
                CLIENTE: 'cliente',
                DISTRITO: 'distrito',
                VENDEDOR: 'vendedor',
                UBICACION: 'ubicacion',
                REFERENCIA: 'referencia',
                PORORDEN: 'por_orden',
                'DIADELA SEMANA': 'dia_semana',
                DIADELASEMANA: 'dia_semana',
                CHOFER: 'chofer'
            };

            filasExcel = datos.map(fila => {
                const registro = {};

                Object.entries(fila).forEach(([encabezado, valor]) => {
                    const destino = equivalencias[
                        normalizarEncabezado(encabezado)
                    ];

                    if (destino) {
                        registro[destino] = texto(valor);
                    }
                });

                if (registro.codigo) {
                    registro.codigo = registro.codigo.toUpperCase();
                }

                if (registro.cliente) {
                    registro.cliente = registro.cliente.toUpperCase();
                }

                return registro;
            }).filter(registro => registro.codigo && registro.cliente);

            const omitidas = datos.length - filasExcel.length;

            if (!filasExcel.length) {
                throw new Error(
                    'No se encontraron filas válidas. Revisa que la primera fila tenga los encabezados CODIGO y CLIENTE.'
                );
            }

            // Eliminar códigos repetidos dentro del mismo archivo.
            const codigos = new Set();
            const unicas = [];
            let duplicadosArchivo = 0;

            filasExcel.forEach(registro => {
                if (codigos.has(registro.codigo)) {
                    duplicadosArchivo++;
                } else {
                    codigos.add(registro.codigo);
                    unicas.push(registro);
                }
            });

            filasExcel = unicas;

            $('preview-importacion').textContent =
                `Se encontraron ${filasExcel.length} clientes válidos. ` +
                `${omitidas} filas sin código o cliente serán omitidas. ` +
                `${duplicadosArchivo} códigos repetidos dentro del Excel serán omitidos.`;

            $('preview-importacion').classList.remove('hidden');
            $('btn-importar').disabled = false;

        } catch (error) {
            mostrarMensaje(
                'import-message',
                `No se pudo leer el Excel: ${error.message}`,
                'error'
            );
        }
    });

    $('btn-importar').addEventListener('click', async () => {
        if (!filasExcel.length) return;

        const boton = $('btn-importar');

        boton.disabled = true;
        boton.textContent = 'Importando...';

        ocultarMensaje('import-message');

        try {
            // Los códigos existentes se conservan sin modificaciones.
            const { error } = await db
                .from('clientes')
                .upsert(filasExcel, {
                    onConflict: 'codigo',
                    ignoreDuplicates: true
                });

            if (error) throw error;

            mostrarMensaje(
                'import-message',
                `Importación finalizada. Se procesaron ${filasExcel.length} filas; los códigos que ya existían fueron conservados sin cambios.`
            );

            filasExcel = [];

            $('archivo-excel').value = '';
            $('nombre-archivo').textContent = 'Ningún archivo seleccionado';
            $('preview-importacion').classList.add('hidden');

            await cargarClientes();

        } catch (error) {
            mostrarMensaje(
                'import-message',
                `Error al importar: ${error.message}`,
                'error'
            );

        } finally {
            boton.disabled = false;
            boton.textContent = 'Importar clientes';
        }
    });
}