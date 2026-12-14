
const formatearNumero = n => n.toFixed(2).replace('.', ',');
const formato = n => `S/.${formatearNumero(n)}`;

// Elementos del DOM
const filas = document.querySelectorAll('tbody tr');
const inputsCantidad = document.querySelectorAll('tbody input');

const cantidadTotal = document.getElementById('cantidad-total');
const totalGeneral = document.getElementById('total-general');

const btnLimpiar = document.getElementById('btn-limpiar');
const btnPdf = document.getElementById('btn-pdf');
const btnCompartir = document.getElementById('btn-compartir');

const inputCliente = document.getElementById('cliente');
const inputDni = document.getElementById('dni');
const notificacion = document.getElementById('notificacion');

let pdfGenerado = null;

// =========================
//       NOTIFICACIONES
// =========================

function mostrarNotificacion(mensaje, tipo = 'exito') {
  if (!notificacion) {
    alert(mensaje);
    return;
  }

  notificacion.textContent = mensaje;
  notificacion.className = `notificacion ${tipo}`;
}

// =========================
//        VALIDACIONES
// =========================

// El DNI solo acepta números
inputDni.addEventListener('input', () => {
  inputDni.value = inputDni.value.replace(/\D/g, '');
});

// =========================
//        MENÚ LATERAL
// =========================

const btnReparto = document.getElementById('btn-reparto');
const submenu = document.getElementById('submenu-reparto');

btnReparto.addEventListener('click', () => {
  submenu.classList.toggle('open');
  btnReparto.classList.toggle('open');
});

// =========================
//          CÁLCULOS
// =========================

document.querySelectorAll('.precio').forEach(td => {
  td.textContent = formato(parseFloat(td.dataset.precio));
});

function calcular() {
  let cantidad = 0;
  let total = 0;

  filas.forEach(fila => {
    const input = fila.querySelector('input');
    const precio = fila.querySelector('.precio');
    const totalFila = fila.querySelector('.total');

    const q = parseInt(input.value, 10) || 0;
    const p = parseFloat(precio.dataset.precio);

    totalFila.textContent = formato(q * p);

    cantidad += q;
    total += q * p;
  });

  cantidadTotal.textContent = cantidad;
  totalGeneral.textContent = formato(total);
}

inputsCantidad.forEach(input => {
  input.addEventListener('input', calcular);
});

// =========================
//           LIMPIAR
// =========================

btnLimpiar.addEventListener('click', () => {
  inputsCantidad.forEach(input => {
    input.value = '';
  });

  inputCliente.value = '';
  inputDni.value = '';

  calcular();
});

// =========================
//        GENERAR PDF
// =========================

