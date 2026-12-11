import { useEffect, useState } from "react";
import {
  EncabezadoAplicacion,
  MensajeEstado,
  PiePagina,
  ProteccionSesion,
} from "../componentes/Compartidos";
import { solicitarApi } from "../servicios/api";
import { obtenerFechaBogota } from "../servicios/fechas";

const ESTADOS_EXPORTACION = [
  ["", "Todos los estados"],
  ["pendientes", "Pendientes (recibido, en trámite y pendiente)"],
  ["Respondido", "Respondido"],
  ["Entregado", "Entregado"],
  ["Enterado", "Enterado"],
];

const EVENTOS_AUDITORIA = [
  "radicado_creado",
  "radicado_asignado",
  "documentos_radicado_adjuntados",
  "documento_original_abierto",
  "estado_cambiado",
  "respuesta_enviada",
  "documentos_respuesta_adjuntados",
  "termino_ampliado",
  "regla_respuesta_aplicada",
  "traslado_solicitado",
  "traslado_aprobado",
  "traslado_rechazado",
  "traslado_cancelado",
  "entrega_registrada",
  "entrega_anulada",
  "respuesta_interna_abierta",
  "entrega_acreditada",
  "entrega_estado_restaurado",
  "respuesta_publicada_portal",
  "respuesta_retirada_portal",
];

function obtenerFiltrosIniciales() {
  const hoy = obtenerFechaBogota(new Date()) || new Date().toISOString().slice(0, 10);
  const filtrosPredeterminados = { desde: `${hoy.slice(0, 7)}-01`, hasta: hoy };
  const parametros = new URLSearchParams(window.location.search);
  const desde = parametros.get("desde");
  const hasta = parametros.get("hasta");
  const filtrosAvanzados = {
    estado: parametros.get("estado") || "",
    dependencia_id: parametros.get("dependencia_id") || "",
    tipo_comunicacion: parametros.get("tipo_comunicacion") || "",
    actor_id: parametros.get("actor_id") || "",
    evento: parametros.get("evento") || "",
  };
  if (
    /^\d{4}-\d{2}-\d{2}$/.test(desde || "") &&
    /^\d{4}-\d{2}-\d{2}$/.test(hasta || "") &&
    desde <= hasta
  ) {
    return { desde, hasta, ...filtrosAvanzados };
  }
  return { ...filtrosPredeterminados, ...filtrosAvanzados };
}

function enlaceConsulta(filtros, indicador) {
  const parametros = new URLSearchParams({
    desde: filtros.desde,
    hasta: filtros.hasta,
    indicador,
  });
  return `consultar.html?${parametros.toString()}#resultados-radicados`;
}

function formatearFechaDashboard(fecha) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(fecha || "")) return fecha;
  return new Intl.DateTimeFormat("es-CO", {
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  })
    .format(new Date(`${fecha}T00:00:00Z`))
    .replace(".", "");
}

function parametrosExportacion(filtros) {
  const parametros = new URLSearchParams({
    desde: filtros.desde,
    hasta: filtros.hasta,
  });
  ["estado", "dependencia_id", "tipo_comunicacion", "actor_id", "evento"].forEach((campo) => {
    if (filtros[campo]) parametros.set(campo, filtros[campo]);
  });
  return parametros;
}

export function PaginaDashboardIndicadores() {
  return (
    <ProteccionSesion
      soloAdministrador
      mensajeAccesoRestringido="Solo un administrador puede consultar el dashboard de indicadores."
    >
      {(usuario) => <VistaDashboardIndicadores usuario={usuario} />}
    </ProteccionSesion>
  );
}

