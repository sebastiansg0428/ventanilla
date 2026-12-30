import { useEffect, useState } from "react";
import {
  EncabezadoAplicacion,
  MensajeEstado,
  PiePagina,
  ProteccionSesion,
} from "../componentes/Compartidos";
import { solicitarApi } from "../servicios/api";
import { ETIQUETAS_EVENTO } from "../servicios/eventos-radicado";
import { obtenerFechaBogota } from "../servicios/fechas";

const ESTADOS_EXPORTACION = [
  ["", "Todos los estados"],
  ["pendientes", "Pendientes (recibido, en trámite y pendiente)"],
  ["Respondido", "Respondido"],
  ["Entregado", "Entregado"],
  ["Enterado", "Enterado"],
];

// En el filtro conviven dos eventos que el expediente nombra igual.
const EVENTOS_AUDITORIA = Object.entries({
  ...ETIQUETAS_EVENTO,
  entrega_estado_restaurado: "Estado restaurado tras anular la entrega",
});

const TIPOS_COMUNICACION = { interna: "Interna", externa: "Externa" };
// Estos filtros cambian los indicadores; los del informe solo cambian el Excel.
const CAMPOS_INFORME = ["estado", "actor_id", "evento"];
const CAMPOS_OPCIONALES = [
  "estado",
  "dependencia_id",
  "tipo_comunicacion",
  "actor_id",
  "evento",
];
const DEPENDENCIAS_VISIBLES = 8;

function obtenerPeriodosRapidos() {
  const hoy = obtenerFechaBogota(new Date());
  const [ano, mes] = hoy.split("-").map(Number);
  const finMesAnterior = new Date(Date.UTC(ano, mes - 1, 0)).toISOString().slice(0, 10);
  return [
    { etiqueta: "Este mes", desde: `${hoy.slice(0, 7)}-01`, hasta: hoy },
    {
      etiqueta: "Mes anterior",
      desde: `${finMesAnterior.slice(0, 7)}-01`,
      hasta: finMesAnterior,
    },
    { etiqueta: "Este año", desde: `${ano}-01-01`, hasta: hoy },
  ];
}

function obtenerFiltrosIniciales() {
  const parametros = new URLSearchParams(window.location.search);
  const desde = parametros.get("desde");
  const hasta = parametros.get("hasta");
  const dependencia = parametros.get("dependencia_id") || "";
  const tipo = parametros.get("tipo_comunicacion") || "";
  const opcionales = {
    estado: parametros.get("estado") || "",
    dependencia_id: /^[1-9]\d*$/.test(dependencia) ? dependencia : "",
    tipo_comunicacion: Object.hasOwn(TIPOS_COMUNICACION, tipo) ? tipo : "",
    actor_id: parametros.get("actor_id") || "",
    evento: parametros.get("evento") || "",
  };
  if (
    /^\d{4}-\d{2}-\d{2}$/.test(desde || "") &&
    /^\d{4}-\d{2}-\d{2}$/.test(hasta || "") &&
    desde <= hasta
  ) {
    return { desde, hasta, ...opcionales };
  }
  const [esteMes] = obtenerPeriodosRapidos();
  return { desde: esteMes.desde, hasta: esteMes.hasta, ...opcionales };
}

function crearParametros(filtros, campos) {
  const parametros = new URLSearchParams({ desde: filtros.desde, hasta: filtros.hasta });
  campos.forEach((campo) => {
    if (filtros[campo]) parametros.set(campo, filtros[campo]);
  });
  return parametros;
}

