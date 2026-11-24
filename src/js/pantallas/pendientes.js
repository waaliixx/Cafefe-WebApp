import { Vista } from '../base/Vista.js';
import { html } from '../base/html.js';
import { api, sesion } from '../control/servicios.js';
import '../componentes/cafe-tablero-recepcion.js';

export class Pendientes extends Vista {
    cargado = false;
    ordenes = [];
    seleccion = null;
    revision = 0;
    consultando = false;

    alConectar() {
        this.cargar();
        this.actualizarAlRegresar = () => this.cargar(true);
        window.addEventListener('focus', this.actualizarAlRegresar);
        window.addEventListener('online', this.actualizarAlRegresar);
        this.intervalo = setInterval(() => {
            if (!document.hidden) this.cargar(true);
        }, 10000);
    }

    alDesconectar() {
        clearInterval(this.intervalo);
        window.removeEventListener('focus', this.actualizarAlRegresar);
        window.removeEventListener('online', this.actualizarAlRegresar);
        this.revision++;
    }

    aplicarOrdenes(ordenes) {
        this.ordenes = ordenes;
        this.seleccion = ordenes.find(o => o.idOrden === this.seleccion?.idOrden) || null;
        this.cargado = true;
    }

    limpiarOrdenes() {
        this.ordenes = [];
        this.seleccion = null;
        this.cargado = false;
    }

    async cargar(silencioso = false) {
        if (this.ocupado || this.consultando) return;
        if (!silencioso) {
            this.revision++;
            return this.ejecutar(async () => {
                try {
                    this.aplicarOrdenes(await api.get('/orden/preparacion'));
                } catch (error) {
                    this.limpiarOrdenes();
                    throw error;
                }
            });
        }
        const revision = this.revision;
        this.consultando = true;
        try {
            const ordenes = await api.get('/orden/preparacion');
            if (!this.isConnected || this.ocupado || revision !== this.revision) return;
            const cambio = !this.cargado || this.error || JSON.stringify(ordenes) !== JSON.stringify(this.ordenes);
            if (cambio) {
                this.aplicarOrdenes(ordenes);
                this.error = '';
                this.renderizar();
            }
        } catch (error) {
            if (!this.isConnected || this.ocupado || revision !== this.revision) return;
            this.limpiarOrdenes();
            this.error = error.message || 'No se pudo consultar las órdenes.';
            this.renderizar();
        } finally {
            this.consultando = false;
        }
    }

    elegir(id) {
        if (this.ocupado) return;
        this.seleccion = this.seleccion?.idOrden === id ? null
            : this.ordenes.find(o => o.idOrden === id) || null;
        this.renderizar();
    }

    async modificar(id, accion) {
        if (this.ocupado || this.seleccion?.idOrden !== id) return;
        this.revision++;
        return this.ejecutar(async () => {
            let fallo;
            try {
                // Obtener el estado actual antes de modificar, nunca una copia local.
                const orden = await api.get(`/orden/${encodeURIComponent(id)}/preparacion`);
                if (orden.estadoPreparacion === 'DESPACHADA') throw new Error('La orden ya fue despachada.');
                await accion(orden);
            } catch (error) {
                fallo = error;
            }
            try {
                this.aplicarOrdenes(await api.get('/orden/preparacion'));
            } catch (error) {
                this.limpiarOrdenes();
                throw new Error('No se pudo verificar el resultado. Actualiza las órdenes antes de reintentar.');
            }
            if (fallo) throw new Error(`${fallo.message || 'No se pudo completar la operación.'} Se actualizó el listado; verifica los estados antes de reintentar.`);
        });
    }

    cambiarLinea(id, linea, estado) {
        return api.put(`/orden/${encodeURIComponent(id)}/producto/${encodeURIComponent(linea)}/preparacion`, { estado });
    }

    cambiarEstado({ idOrden, idOrdenProducto, estado }) {
        return this.modificar(idOrden, orden => {
            const linea = orden.productos.find(p => p.idOrdenProducto === idOrdenProducto);
            const siguiente = { PENDIENTE: 'PREPARANDO', PREPARANDO: 'LISTO', LISTO: 'PREPARANDO' };
            if (!linea || siguiente[linea.estadoPreparacion] !== estado) {
                throw new Error('El estado del producto cambió. Revisa el pedido actualizado.');
            }
            return this.cambiarLinea(idOrden, idOrdenProducto, estado);
        });
    }

    cambiarOrden({ idOrden, estado }) {
        return this.modificar(idOrden, async orden => {
            if (!['PREPARANDO', 'LISTO'].includes(estado)) throw new Error('Estado no permitido.');
            if (estado === 'LISTO' && orden.productos.some(p => p.estadoPreparacion === 'PENDIENTE')) {
                throw new Error('Inicia la preparación de todos los productos primero.');
            }
            // Cada PUT es independiente; no hay transacción de orden completa en el REST.
            for (const p of orden.productos) {
                if (estado === 'PREPARANDO' && p.estadoPreparacion === 'PENDIENTE' ||
                    estado === 'LISTO' && p.estadoPreparacion === 'PREPARANDO') {
                    await this.cambiarLinea(idOrden, p.idOrdenProducto, estado);
                }
            }
        });
    }

    despachar(idOrden) {
        return this.modificar(idOrden, orden => {
            if (orden.estadoPreparacion !== 'LISTO') throw new Error('Todos los productos deben estar listos.');
            return api.put(`/orden/${encodeURIComponent(idOrden)}/despacho`);
        });
    }

    plantilla() {
        const nombre = sesion.get('usuario')?.empleado?.nombre;
        return html`
            <h1>${nombre ? `¡Hola, ${nombre}!` : 'Recepción de órdenes'}</h1>
            <p>Selecciona un pedido para gestionar la preparación de sus productos y confirmar el despacho.</p>
            ${this.mensajes()}
            <cafe-tablero-recepcion></cafe-tablero-recepcion>
        `;
    }

    despuesDeRenderizar() {
        this.configurarHijo('cafe-tablero-recepcion', {
            ordenes: this.ordenes, seleccion: this.seleccion,
            ocupado: this.ocupado, cargado: this.cargado
        }, {
            'cafefe:actualizar-ordenes': () => this.cargar(),
            'cafefe:seleccionar-orden': id => this.elegir(id),
            'cafefe:cambiar-estado': dato => this.cambiarEstado(dato),
            'cafefe:cambiar-orden': dato => this.cambiarOrden(dato),
            'cafefe:despachar-orden': id => this.despachar(id)
        });
    }
}
customElements.define('cafe-pantalla-pendientes', Pendientes);
