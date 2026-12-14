export function inicializarModuloUbicacion({ $, mostrarMensaje }) {
    $('btn-mi-ubicacion').addEventListener('click', () => {
        const boton = $('btn-mi-ubicacion');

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
            () => {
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
}