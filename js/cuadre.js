
/* =========================
   FORMATEO Y UTILIDADES
========================= */

function formatNumber(num) {
    return new Intl.NumberFormat('es-PE', {
        style: 'currency',
        currency: 'PEN',
        minimumFractionDigits: 2
    }).format(Number(num) || 0);
}

function getValue(id) {
    const element = document.getElementById(id);
    if (!element) return 0;

    const value = String(element.value ?? '').replace(',', '.');
    const number = parseFloat(value);

    return Number.isFinite(number) ? number : 0;
}

function setText(id, value) {
    const element = document.getElementById(id);
    if (element) element.textContent = value;
}

function setValue(id, value) {
    const element = document.getElementById(id);
    if (element) element.value = value ?? '';
}

function getHistorial() {
    try {
        const historial = JSON.parse(
            localStorage.getItem('historialCuadres') || '[]'
        );

        return Array.isArray(historial) ? historial : [];
    } catch (error) {
        console.error('Error al leer el historial:', error);
        return [];
    }
}

function guardarHistorial(historial) {
    localStorage.setItem('historialCuadres', JSON.stringify(historial));
}

function fechaLocalHoy() {
    const hoy = new Date();

    const anio = hoy.getFullYear();
    const mes = String(hoy.getMonth() + 1).padStart(2, '0');
    const dia = String(hoy.getDate()).padStart(2, '0');

    return `${anio}-${mes}-${dia}`;
}

function inicializarFecha() {
    const fechaInput = document.getElementById('fecha');
    const diaSpan = document.getElementById('dia-semana');

    if (!fechaInput || !diaSpan) return;

    const hoy = new Date();

    const dias = [
        'Domingo',
        'Lunes',
        'Martes',
        'Miércoles',
        'Jueves',
        'Viernes',
        'Sábado'
    ];

    fechaInput.value = fechaLocalHoy();
    diaSpan.textContent = dias[hoy.getDay()];
}

function escaparHTML(valor) {
    return String(valor ?? '').replace(/[&<>"']/g, caracter => ({
        '&': '&amp;',
        '<': '&lt;',
        '>': '&gt;',
        '"': '&quot;',
        "'": '&#039;'
    })[caracter]);
}

let cuadreEnEdicion = null;
let bonoModificadoManualmente = false;


/* =========================
   FILAS DINÁMICAS
========================= */

const CLIENTES_INICIALES = 7;
const GASTOS_INICIALES = 5;

function obtenerFilasClientes() {
    const cuerpo = document.getElementById('clientes-body');

    return cuerpo ? Array.from(cuerpo.querySelectorAll('tr')) : [];
}

function obtenerFilasGastos() {
    const cuerpo = document.getElementById('gastos-operativos-body');

    return cuerpo ? Array.from(cuerpo.querySelectorAll('tr')) : [];
}

function agregarFilaCliente() {
    const cuerpo = document.getElementById('clientes-body');
    const filas = obtenerFilasClientes();

    if (!cuerpo || !filas.length) return false;

    const nuevaFila = filas[filas.length - 1].cloneNode(true);
    const numero = filas.length + 1;

    nuevaFila.querySelectorAll('input').forEach(input => {
        if (input.classList.contains('nombre-cliente')) {
            input.value = '';
            input.id = `nombre-cliente-${numero}`;
        }

        if (input.classList.contains('importe-cliente')) {
            input.value = '';
            input.id = `deudor${numero}`;
        }
    });

    cuerpo.appendChild(nuevaFila);

    // Cada nuevo cliente genera también un gasto operativo.
    agregarFilaGasto();

    return true;
}

function agregarFilaGasto() {
    const cuerpo = document.getElementById('gastos-operativos-body');
    const filas = obtenerFilasGastos();

    if (!cuerpo || !filas.length) return false;

    const nuevaFila = filas[filas.length - 1].cloneNode(true);
    const numero = filas.length + 1;

    nuevaFila.querySelectorAll('input').forEach(input => {
        if (input.id.startsWith('gasto-mov-')) {
            input.id = `gasto-mov-${numero}`;
            input.value = '';
        }

        if (input.classList.contains('input-label')) {
            input.value = `${numero}.`;
        }
    });

    cuerpo.appendChild(nuevaFila);
    actualizarRowspanGastos();

    return true;
}

function actualizarRowspanGastos() {
    const encabezado = document.getElementById('gastos-operativos-header');
    const cantidad = obtenerFilasGastos().length;

    if (encabezado && cantidad > 0) {
        encabezado.rowSpan = cantidad;
    }
}

