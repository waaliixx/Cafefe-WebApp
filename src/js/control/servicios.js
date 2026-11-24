import { CONFIG } from '../config.js';
import { ApiClient } from './api.js';
import { Store } from '../base/Store.js';
import { Router } from '../navegacion/router.js';
import { rutas } from '../navegacion/rutas.js';
import { permite } from './reglas.js';

export function leer(clave, defecto, tipo = 'localStorage') {
    try {
        const texto = globalThis[tipo].getItem(`cafefe.${clave}`);
        return JSON.parse(texto) ?? defecto;
    } catch {
        return defecto;
    }
}

export function guardar(clave, valor, tipo = 'localStorage') {
    try {
        globalThis[tipo].setItem(
            `cafefe.${clave}`,
            JSON.stringify(valor)
        );
        return true;
    } catch {
        return false;
    }
}

export const api = new ApiClient({
    baseUrl: CONFIG.API_URL,
});

export const sesion = new Store({
    usuario: leer('sesion', null, 'sessionStorage'),
});

export function iniciarSesion(usuario) {
    guardar('sesion', usuario, 'sessionStorage');
    sesion.set({ usuario });
}

export const router = new Router({
    rutas,
    guard: ruta =>
        permite(sesion.get('usuario'), ruta.roles) || '/login',
});

/**
 * cambio para no tener que hacer un fetch cada vez que se quiere consultar el menu
 */
export async function consultarMenu(ruta) {
    const datos = await api.get(ruta);
    return { datos };
}

function limpiarCacheMenu() {
    try {
        for (const clave of Object.keys(localStorage)) {
            if (clave.startsWith('cafefe.menu.')) {
                localStorage.removeItem(clave);
            }
        }
    } catch {
        // Almacenamiento no disponible.
    }
}
limpiarCacheMenu();

export const ticketUrl = id =>
    `${CONFIG.API_URL}/factura/${encodeURIComponent(id)}/ticket`;