function VistaDashboardIndicadores({ usuario }) {
  const [filtros, setFiltros] = useState(obtenerFiltrosIniciales);
  const [filtrosAplicados, setFiltrosAplicados] = useState(filtros);
  const [datos, setDatos] = useState(null);
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState("");
  const [errorFiltros, setErrorFiltros] = useState("");
  const [descargando, setDescargando] = useState(false);
  const [errorExportacion, setErrorExportacion] = useState("");
  const [opcionesFiltros, setOpcionesFiltros] = useState({ dependencias: [], usuarios: [] });
  const [errorOpciones, setErrorOpciones] = useState("");

  useEffect(() => {
    if (usuario.rol !== "administrador") {
      setCargando(false);
      return;
    }
    let activo = true;
    setCargando(true);
    setError("");
    solicitarApi(
      `/api/dashboard/indicadores?desde=${encodeURIComponent(filtrosAplicados.desde)}&hasta=${encodeURIComponent(filtrosAplicados.hasta)}`,
      { cache: "no-store" },
    )
      .then(async (respuesta) => {
        const resultado = await respuesta.json();
        if (activo) setDatos(resultado);
      })
      .catch((fallo) => {
        if (activo) setError(fallo.message);
      })
      .finally(() => {
        if (activo) setCargando(false);
      });
    return () => {
      activo = false;
    };
  }, [filtrosAplicados, usuario.rol]);

  useEffect(() => {
    if (usuario.rol !== "administrador") return;
    let activo = true;
    solicitarApi("/api/dashboard/opciones-exportacion")
      .then(async (respuesta) => {
        const resultado = await respuesta.json();
        if (!activo) return;
        setOpcionesFiltros({
          dependencias: resultado?.dependencias || [],
          usuarios: resultado?.usuarios || [],
        });
      })
      .catch((fallo) => {
        if (activo) setErrorOpciones(fallo.message);
      });
    return () => {
      activo = false;
    };
  }, [usuario.rol]);

  function aplicarFiltros(evento) {
    evento.preventDefault();
    if (filtros.desde > filtros.hasta) {
      setErrorFiltros("La fecha inicial no puede ser posterior a la fecha final.");
      return;
    }
    setErrorFiltros("");
    const url = new URL(window.location.href);
    url.searchParams.set("desde", filtros.desde);
    url.searchParams.set("hasta", filtros.hasta);
    ["estado", "dependencia_id", "tipo_comunicacion", "actor_id", "evento"].forEach((campo) => {
      if (filtros[campo]) url.searchParams.set(campo, filtros[campo]);
      else url.searchParams.delete(campo);
    });
    window.history.replaceState(
      window.history.state,
      "",
      `${url.pathname}${url.search}${url.hash}`,
    );
    setFiltrosAplicados({ ...filtros });
    setErrorExportacion("");
  }

  async function descargarInforme() {
    if (filtros.desde > filtros.hasta) {
      setErrorFiltros("La fecha inicial no puede ser posterior a la fecha final.");
      return;
    }
    setDescargando(true);
    setErrorExportacion("");
    try {
      const parametros = parametrosExportacion(filtros);
      const respuesta = await solicitarApi(`/api/dashboard/exportar.xlsx?${parametros.toString()}`, {
        cache: "no-store",
      });
      const archivo = await respuesta.blob();
      const url = URL.createObjectURL(archivo);
      const enlace = document.createElement("a");
      enlace.href = url;
      enlace.download = `informe_dashboard_${filtros.desde}_${filtros.hasta}.xlsx`;
      document.body.appendChild(enlace);
      enlace.click();
      enlace.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 0);
    } catch (fallo) {
      setErrorExportacion(fallo.message);
    } finally {
      setDescargando(false);
    }
  }

  const indicadores = datos?.indicadores || {};
  const distribuciones = datos?.distribuciones || {
    estados: [],
    comunicaciones: [],
    dependencias: [],
  };

  return (
    <div className="page-dashboard app-page">
      <EncabezadoAplicacion usuario={usuario} pantallaActual="dashboard" />
      <main id="contenido-principal" className="dashboard-main">
        <header className="dashboard-intro">
          <p className="dashboard-kicker">Gestión documental · Administración</p>
          <h1>Dashboard de indicadores</h1>
          <p>
            Consulta el comportamiento global de los radicados y prioriza los
            casos que requieren atención.
          </p>
        </header>

        <section
          className="dashboard-panel dashboard-panel--filters"
          aria-labelledby="dashboard-filtros-titulo"
        >
          <div className="dashboard-section-heading">
            <div>
              <p className="dashboard-kicker">Periodo de análisis</p>
              <h2 id="dashboard-filtros-titulo">Filtrar indicadores</h2>
            </div>
            <p className="dashboard-section-heading__meta">
              Las fechas usan la zona horaria de Bogotá.
            </p>
          </div>
          <form className="dashboard-filtros" onSubmit={aplicarFiltros}>
            <label>
              Desde
              <input
                type="date"
                id="dashboard-desde"
                name="desde"
                value={filtros.desde}
                onChange={(evento) =>
                  setFiltros((actual) => ({ ...actual, desde: evento.target.value }))
                }
                required
              />
            </label>
            <label>
              Hasta
              <input
                type="date"
                id="dashboard-hasta"
                name="hasta"
                value={filtros.hasta}
                onChange={(evento) =>
                  setFiltros((actual) => ({ ...actual, hasta: evento.target.value }))
                }
                required
              />
            </label>
            <button type="submit" className="dashboard-boton-primario" disabled={cargando}>
              {cargando ? "Consultando…" : "Actualizar indicadores"}
            </button>
          </form>
          <div className="dashboard-filtros-avanzados">
            <div>
              <p className="dashboard-kicker">Informe Excel</p>
              <h3>Filtros avanzados</h3>
            </div>
            <div className="dashboard-filtros-avanzados__grid">
              <label>
                Estado
                <select
                  id="dashboard-estado"
                  name="estado"
                  value={filtros.estado}
                  onChange={(evento) =>
                    setFiltros((actual) => ({ ...actual, estado: evento.target.value }))
                  }
                >
                  {ESTADOS_EXPORTACION.map(([valor, etiqueta]) => (
                    <option key={valor || "todos"} value={valor}>{etiqueta}</option>
                  ))}
                </select>
              </label>
              <label>
                Dependencia
                <select
                  id="dashboard-dependencia"
                  name="dependencia_id"
                  value={filtros.dependencia_id}
                  onChange={(evento) =>
                    setFiltros((actual) => ({ ...actual, dependencia_id: evento.target.value }))
                  }
                >
                  <option value="">Todas las dependencias</option>
                  {opcionesFiltros.dependencias.map((dependencia) => (
                    <option key={dependencia.id} value={dependencia.id}>{dependencia.nombre}</option>
                  ))}
                </select>
              </label>
              <label>
                Tipo de comunicación
                <select
                  id="dashboard-tipo-comunicacion"
                  name="tipo_comunicacion"
                  value={filtros.tipo_comunicacion}
                  onChange={(evento) =>
                    setFiltros((actual) => ({ ...actual, tipo_comunicacion: evento.target.value }))
                  }
                >
                  <option value="">Todos los tipos</option>
                  <option value="externa">Externa</option>
                  <option value="interna">Interna</option>
                </select>
              </label>
              <label>
                Usuario o actor
                <select
                  id="dashboard-actor"
                  name="actor_id"
                  value={filtros.actor_id}
                  onChange={(evento) =>
                    setFiltros((actual) => ({ ...actual, actor_id: evento.target.value }))
                  }
                >
                  <option value="">Todos los usuarios</option>
                  {opcionesFiltros.usuarios.map((usuarioOpcion) => (
                    <option key={usuarioOpcion.id} value={usuarioOpcion.id}>
                      {usuarioOpcion.nombre} ({usuarioOpcion.rol})
                    </option>
                  ))}
                </select>
              </label>
              <label>
                Evento de auditoría
                <select
                  id="dashboard-evento"
                  name="evento"
                  value={filtros.evento}
                  onChange={(evento) =>
                    setFiltros((actual) => ({ ...actual, evento: evento.target.value }))
                  }
                >
                  <option value="">Todos los eventos</option>
                  {EVENTOS_AUDITORIA.map((evento) => (
                    <option key={evento} value={evento}>{evento}</option>
                  ))}
                </select>
              </label>
            </div>
            <p className="dashboard-filtros-avanzados__ayuda">
              El informe Excel usa las selecciones actuales y conserva la trazabilidad de los radicados seleccionados.
            </p>
          </div>
          <div className="dashboard-exportacion">
            <button
              type="button"
              className="dashboard-boton-exportar"
              onClick={descargarInforme}
              disabled={cargando || !datos || descargando}
            >
              {descargando ? "Generando informe…" : "Descargar informe Excel"}
            </button>
            <p>Incluye resumen, radicados, auditoría y alertas en hojas separadas.</p>
          </div>
          {errorOpciones && <p className="dashboard-advertencia" role="status">{errorOpciones}</p>}
          {errorExportacion && <p className="dashboard-error" role="alert">{errorExportacion}</p>}
          {errorFiltros && <p className="dashboard-error" role="alert">{errorFiltros}</p>}
        </section>

        {error && <MensajeEstado tono="error">{error}</MensajeEstado>}
        {cargando && !datos && <MensajeEstado>Consultando indicadores…</MensajeEstado>}

        {datos && !error && (
          <>
            <section
              className="dashboard-panel dashboard-panel--summary"
              aria-labelledby="dashboard-resumen-titulo"
            >
              <div className="dashboard-section-heading">
                <div>
                  <p className="dashboard-kicker">Resumen global</p>
                  <h2 id="dashboard-resumen-titulo">Indicadores principales</h2>
                </div>
                <p className="dashboard-section-heading__meta dashboard-periodo">
                  {formatearFechaDashboard(datos.filtros.desde)} –{" "}
                  {formatearFechaDashboard(datos.filtros.hasta)}
                </p>
              </div>
              <div className="dashboard-indicadores" aria-label="Indicadores globales">
                <div className="dashboard-indicadores-grupo">
                  <h3>Flujo general</h3>
                  <div className="dashboard-indicadores-grupo__grid">
                    <TarjetaIndicador
                      etiqueta="Radicados recibidos"
                      valor={indicadores.total}
                      href={enlaceConsulta(filtrosAplicados, "total")}
                    />
                    <TarjetaIndicador
                      etiqueta="Pendientes"
                      valor={indicadores.pendientes}
                      variante="azul"
                      href={enlaceConsulta(filtrosAplicados, "pendientes")}
                    />
                    <TarjetaIndicador
                      etiqueta="Respondidos"
                      valor={indicadores.respondidos}
                      variante="verde"
                      href={enlaceConsulta(filtrosAplicados, "respondidos")}
                    />
                    <TarjetaIndicador
                      etiqueta="Entregados"
                      valor={indicadores.entregados}
                      variante="verde"
                      href={enlaceConsulta(filtrosAplicados, "entregados")}
                    />
                  </div>
                </div>
                <div className="dashboard-indicadores-grupo">
                  <h3>Atención requerida</h3>
                  <div className="dashboard-indicadores-grupo__grid">
                    <TarjetaIndicador
                      etiqueta="Por vencer"
                      valor={indicadores.por_vencer}
                      variante="amarillo"
                      href={enlaceConsulta(filtrosAplicados, "por_vencer")}
                    />
                    <TarjetaIndicador
                      etiqueta="Vencidos"
                      valor={indicadores.vencidos}
                      variante="rojo"
                      href={enlaceConsulta(filtrosAplicados, "vencidos")}
                    />
                    <TarjetaIndicador
                      etiqueta="Traslados pendientes"
                      valor={indicadores.traslados_pendientes}
                      variante="morado"
                      href={enlaceConsulta(filtrosAplicados, "traslados_pendientes")}
                    />
                    <TarjetaIndicador
                      etiqueta="Respuestas externas"
                      valor={indicadores.respuestas_externas}
                      href={enlaceConsulta(filtrosAplicados, "respuestas_externas")}
                    />
                  </div>
                </div>
              </div>
            </section>

            <div className="dashboard-distribuciones">
              <Distribucion titulo="Radicados por estado" datos={distribuciones.estados} />
              <Distribucion titulo="Por tipo de comunicación" datos={distribuciones.comunicaciones} />
              <Distribucion titulo="Por dependencia destino" datos={distribuciones.dependencias} />
            </div>
          </>
        )}
      </main>
      <PiePagina />
    </div>
  );
}

function TarjetaIndicador({ etiqueta, valor = 0, variante = "azul", href }) {
  return (
    <article className={`dashboard-indicador dashboard-indicador--${variante}`}>
      <span>{etiqueta}</span>
      <strong>{valor}</strong>
      <a className="dashboard-boton-secundario" href={href}>
        Ver radicados
      </a>
    </article>
  );
}

function Distribucion({ titulo, datos }) {
  const maximo = Math.max(...datos.map(({ valor }) => valor), 1);
  const idTitulo = `dashboard-distribucion-${titulo
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")}`;
  return (
    <section className="dashboard-distribucion" aria-labelledby={idTitulo}>
      <h2 id={idTitulo}>{titulo}</h2>
      {datos.length ? (
        <ul>
          {datos.map(({ etiqueta, valor }) => (
            <li key={etiqueta}>
              <div className="dashboard-distribucion__texto">
                <span>{etiqueta}</span>
                <strong>{valor}</strong>
              </div>
              <span className="dashboard-barra" aria-hidden="true">
                <span style={{ width: `${(valor / maximo) * 100}%` }} />
              </span>
            </li>
          ))}
        </ul>
      ) : (
        <p>No hay datos para el periodo seleccionado.</p>
      )}
    </section>
  );
}