function ajustarFilasClientes(cantidad) {
    const cuerpo = document.getElementById('clientes-body');
    if (!cuerpo) return;

    cantidad = Math.max(CLIENTES_INICIALES, cantidad);

    while (obtenerFilasClientes().length > cantidad) {
        cuerpo.lastElementChild.remove();
    }

    while (obtenerFilasClientes().length < cantidad) {
        if (!agregarFilaCliente()) break;
    }
}

function ajustarFilasGastos(cantidad) {
    const cuerpo = document.getElementById('gastos-operativos-body');
    if (!cuerpo) return;

    cantidad = Math.max(GASTOS_INICIALES, cantidad);

    while (obtenerFilasGastos().length > cantidad) {
        cuerpo.lastElementChild.remove();
    }

    while (obtenerFilasGastos().length < cantidad) {
        if (!agregarFilaGasto()) break;
    }

    actualizarRowspanGastos();
}

function restaurarFilasIniciales() {
    const cuerpoClientes = document.getElementById('clientes-body');
    const cuerpoGastos = document.getElementById('gastos-operativos-body');

    if (cuerpoClientes) {
        while (obtenerFilasClientes().length > CLIENTES_INICIALES) {
            cuerpoClientes.lastElementChild.remove();
        }
    }

    if (cuerpoGastos) {
        while (obtenerFilasGastos().length > GASTOS_INICIALES) {
            cuerpoGastos.lastElementChild.remove();
        }
    }

    actualizarRowspanGastos();
}


/* =========================
   ANCHO DINÁMICO DE CAMPOS
========================= */

function ajustarAnchoCampoNumerico(input) {
    if (!input || input.type !== 'number') return;

    // Mantiene el ancho original de los importes de clientes.
    if (input.classList.contains('importe-cliente')) return;

    const longitud = String(input.value || '').length;
    const ancho = Math.max(5, longitud + 1);

    input.style.width = `${ancho}ch`;
}

function ajustarAnchosCamposNumericos() {
    document.querySelectorAll('input[type="number"]').forEach(
        ajustarAnchoCampoNumerico
    );
}


/* =========================
   CÁLCULOS
========================= */

function updateCalculations() {
    ajustarAnchosCamposNumericos();

    // VENTAS
    const sumaVentas = [
        'total-ventas',
        'fuera-ruta',
        'campo-3',
        'campo-4'
    ].reduce((total, id) => total + getValue(id), 0);

    const subtotalVentas = sumaVentas - [
        'productos-no-desp',
        'devoluciones',
        'dcto-mercaderia'
    ].reduce((total, id) => total + getValue(id), 0);

    setText('subtotal-ventas', formatNumber(subtotalVentas));

    // GASTOS OPERATIVOS
    const totalGastosMovilidad = obtenerFilasGastos().reduce(
        (total, fila) => {
            const input = fila.querySelector('input[id^="gasto-mov-"]');

            return total + (input ? getValue(input.id) : 0);
        },
        0
    );

    // BONO AUTOMÁTICO
    const inputBono = document.getElementById('bono');

    if (!bonoModificadoManualmente && inputBono) {
        if (subtotalVentas >= 9000) {
            const bono = Math.floor(subtotalVentas * 0.005 * 100) / 100;
            inputBono.value = bono.toFixed(2);
        } else {
            inputBono.value = '';
        }
    }

    // OTROS GASTOS
    const totalGastosOtros = [
        'combustible',
        'bono',
        'parqueo',
        'pasaje',
        'bano'
    ].reduce((total, id) => total + getValue(id), 0);

    const totalGastos =
        subtotalVentas - totalGastosMovilidad - totalGastosOtros;

    setText('total-gastos', formatNumber(totalGastos));

    // EFECTIVO
    const subtotalEfectivo = [
        'billetes',
        'b5',
        'b2',
        'b1',
        'b050',
        'b020',
        'b010'
    ].reduce((total, id) => total + getValue(id), 0);

    setText('subtotal-efectivo', formatNumber(subtotalEfectivo));

    // DEPÓSITOS
    const subtotalDeposito = [
        'bcp-yape',
        'interbank',
        'bbva'
    ].reduce((total, id) => total + getValue(id), 0);

    setText('subtotal-deposito', formatNumber(subtotalDeposito));

    // DEUDORES
    const totalDeudores = obtenerFilasClientes().reduce(
        (total, fila) => {
            const input = fila.querySelector('.importe-cliente');

            return total + (input ? getValue(input.id) : 0);
        },
        0
    );

    // TOTAL FINAL
    const totalFinal =
        subtotalEfectivo + subtotalDeposito + totalDeudores;

    setText('total-final', formatNumber(totalFinal));

    // DIFERENCIA
    const filaResultado = document.getElementById('resultado-row');
    const resultado = document.getElementById('resultado');

    if (!filaResultado || !resultado) return;

    const diferencia = totalFinal - totalGastos;

    filaResultado.classList.remove(
        'resultado-ok',
        'resultado-falta',
        'resultado-cuadra'
    );

    resultado.textContent = formatNumber(diferencia);

    if (diferencia > 0) {
        filaResultado.classList.add('resultado-ok');
    } else if (diferencia < 0) {
        filaResultado.classList.add('resultado-falta');
    } else {
        filaResultado.classList.add('resultado-cuadra');
    }
}


