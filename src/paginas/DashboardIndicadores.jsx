import { useEffect, useState } from "react";
import {
  EncabezadoAplicacion,
  MensajeEstado,
  PiePagina,
  ProteccionSesion,
} from "../componentes/Compartidos";
import { solicitarApi } from "../servicios/api";
import { obtenerFechaBogota } from "../servicios/fechas";

function obtenerFiltrosIniciales() {
  const hoy = obtenerFechaBogota(new Date()) || new Date().toISOString().slice(0, 10);
  const filtrosPredeterminados = { desde: `${hoy.slice(0, 7)}-01`, hasta: hoy };
  const parametros = new URLSearchParams(window.location.search);
  const desde = parametros.get("desde");
  const hasta = parametros.get("hasta");
  if (
    /^\d{4}-\d{2}-\d{2}$/.test(desde || "") &&
    /^\d{4}-\d{2}-\d{2}$/.test(hasta || "") &&
    desde <= hasta
  ) {
    return { desde, hasta };
  }
  return filtrosPredeterminados;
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
    window.history.replaceState(
      window.history.state,
      "",
      `${url.pathname}${url.search}${url.hash}`,
    );
    setFiltrosAplicados({ ...filtros });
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