btnPdf.addEventListener('click', async () => {
  // Invalidar el PDF anterior
  pdfGenerado = null;
  btnCompartir.disabled = true;

  if (notificacion) {
    notificacion.className = 'notificacion';
    notificacion.textContent = '';
  }

  // Reunir productos seleccionados
  const seleccion = [];
  let cantidad = 0;
  let total = 0;

  filas.forEach(fila => {
    const q = parseInt(fila.querySelector('input').value, 10) || 0;

    if (q <= 0) return;

    const p = parseFloat(
      fila.querySelector('.precio').dataset.precio
    );

    const categoria = fila.dataset.categoria || '';

    const nombre = fila.querySelector('.producto').textContent
      .replace(/\s+/g, ' ')
      .trim();

    seleccion.push({ categoria, nombre, q, p });

    cantidad += q;
    total += q * p;
  });

  if (seleccion.length === 0) {
    mostrarNotificacion(
      'No has seleccionado ningún producto. Ingresa una cantidad primero.',
      'error'
    );
    return;
  }

  if (!window.html2canvas || !window.jspdf) {
    mostrarNotificacion(
      'No se pudo cargar la librería de PDF. Revisa tu conexión a internet.',
      'error'
    );
    return;
  }

  // Abrir la pestaña durante el clic
  const ventana = window.open('', '_blank');

  // Elementos del ticket
  const area = document.getElementById('area-pdf');
  const tkLogo = document.getElementById('tk-logo');
  const tkLogoTexto = document.getElementById('tk-logo-texto');
  const tkCliente = document.getElementById('tk-cliente');
  const tkDni = document.getElementById('tk-dni');
  const tkFecha = document.getElementById('tk-fecha');
  const tkFilas = document.getElementById('tk-filas');
  const tkUnid = document.getElementById('tk-unid');
  const tkTotal = document.getElementById('tk-total');

  // Rellenar información del ticket
  const llenarTicket = conLogo => {
    tkLogo.hidden = !conLogo;
    tkLogoTexto.hidden = conLogo;

    tkCliente.textContent =
      inputCliente.value.trim().toUpperCase() || '-';

    tkDni.textContent = inputDni.value.trim() || '-';
    tkFecha.textContent = new Date().toLocaleString('es-PE');
    tkUnid.textContent = cantidad;
    tkTotal.textContent = formato(total);

    tkFilas.replaceChildren(...seleccion.map(producto => {
      const tr = document.createElement('tr');

      const valores = [
        (producto.categoria ? producto.categoria + ' · ' : '') +
          producto.nombre,
        producto.q,
        formatearNumero(producto.p),
        formatearNumero(producto.q * producto.p)
      ];

      valores.forEach(valor => {
        const td = document.createElement('td');
        td.textContent = valor;
        tr.appendChild(td);
      });

      return tr;
    }));
  };

  // Convertir el ticket en imagen
  const capturarTicket = async conLogo => {
    llenarTicket(conLogo);

    const canvas = await html2canvas(area, {
      scale: 3,
      useCORS: true,
      backgroundColor: '#ffffff'
    });

    return {
      canvas,
      dataUrl: canvas.toDataURL('image/png')
    };
  };

  try {
    // Intentar cargar el logo en base64
    if (typeof LOGO_ARTIKA !== 'undefined' && LOGO_ARTIKA) {
      try {
        if (tkLogo.src !== LOGO_ARTIKA) {
          tkLogo.src = LOGO_ARTIKA;
        }

        await tkLogo.decode();
      } catch (error) {
        console.warn('No se pudo leer el logo de logo.js', error);
      }
    }

    const logoCargado = tkLogo.complete && tkLogo.naturalWidth > 0;

    if (!logoCargado) {
      console.warn(
        'No se encontró img/artika-logo.png; el PDF se genera sin logo.'
      );
    }

    let resultado;

    try {
      resultado = await capturarTicket(logoCargado);
    } catch (error) {
      console.warn(
        'No se pudo capturar el logo. Se intentará generar el PDF sin logo.',
        error
      );

      resultado = await capturarTicket(false);
    }

    const { canvas, dataUrl } = resultado;

    // Crear PDF de 80 mm
    const anchoMM = 80;
    const altoMM = canvas.height * anchoMM / canvas.width;

    const { jsPDF } = window.jspdf;

    const pdf = new jsPDF({
      orientation: altoMM > anchoMM ? 'portrait' : 'landscape',
      unit: 'mm',
      format: [anchoMM, altoMM]
    });

    pdf.addImage(dataUrl, 'PNG', 0, 0, anchoMM, altoMM);

    // Preparar archivo PDF
    const pdfBlob = pdf.output('blob');

    const nombreCliente = inputCliente.value
      .trim()
      .replace(/[<>:"/\\|?*\x00-\x1F]/g, '')
      .replace(/\s+/g, ' ');

    const nombreArchivo = nombreCliente
      ? `NOTA DE VENTA - ${nombreCliente.toUpperCase()}.pdf`
      : 'NOTA DE VENTA.pdf';

    pdfGenerado = new File(
      [pdfBlob],
      nombreArchivo,
      { type: 'application/pdf' }
    );

    // Mostrar PDF en otra pestaña
    const url = URL.createObjectURL(pdfBlob);

    if (ventana) {
      ventana.location.href = url;
    } else {
      window.open(url, '_blank');
    }

    btnCompartir.disabled = false;

    mostrarNotificacion(
      'PDF generado correctamente. Ya puedes compartir la nota de venta.'
    );

  } catch (error) {
    console.error(error);

    if (ventana) ventana.close();

    mostrarNotificacion(
      'Error al generar el PDF: ' + error.message,
      'error'
    );

  } finally {
    tkFilas.replaceChildren();
  }
});

// =========================
//        COMPARTIR PDF
// =========================

btnCompartir.addEventListener('click', async () => {
  if (!pdfGenerado) {
    mostrarNotificacion('Primero debes generar el PDF.', 'error');
    return;
  }

  try {
    // Compartir archivo PDF
    if (
      navigator.share &&
      navigator.canShare &&
      navigator.canShare({ files: [pdfGenerado] })
    ) {
      await navigator.share({
        title: pdfGenerado.name.replace(/\.pdf$/i, ''),
        text: inputCliente.value.trim()
          ? `Hola, te comparto la nota de venta de ${inputCliente.value.trim()}.`
          : 'Hola, te comparto la nota de venta.',
        files: [pdfGenerado]
      });

      mostrarNotificacion('Se completó la acción de compartir.');
      return;
    }

    mostrarNotificacion(
      'Tu navegador no permite compartir el PDF directamente. Abre la página desde Chrome o Safari y utiliza una conexión HTTPS.',
      'error'
    );

  } catch (error) {
    if (error.name === 'AbortError') return;

    console.error(error);

    mostrarNotificacion(
      'No se pudo compartir el PDF. Comprueba que la página esté abierta mediante HTTPS.',
      'error'
    );
  }
});