/* =========================
   DATOS DEL FORMULARIO
========================= */

const CAMPOS_FIJOS = [
    'total-ventas',
    'fuera-ruta',
    'campo-3',
    'campo-4',
    'productos-no-desp',
    'devoluciones',
    'dcto-mercaderia',
    'combustible',
    'bono',
    'parqueo',
    'pasaje',
    'bano',
    'billetes',
    'b5',
    'b2',
    'b1',
    'b050',
    'b020',
    'b010',
    'bcp-yape',
    'interbank',
    'bbva'
];

function recopilarDatosFormulario() {
    const campos = {};

    CAMPOS_FIJOS.forEach(id => {
        campos[id] = getValue(id);
    });

    const camposTexto = document.querySelectorAll('.input-field');

    const clientes = obtenerFilasClientes().map(fila => ({
        nombre: fila.querySelector('.nombre-cliente')?.value.trim() || '',
        importe: getValue(fila.querySelector('.importe-cliente')?.id)
    }));

    const gastosOperativos = obtenerFilasGastos().map(fila => {
        const input = fila.querySelector('input[id^="gasto-mov-"]');

        return input ? getValue(input.id) : 0;
    });

    const datos = {
        ...campos,
        fecha: document.getElementById('fecha')?.value || '',
        responsable: camposTexto[0]?.value.trim() || '',
        rutaSede: camposTexto[1]?.value.trim() || '',
        clientes,
        gastosOperativos,

        subtotalVentas: document.getElementById('subtotal-ventas')?.textContent || '',
        totalGastos: document.getElementById('total-gastos')?.textContent || '',
        subtotalEfectivo: document.getElementById('subtotal-efectivo')?.textContent || '',
        subtotalDeposito: document.getElementById('subtotal-deposito')?.textContent || '',
        totalFinal: document.getElementById('total-final')?.textContent || '',
        diferencia: document.getElementById('resultado')?.textContent || ''
    };

    // Mantiene compatibilidad con los registros anteriores.
    gastosOperativos.forEach((valor, indice) => {
        datos[`gastoMov${indice + 1}`] = valor;
    });

    clientes.forEach((cliente, indice) => {
        datos[`deudor${indice + 1}`] = cliente.importe;
    });

    return datos;
}


/* =========================
   EVENTOS E INICIALIZACIÓN
========================= */

function addEventListeners() {
    // Delegación de eventos para los campos dinámicos.
    document.addEventListener('input', event => {
        const input = event.target;

        if (input.matches('.nombre-cliente')) {
            const filas = obtenerFilasClientes();
            const ultimaFila = filas[filas.length - 1];

            if (
                ultimaFila &&
                ultimaFila.contains(input) &&
                input.value.trim() !== ''
            ) {
                agregarFilaCliente();
            }
        }

        if (
            input.matches('input[type="number"]') ||
            input.matches('.importe-cliente')
        ) {
            updateCalculations();
        }
    });

    document.addEventListener('change', event => {
        if (event.target.matches('input')) {
            updateCalculations();
        }
    });

    document.addEventListener('paste', () => {
        setTimeout(updateCalculations, 100);
    });

    // Botones principales.
    document.getElementById('btn-limpiar')
        ?.addEventListener('click', limpiarTodo);

    document.getElementById('btn-guardar')
        ?.addEventListener('click', guardarCuadre);

    document.getElementById('btn-historial')
        ?.addEventListener('click', verHistorial);

    document.getElementById('btn-imprimir')
        ?.addEventListener('click', imprimirCuadre);

    // Cerrar historial.
    document.querySelector('.close-modal')
        ?.addEventListener('click', () => {
            const modal = document.getElementById('modal-historial');

            if (modal) modal.style.display = 'none';
        });

    window.addEventListener('click', event => {
        const modal = document.getElementById('modal-historial');

        if (modal && event.target === modal) {
            modal.style.display = 'none';
        }
    });

    // Menú lateral.
    const btnReparto = document.getElementById('btn-reparto');
    const submenu = document.getElementById('submenu-reparto');

    if (btnReparto && submenu) {
        btnReparto.addEventListener('click', () => {
            submenu.classList.toggle('open');
            btnReparto.classList.toggle('open');
        });
    }

    // Modificación manual del bono.
    document.getElementById('bono')?.addEventListener('input', () => {
        bonoModificadoManualmente = true;
        updateCalculations();
    });
}

