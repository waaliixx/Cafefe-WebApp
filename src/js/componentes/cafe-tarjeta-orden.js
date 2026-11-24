import { Vista, deshabilitado } from '../base/Vista.js';
import { html } from '../base/html.js';

export class TarjetaOrden extends Vista {
    static hojasEstilos = [...Vista.hojasEstilos, new URL('../../resources/estilos/estilos-operativos.css', import.meta.url).href];
    static estilos = `
        :host { display: block; min-width: 0; }
        article {
            background: white;
            border: 1px solid var(--color-borde, #dbcbbd);
            border-radius: .85rem;
            overflow: hidden;
        }
        article.abierta { border-color: #7c3425; }
        .cabecera {
            display: flex;
            align-items: center;
            justify-content: space-between;
            gap: 1rem;
            width: 100%;
            border-radius: 0;
            background: #f4ece3;
            color: var(--cafe-grano, #2a1a1f);
            text-align: left;
            padding: 1rem 1.2rem;
        }
        .cabecera:focus-visible { outline-offset: -4px; }
        .identidad { min-width: 0; display: grid; gap: .3rem; }
        .identidad strong { overflow-wrap: anywhere; }
        .estado {
            display: inline-block;
            padding: .3rem .65rem;
            border-radius: 1rem;
            background: #fff0ce;
            color: #684715;
            font-size: .8rem;
        }
        .cuerpo { padding: 1rem 1.2rem; }
        .resumen { display: flex; flex-wrap: wrap; gap: .7rem 1.5rem; }
        .resumen p { margin: 0; }
        ul { margin: 1rem 0 0; }
        li { display: flex; align-items: start; gap: .8rem; }
        .cantidad {
            background: #f4ece3;
            border-radius: .4rem;
            padding: .3rem .5rem;
            font-weight: 700;
            white-space: nowrap;
        }
        .producto { min-width: 0; overflow-wrap: anywhere; }
        .nota { margin: .35rem 0 0; color: #7c3425; white-space: pre-wrap; }
        .ayuda { margin: .8rem 0 0; color: #66584d; font-size: .9rem; }
    `;

    plantilla() {
        const { orden, detalle, ocupado } = this.estado;
        if (!orden) return html``;
        const abierta = Boolean(detalle);
        const estado = (detalle || orden).estadoPreparacion;
        const productos = detalle?.productos || [];
        const listos = productos.filter(p => p.estadoPreparacion === 'LISTO').length;
        const nombres = { PENDIENTE: 'Pendiente', PREPARANDO: 'Preparando', LISTO: 'Listo', DESPACHADA: 'Despachada' };
        const acciones = { PENDIENTE: 'Iniciar preparación', PREPARANDO: 'Marcar listo', LISTO: 'Volver a preparar' };
        const fecha = orden.fechaCreacion ? new Date(orden.fechaCreacion) : null;
        const hora = fecha && !Number.isNaN(fecha.getTime())
            ? fecha.toLocaleString('es-SV', {
                day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit'
            }) : 'Hora no disponible';

        return html`
            <article class="${abierta ? 'abierta' : ''}">
                <button class="cabecera" type="button"
                    aria-expanded="${abierta}" aria-controls="contenido"
                    title="Orden ${orden.idOrden}"
                    ${deshabilitado(ocupado)}>
                    <span class="identidad">
                        <small>PEDIDO #${String(orden.idOrden).slice(0, 8)}</small>
                        <strong>${orden.cliente || 'Cliente del local'}</strong>
                    </span>
                    <span aria-hidden="true">${abierta ? '−' : '+'}</span>
                </button>
                <div class="cuerpo">
                    <div class="resumen">
                        <p>${hora}</p>
                        <span class="estado" data-estado="${estado}">${nombres[estado] || 'Estado desconocido'}</span>
                    </div>
                    <div id="contenido">
                        ${abierta ? html`
                            <ul aria-label="Productos del pedido">
                                ${productos.map((producto, indice) => html`
                                    <li>
                                        <span class="cantidad">${indice + 1}</span>
                                        <div class="producto">
                                            <strong>${producto.producto || 'Producto'}</strong>
                                            ${producto.nota ? html`
                                                <p class="nota">${producto.nota}</p>
                                            ` : ''}
                                            <span class="estado" data-estado="${producto.estadoPreparacion}">${nombres[producto.estadoPreparacion] || 'Estado desconocido'}</span>
                                        </div>
                                        ${acciones[producto.estadoPreparacion] ? html`<button type="button" class="secundario accion-linea" data-linea="${indice}" ${deshabilitado(ocupado)}>${acciones[producto.estadoPreparacion]}</button>` : ''}
                                    </li>
                                `)}
                            </ul>
                            <p class="ayuda" role="status">${listos} de ${productos.length} productos listos</p>
                            <progress max="${productos.length || 1}" value="${listos}" aria-label="Progreso de preparación"></progress>
                            <div class="acciones-preparacion">
                                ${productos.some(p => p.estadoPreparacion === 'PENDIENTE') ? html`<button id="iniciar" type="button" ${deshabilitado(ocupado)}>Iniciar pendientes</button>` : ''}
                                ${productos.length && productos.every(p => ['PREPARANDO','LISTO'].includes(p.estadoPreparacion)) && listos !== productos.length ? html`<button id="listos" type="button" ${deshabilitado(ocupado)}>Marcar todo listo</button>` : ''}
                                <button id="despachar" type="button" ${deshabilitado(ocupado || estado !== 'LISTO')}>Despachar orden</button>
                            </div>
                        ` : html`<p class="ayuda">Selecciona el pedido para ver sus productos.</p>`}
                    </div>
                </div>
            </article>
        `;
    }

    despuesDeRenderizar() {
        const { orden, detalle, ocupado } = this.estado;
        if (!orden || ocupado) return;
        const siguiente = { PENDIENTE: 'PREPARANDO', PREPARANDO: 'LISTO', LISTO: 'PREPARANDO' };
        this.shadowRoot.querySelectorAll('[data-linea]').forEach(boton => {
            boton.addEventListener('click', () => {
                const p = detalle?.productos[Number(boton.dataset.linea)];
                if (!p || !siguiente[p.estadoPreparacion]) return;
                this.emitir('cafefe:cambiar-estado', { idOrden: orden.idOrden, idOrdenProducto: p.idOrdenProducto, estado: siguiente[p.estadoPreparacion] });
            });
        });
        this.escuchar('#iniciar', 'click', () => this.emitir('cafefe:cambiar-orden', { idOrden: orden.idOrden, estado: 'PREPARANDO' }));
        this.escuchar('#listos', 'click', () => this.emitir('cafefe:cambiar-orden', { idOrden: orden.idOrden, estado: 'LISTO' }));
        this.escuchar('#despachar', 'click', () => this.emitir('cafefe:despachar-orden', orden.idOrden));
        this.escuchar('.cabecera', 'click', () => {
            if (this.estado.ocupado) return;
            this.emitir('cafefe:seleccionar-orden', this.estado.orden.idOrden);
        });
    }
}

customElements.define('cafe-tarjeta-orden', TarjetaOrden);