function enlaceConsulta(filtros, indicador) {
  const parametros = crearParametros(filtros, []);
  parametros.set("indicador", indicador);
  ["dependencia_id", "tipo_comunicacion"].forEach((campo) => {
    if (filtros[campo]) parametros.set(campo, filtros[campo]);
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
    .replace(".", "")
    .replaceAll(" de ", " ");
}

const formatearCantidad = (valor) => Number(valor || 0).toLocaleString("es-CO");

function formatearPorcentaje(valor, total) {
  const porcentaje = (valor / total) * 100;
  if (porcentaje > 0 && porcentaje < 1) return "menos del 1 %";
  return `${Math.round(porcentaje)} %`;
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
  const [informeAbierto] = useState(() => CAMPOS_INFORME.some((campo) => filtros[campo]));
  const [intento, setIntento] = useState(0);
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
    const parametros = crearParametros(filtrosAplicados, [
      "dependencia_id",
      "tipo_comunicacion",
    ]);
    solicitarApi(`/api/dashboard/indicadores?${parametros.toString()}`, {
      cache: "no-store",
    })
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
  }, [filtrosAplicados, intento, usuario.rol]);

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

  function cambiarFiltro(evento) {
    const { name, value } = evento.target;
    setFiltros((actual) => ({ ...actual, [name]: value }));
  }

  // Dependencia y tipo se aplican al elegirlos; las fechas a medio editar se conservan.
  function cambiarAlcance(evento) {
    const { name, value } = evento.target;
    const { desde, hasta } = filtrosAplicados;
    aplicar({ ...filtros, desde, hasta, [name]: value }, { ...filtros, [name]: value });
  }

  function aplicar(nuevos, enFormulario = nuevos) {
    setErrorFiltros("");
    const url = new URL(window.location.href);
    url.searchParams.set("desde", nuevos.desde);
    url.searchParams.set("hasta", nuevos.hasta);
    CAMPOS_OPCIONALES.forEach((campo) => {
      if (nuevos[campo]) url.searchParams.set(campo, nuevos[campo]);
      else url.searchParams.delete(campo);
    });
    window.history.replaceState(
      window.history.state,
      "",
      `${url.pathname}${url.search}${url.hash}`,
    );
    setFiltros(enFormulario);
    setFiltrosAplicados(nuevos);
    setErrorExportacion("");
  }

  function aplicarFiltros(evento) {
    evento.preventDefault();
    if (filtros.desde > filtros.hasta) {
      setErrorFiltros("La fecha inicial no puede ser posterior a la fecha final.");
      return;
    }
    aplicar({ ...filtros });
  }

  async function descargarInforme() {
    setDescargando(true);
    setErrorExportacion("");
    try {
      // Periodo, dependencia y tipo son los aplicados: el archivo coincide con la pantalla.
      const parametros = crearParametros(
        {
          ...filtrosAplicados,
          estado: filtros.estado,
          actor_id: filtros.actor_id,
          evento: filtros.evento,
        },
        CAMPOS_OPCIONALES,
      );
      const respuesta = await solicitarApi(`/api/dashboard/exportar.xlsx?${parametros.toString()}`, {
        cache: "no-store",
      });
      const archivo = await respuesta.blob();
      const url = URL.createObjectURL(archivo);
      const enlace = document.createElement("a");
      enlace.href = url;
      enlace.download = `informe_dashboard_${filtrosAplicados.desde}_${filtrosAplicados.hasta}.xlsx`;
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
  const periodos = obtenerPeriodosRapidos();
  const periodoActivo = periodos.find(
    ({ desde, hasta }) =>
      desde === filtrosAplicados.desde && hasta === filtrosAplicados.hasta,
  );
  const hayFechasSinAplicar =
    filtros.desde !== filtrosAplicados.desde || filtros.hasta !== filtrosAplicados.hasta;
  const filtrosInforme = CAMPOS_INFORME.filter((campo) => filtros[campo]).length;
  const dependenciaListada = opcionesFiltros.dependencias.some(
    ({ id }) => String(id) === filtros.dependencia_id,
  );
  const nombreDependencia = opcionesFiltros.dependencias.find(
    ({ id }) => String(id) === filtrosAplicados.dependencia_id,
  )?.nombre;
  const alcance = [
    `Recibidos del ${formatearFechaDashboard(filtrosAplicados.desde)} al ${formatearFechaDashboard(filtrosAplicados.hasta)}`,
    filtrosAplicados.dependencia_id && (nombreDependencia || "Dependencia seleccionada"),
    filtrosAplicados.tipo_comunicacion &&
      `Comunicación ${filtrosAplicados.tipo_comunicacion}`,
  ]
    .filter(Boolean)
    .join(" · ");

  return (
    <div className="page-dashboard app-page">
      <EncabezadoAplicacion usuario={usuario} pantallaActual="dashboard" />
      <main id="contenido-principal" className="dashboard-main">
        <header className="dashboard-intro">
          <h1>Dashboard de indicadores</h1>
        </header>

        <section className="dashboard-panel dashboard-panel--filters" aria-label="Filtrar indicadores">
          <div className="dashboard-periodos" role="group" aria-label="Periodos rápidos">
            {periodos.map((periodo) => (
              <button
                key={periodo.etiqueta}
                type="button"
                aria-pressed={periodo === periodoActivo}
                onClick={() =>
                  aplicar({ ...filtros, desde: periodo.desde, hasta: periodo.hasta })
                }
              >
                {periodo.etiqueta}
              </button>
            ))}
          </div>
          <form className="dashboard-filtros" onSubmit={aplicarFiltros}>
            <label>
              Desde
              <input
                type="date"
                id="dashboard-desde"
                name="desde"
                value={filtros.desde}
                onChange={cambiarFiltro}
                aria-invalid={errorFiltros ? true : undefined}
                aria-describedby={errorFiltros ? "dashboard-error-filtros" : undefined}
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
                onChange={cambiarFiltro}
                aria-invalid={errorFiltros ? true : undefined}
                aria-describedby={errorFiltros ? "dashboard-error-filtros" : undefined}
                required
              />
            </label>
            <label>
              Dependencia
              <select
                id="dashboard-dependencia"
                name="dependencia_id"
                value={filtros.dependencia_id}
                onChange={cambiarAlcance}
              >
                <option value="">Todas las dependencias</option>
                {filtros.dependencia_id && !dependenciaListada && (
                  <option value={filtros.dependencia_id}>Dependencia seleccionada</option>
                )}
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
                onChange={cambiarAlcance}
              >
                <option value="">Todos los tipos</option>
                {Object.entries(TIPOS_COMUNICACION).map(([valor, etiqueta]) => (
                  <option key={valor} value={valor}>{etiqueta}</option>
                ))}
              </select>
            </label>
            <button type="submit" className="dashboard-boton-primario" disabled={cargando}>
              {cargando ? "Consultando…" : "Actualizar indicadores"}
            </button>
          </form>
          <p className="dashboard-cambios" role="status">
            {hayFechasSinAplicar
              ? "Hay fechas sin aplicar. Pulsa «Actualizar indicadores» para verlas."
              : ""}
          </p>
          {errorOpciones && <p className="dashboard-advertencia" role="status">{errorOpciones}</p>}
          {errorFiltros && (
            <p id="dashboard-error-filtros" className="dashboard-error" role="alert">
              {errorFiltros}
            </p>
          )}
        </section>

        {error && (
          <div className="dashboard-fallo">
            <MensajeEstado tono="error">{error}</MensajeEstado>
            <button
              type="button"
              className="dashboard-boton-secundario"
              onClick={() => setIntento((valor) => valor + 1)}
            >
              Reintentar
            </button>
          </div>
        )}
        {cargando && !datos && <MensajeEstado>Consultando indicadores…</MensajeEstado>}

        {datos && !error && (
          <div className="dashboard-resultados" aria-busy={cargando}>
            <section className="dashboard-panel" aria-labelledby="dashboard-atencion-titulo">
              <div className="dashboard-section-heading">
                <h2 id="dashboard-atencion-titulo">Atención requerida</h2>
                <p className="dashboard-periodo">{alcance}</p>
              </div>
              <div className="dashboard-atencion">
                <Indicador
                  clave="vencidos"
                  etiqueta="Vencidos"
                  valor={indicadores.vencidos}
                  ayuda="Superaron su fecha límite sin respuesta."
                  filtros={filtrosAplicados}
                />
                <Indicador
                  clave="por_vencer"
                  etiqueta="Por vencer"
                  valor={indicadores.por_vencer}
                  ayuda="Les quedan 3 días o menos de plazo."
                  filtros={filtrosAplicados}
                />
                <Indicador
                  clave="traslados_pendientes"
                  etiqueta="Traslados pendientes"
                  valor={indicadores.traslados_pendientes}
                  ayuda="Esperan la decisión de Ventanilla."
                  filtros={filtrosAplicados}
                />
              </div>
              <p className="dashboard-nota">
                Solo se cuentan radicados recibidos en este periodo. Para ver vencidos
                anteriores, amplía las fechas.
                {filtrosAplicados.dependencia_id &&
                  " Se incluyen los enviados a todas las dependencias."}
              </p>
            </section>

            <AvancePeriodo indicadores={indicadores} filtros={filtrosAplicados} />

            <div className="dashboard-distribuciones">
              <Distribucion titulo="Radicados por estado" datos={distribuciones.estados} />
              <Distribucion titulo="Por tipo de comunicación" datos={distribuciones.comunicaciones} />
              <Distribucion titulo="Por dependencia destino" datos={distribuciones.dependencias} />
            </div>
          </div>
        )}

        <section
          className="dashboard-panel dashboard-informe"
          aria-labelledby="dashboard-informe-titulo"
        >
          <div className="dashboard-exportacion">
            <div>
              <h2 id="dashboard-informe-titulo">Informe Excel</h2>
              <p>
                Usa el periodo, la dependencia y el tipo aplicados arriba. Incluye resumen,
                radicados, auditoría y alertas en hojas separadas.
              </p>
            </div>
            <button
              type="button"
              className="dashboard-boton-exportar"
              onClick={descargarInforme}
              disabled={cargando || !datos || descargando}
            >
              {descargando ? "Generando informe…" : "Descargar informe Excel"}
            </button>
          </div>
          <details className="dashboard-filtros-avanzados" open={informeAbierto}>
            <summary>
              Filtrar el informe
              {filtrosInforme > 0 && ` (${filtrosInforme} ${filtrosInforme === 1 ? "activo" : "activos"})`}
            </summary>
            <p className="dashboard-filtros-avanzados__ayuda">
              Estos filtros solo cambian el archivo, no los indicadores de la pantalla.
            </p>
            <div className="dashboard-filtros-avanzados__grid">
              <label>
                Estado
                <select
                  id="dashboard-estado"
                  name="estado"
                  value={filtros.estado}
                  onChange={cambiarFiltro}
                >
                  {ESTADOS_EXPORTACION.map(([valor, etiqueta]) => (
                    <option key={valor || "todos"} value={valor}>{etiqueta}</option>
                  ))}
                </select>
              </label>
              <label>
                Usuario o actor
                <select
                  id="dashboard-actor"
                  name="actor_id"
                  value={filtros.actor_id}
                  onChange={cambiarFiltro}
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
                  onChange={cambiarFiltro}
                >
                  <option value="">Todos los eventos</option>
                  {EVENTOS_AUDITORIA.map(([valor, etiqueta]) => (
                    <option key={valor} value={valor}>{etiqueta}</option>
                  ))}
                </select>
              </label>
            </div>
          </details>
          {errorExportacion && <p className="dashboard-error" role="alert">{errorExportacion}</p>}
        </section>
      </main>
      <PiePagina />
    </div>
  );
}

function Indicador({ clave, etiqueta, valor = 0, ayuda, filtros }) {
  const id = `dashboard-indicador-${clave}`;
  return (
    <article
      className={`dashboard-indicador dashboard-indicador--${clave}`}
      data-vacio={valor === 0 || undefined}
    >
      <strong>{formatearCantidad(valor)}</strong>
      <span id={id}>{etiqueta}</span>
      {ayuda && <small>{ayuda}</small>}
      <a href={enlaceConsulta(filtros, clave)} aria-describedby={id}>
        Ver radicados
      </a>
    </article>
  );
}

function AvancePeriodo({ indicadores, filtros }) {
  const { total = 0, pendientes = 0, respondidos = 0, entregados = 0 } = indicadores;
  const partes = [
    { clave: "pendientes", etiqueta: "Pendientes", valor: pendientes },
    { clave: "respondidos", etiqueta: "Respondidos", valor: respondidos },
    { clave: "entregados", etiqueta: "Entregados", valor: entregados },
    // Por ejemplo, Enterado: sin esta parte la barra no sumaría el total.
    {
      clave: "otros",
      etiqueta: "Otros estados",
      valor: Math.max(0, total - pendientes - respondidos - entregados),
    },
  ];
  const visibles = partes.filter(({ valor }) => valor > 0);
  const describir = ({ etiqueta, valor }) =>
    `${etiqueta}: ${formatearCantidad(valor)} (${formatearPorcentaje(valor, total)})`;
  return (
    <section className="dashboard-panel" aria-labelledby="dashboard-avance-titulo">
      <div className="dashboard-section-heading">
        <h2 id="dashboard-avance-titulo">Avance del periodo</h2>
        <Indicador
          clave="total"
          etiqueta="Radicados recibidos"
          valor={total}
          filtros={filtros}
        />
      </div>
      {total > 0 ? (
        <div className="dashboard-avance" role="img" aria-label={visibles.map(describir).join(", ")}>
          {visibles.map((parte) => (
            <span
              key={parte.clave}
              className={`dashboard-avance__parte dashboard-parte--${parte.clave}`}
              style={{ flexGrow: parte.valor }}
              title={describir(parte)}
            />
          ))}
        </div>
      ) : (
        <p className="dashboard-vacio">
          No se recibieron radicados con estos filtros. Prueba con otras fechas o quita
          un filtro.
        </p>
      )}
      <div className="dashboard-desglose">
        {partes.slice(0, 3).map((parte) => (
          <Indicador
            key={parte.clave}
            clave={parte.clave}
            etiqueta={parte.etiqueta}
            valor={parte.valor}
            ayuda={total > 0 ? `${formatearPorcentaje(parte.valor, total)} de lo recibido` : ""}
            filtros={filtros}
          />
        ))}
        {partes[3].valor > 0 && (
          <article className="dashboard-indicador dashboard-indicador--otros">
            <strong>{formatearCantidad(partes[3].valor)}</strong>
            <span>{partes[3].etiqueta}</span>
            <small>{`${formatearPorcentaje(partes[3].valor, total)} de lo recibido`}</small>
          </article>
        )}
        <Indicador
          clave="respuestas_externas"
          etiqueta="Respuestas externas"
          valor={indicadores.respuestas_externas}
          ayuda="Externos con respuesta registrada."
          filtros={filtros}
        />
      </div>
    </section>
  );
}

function Distribucion({ titulo, datos }) {
  const [completa, setCompleta] = useState(false);
  const maximo = Math.max(...datos.map(({ valor }) => valor), 1);
  const visibles = completa ? datos : datos.slice(0, DEPENDENCIAS_VISIBLES);
  const idTitulo = `dashboard-distribucion-${titulo
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")}`;
  return (
    <section className="dashboard-distribucion" aria-labelledby={idTitulo}>
      <h2 id={idTitulo}>{titulo}</h2>
      {datos.length ? (
        <ul id={`${idTitulo}-lista`}>
          {visibles.map(({ etiqueta, valor }) => (
            <li key={etiqueta}>
              <div className="dashboard-distribucion__texto">
                <span>{etiqueta}</span>
                <strong>{formatearCantidad(valor)}</strong>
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
      {datos.length > DEPENDENCIAS_VISIBLES && (
        <button
          type="button"
          className="dashboard-boton-secundario"
          aria-expanded={completa}
          aria-controls={`${idTitulo}-lista`}
          onClick={() => setCompleta((valor) => !valor)}
        >
          {completa ? `Ver solo ${DEPENDENCIAS_VISIBLES}` : `Ver las ${datos.length}`}
        </button>
      )}
    </section>
  );
}