document.addEventListener('DOMContentLoaded', () => {
    inicializarFecha();
    actualizarRowspanGastos();
    addEventListeners();
    updateCalculations();
});


/* =========================
   LIMPIEZA TOTAL
========================= */

function limpiarTodo() {
    bonoModificadoManualmente = false;
    cuadreEnEdicion = null;

    restaurarFilasIniciales();

    document.querySelectorAll('input').forEach(input => {
        if (input.type === 'number') {
            input.value = '';
        } else if (input.type === 'date') {
            input.value = fechaLocalHoy();
        } else if (input.type === 'text') {
            if (
                !input.classList.contains('input-label') &&
                input.value !== 'GENERAL'
            ) {
                input.value = '';
            }
        }
    });

    updateCalculations();
}


/* =========================
   GUARDAR CUADRE
========================= */

function guardarCuadre() {
    updateCalculations();

    const datos = recopilarDatosFormulario();
    const { fecha, responsable } = datos;

    if (!fecha) {
        alert('❌ Por favor selecciona una fecha antes de guardar.');
        return;
    }

    if (!responsable) {
        alert('❌ Por favor ingresa el nombre del RESPONSABLE antes de guardar.');
        return;
    }

    const hayDatosFijos = CAMPOS_FIJOS.some(id => {
        const input = document.getElementById(id);

        return input && input.value.trim() !== '';
    });

    const hayDatosClientes = datos.clientes.some(cliente =>
        cliente.nombre !== '' || cliente.importe !== 0
    );

    const hayDatosGastos = datos.gastosOperativos.some(valor => valor !== 0);

    if (!hayDatosFijos && !hayDatosClientes && !hayDatosGastos) {
        alert('❌ No puedes guardar un cuadre vacío. Debes ingresar datos primero.');
        return;
    }

    const historial = getHistorial();

    // Actualizar un cuadre existente.
    if (cuadreEnEdicion !== null) {
        if (historial[cuadreEnEdicion]) {
            const duplicado = historial.some((cuadre, indice) =>
                indice !== cuadreEnEdicion &&
                cuadre.fecha === fecha &&
                String(cuadre.responsable || '').toLowerCase() === responsable.toLowerCase()
            );

            if (duplicado) {
                alert(`❌ Ya existe un cuadre de "${responsable}" para la fecha ${fecha}.`);
                return;
            }

            historial[cuadreEnEdicion] = datos;
            guardarHistorial(historial);

            cuadreEnEdicion = null;

            alert('✅ Cuadre actualizado exitosamente para ' + responsable);
            return;
        }

        cuadreEnEdicion = null;
    }

    // Comprobar si ya existe un cuadre para esa fecha y responsable.
    const indexExistente = historial.findIndex(cuadre =>
        cuadre.fecha === fecha &&
        String(cuadre.responsable || '').toLowerCase() === responsable.toLowerCase()
    );

    if (indexExistente !== -1) {
        alert(`❌ Ya existe un cuadre de "${responsable}" para la fecha ${fecha}.`);
        return;
    }

    historial.push(datos);
    guardarHistorial(historial);

    alert('✅ Cuadre guardado exitosamente para ' + responsable);
}


/* =========================
   VER HISTORIAL
========================= */

function verHistorial() {
    const modal = document.getElementById('modal-historial');
    const lista = document.getElementById('lista-historial');

    if (!modal || !lista) return;

    const historial = getHistorial();

    if (historial.length === 0) {
        lista.innerHTML = '<div class="no-historial">No hay cuadres guardados</div>';
    } else {
        // Se conserva el índice original de cada registro.
        const ordenados = historial
            .map((cuadre, indiceOriginal) => ({
                cuadre,
                indiceOriginal
            }))
            .sort((a, b) =>
                new Date(b.cuadre.fecha) - new Date(a.cuadre.fecha)
            );

        lista.innerHTML = ordenados.map(({ cuadre, indiceOriginal }) => `
            <div class="historial-item">
                <h3>👤 ${escaparHTML(cuadre.responsable)} - 📅 ${escaparHTML(cuadre.fecha)}</h3>

                <div class="historial-datos">
                    <div><strong>Ruta/Sede:</strong> ${escaparHTML(cuadre.rutaSede || 'N/A')}</div>
                    <div><strong>Subtotal Ventas:</strong> ${escaparHTML(cuadre.subtotalVentas || formatNumber(0))}</div>
                    <div><strong>Total Gastos:</strong> ${escaparHTML(cuadre.totalGastos || formatNumber(0))}</div>
                    <div><strong>Subtotal Efectivo:</strong> ${escaparHTML(cuadre.subtotalEfectivo || formatNumber(0))}</div>
                    <div><strong>Subtotal Depósito:</strong> ${escaparHTML(cuadre.subtotalDeposito || formatNumber(0))}</div>
                    <div><strong>Total Final:</strong> ${escaparHTML(cuadre.totalFinal || formatNumber(0))}</div>
                    <div class="diferencia-highlight"><strong>Diferencia:</strong> ${escaparHTML(cuadre.diferencia || formatNumber(0))}</div>
                </div>

                <button type="button" onclick="cargarCuadre(${indiceOriginal})">✏️ CARGAR / EDITAR</button>
                <button type="button" onclick="eliminarCuadre(${indiceOriginal})" class="btn-eliminar">🗑 ELIMINAR</button>
            </div>
        `).join('');
    }

    modal.style.display = 'block';
}


/* =========================
   CARGAR / EDITAR CUADRE
========================= */

function cargarCuadre(index) {
    const historial = getHistorial();
    const cuadre = historial[index];

    if (!cuadre) {
        alert('No se encontró el cuadre seleccionado.');
        return;
    }

    if (!confirm('¿Deseas cargar este cuadre para editarlo?')) return;

    cuadreEnEdicion = index;

    // Restaurar primero la estructura inicial.
    restaurarFilasIniciales();

    // Recuperar clientes y gastos, incluidos los registros antiguos.
    const clientesGuardados = Array.isArray(cuadre.clientes)
        ? cuadre.clientes
        : Array.from({ length: CLIENTES_INICIALES }, (_, indice) => ({
            nombre: '',
            importe: cuadre[`deudor${indice + 1}`] ?? 0
        }));

    const gastosGuardados = Array.isArray(cuadre.gastosOperativos)
        ? cuadre.gastosOperativos
        : Array.from({ length: GASTOS_INICIALES }, (_, indice) =>
            cuadre[`gastoMov${indice + 1}`] ?? 0
        );

    ajustarFilasClientes(
        Math.max(CLIENTES_INICIALES, clientesGuardados.length)
    );

    // Agregar o eliminar gastos según los datos guardados.
    ajustarFilasGastos(
        Math.max(GASTOS_INICIALES, gastosGuardados.length)
    );

    // Recuperar campos principales.
    CAMPOS_FIJOS.forEach(id => {
        if (Object.prototype.hasOwnProperty.call(cuadre, id)) {
            setValue(id, cuadre[id]);
        }
    });

    // Compatibilidad con nombres de propiedades anteriores.
    setValue('total-ventas', cuadre['total-ventas'] ?? cuadre.totalVentas);
    setValue('fuera-ruta', cuadre.fueraRuta);
    setValue('campo-3', cuadre.campo3);
    setValue('campo-4', cuadre.campo4);
    setValue('productos-no-desp', cuadre.productosNoDespachados);
    setValue('devoluciones', cuadre.devoluciones);
    setValue('dcto-mercaderia', cuadre.dctoMercaderia);

    const camposTexto = document.querySelectorAll('.input-field');

    if (camposTexto[0]) camposTexto[0].value = cuadre.responsable || '';
    if (camposTexto[1]) camposTexto[1].value = cuadre.rutaSede || '';

    obtenerFilasGastos().forEach((fila, indice) => {
        const input = fila.querySelector('input[id^="gasto-mov-"]');

        if (input) input.value = gastosGuardados[indice] ?? 0;
    });

    obtenerFilasClientes().forEach((fila, indice) => {
        const cliente = clientesGuardados[indice] || {};

        const nombre = fila.querySelector('.nombre-cliente');
        const importe = fila.querySelector('.importe-cliente');

        if (nombre) nombre.value = cliente.nombre || '';
        if (importe) importe.value = cliente.importe ?? 0;
    });

    actualizarRowspanGastos();
    updateCalculations();

    const modal = document.getElementById('modal-historial');

    if (modal) modal.style.display = 'none';

    alert('✅ Cuadre cargado. Edita y presiona GUARDAR.');
}


/* =========================
   ELIMINAR CUADRE
========================= */

function eliminarCuadre(index) {
    const historial = getHistorial();
    const cuadre = historial[index];

    if (!cuadre) return;

    const confirmacion = confirm(
        `¿Seguro que deseas eliminar el cuadre de:\n\n` +
        `👤 ${cuadre.responsable}\n📅 ${cuadre.fecha}?`
    );

    if (!confirmacion) return;

    historial.splice(index, 1);
    guardarHistorial(historial);

    alert('🗑 Cuadre eliminado correctamente');

    verHistorial();
}


/* =========================
   GENERAR PDF
========================= */

async function imprimirCuadre() {
    let copia;

    try {
        updateCalculations();

        const area = document.getElementById('area-imprimir');

        if (!area) {
            alert('No se encontró el área que se desea imprimir.');
            return;
        }

        if (typeof html2canvas !== 'function' || !window.jspdf) {
            alert('No se encontraron las librerías necesarias para generar el PDF.');
            return;
        }

        // Crear una copia del contenido para imprimir.
        copia = area.cloneNode(true);

        copia.style.cssText = `
            position: fixed;
            left: -10000px;
            top: 0;
            width: ${area.getBoundingClientRect().width}px;
            max-width: none;
            margin: 0;
            background: white;
        `;

        const selector = [
            'input[type="number"]',
            'input.nombre-cliente',
            'input.input-label',
            'input[type="date"]'
        ].join(', ');

        const originales = area.querySelectorAll(selector);
        const duplicados = copia.querySelectorAll(selector);

        originales.forEach((input, indice) => {
            const duplicado = duplicados[indice];
            if (!duplicado) return;

            const estilo = getComputedStyle(input);
            const texto = document.createElement('span');

            const esNombre = input.classList.contains('nombre-cliente');
            const esEtiqueta = input.classList.contains('input-label');
            const alinearIzquierda = esNombre || esEtiqueta;

            texto.textContent =
                input.type === 'date' && input.value
                    ? new Date(input.value + 'T00:00:00').toLocaleDateString('es-PE')
                    : (input.value || '');

            Object.assign(texto.style, {
                display: 'flex',
                alignItems: 'center',
                justifyContent: alinearIzquierda ? 'flex-start' : 'flex-end',
                textAlign: alinearIzquierda ? 'left' : 'right',
                marginLeft: alinearIzquierda ? '0' : 'auto',
                boxSizing: 'border-box',
                width: `${input.offsetWidth}px`,
                height: `${input.offsetHeight}px`,
                padding: estilo.padding,
                font: estilo.font,
                color: estilo.color,
                whiteSpace: 'nowrap',
                background: 'transparent',
                border: 'none'
            });

            duplicado.replaceWith(texto);
        });

        document.body.appendChild(copia);

        // Capturar el contenido.
        const canvas = await html2canvas(copia, {
            scale: 3,
            useCORS: true,
            backgroundColor: '#ffffff',
            logging: false
        });

        // Crear el PDF.
        const { jsPDF } = window.jspdf;

        const pdf = new jsPDF({
            orientation: 'landscape',
            unit: 'mm',
            format: 'a4'
        });

        const pageWidth = pdf.internal.pageSize.getWidth();
        const pageHeight = pdf.internal.pageSize.getHeight();

        const margen = 8;
        const proporcion = canvas.width / canvas.height;

        let ancho = pageWidth - margen * 2;
        let alto = ancho / proporcion;

        if (alto > pageHeight - margen * 2) {
            alto = pageHeight - margen * 2;
            ancho = alto * proporcion;
        }

        pdf.addImage(
            canvas.toDataURL('image/png'),
            'PNG',
            (pageWidth - ancho) / 2,
            (pageHeight - alto) / 2,
            ancho,
            alto
        );

        window.open(URL.createObjectURL(pdf.output('blob')), '_blank');

    } catch (error) {
        console.error(error);
        alert('Error al generar el PDF: ' + error.message);

    } finally {
        if (copia) copia.remove();
    }
}
