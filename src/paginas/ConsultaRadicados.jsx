import {
  Fragment,
  memo,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { flushSync } from "react-dom";
import {
  EncabezadoAplicacion,
  PiePagina,
  ProteccionSesion,
  MensajeEstado,
  CeldaAdaptable,
} from "../componentes/Compartidos";
import { solicitarApi } from "../servicios/api";
import { ETIQUETAS_EVENTO } from "../servicios/eventos-radicado";
import { crearPdfComprobante } from "../servicios/comprobante";
import { BandejaTraslados, SolicitudTraslado } from "../componentes/Traslados";
import { ResumenTraslados } from "../componentes/ResumenTraslados";
import { SeguimientoEntrega } from "../componentes/SeguimientoEntrega";
import {
  RespuestasInternas,
  TrazabilidadInterna,
} from "../componentes/RespuestasInternas";
import {
  obtenerFechaBogota,
  obtenerDiaRadicacion,
  formatearFechaDia,
  formatearFechaRadicacion,
  formatearFechaHoraLocalBogota,
  formatearFechaHoraUtcBogota,
} from "../servicios/fechas";
import { CampoMotivoExcepcion } from "../componentes/CampoMotivoExcepcion";
import { CampoRespuesta } from "../componentes/CampoRespuesta";
import {
  NOMBRES_PLANTILLA,
  PLANTILLAS_RESPUESTA,
  crearTextoPlantilla,
  dependenciaQueResponde,
  espaciosPendientes,
} from "../servicios/plantillas-respuesta";

const ESTADOS_POSIBLES = ["Recibido", "En trámite", "Pendiente"];
const INDICADORES_DASHBOARD = [
  "total",
  "pendientes",
  "respondidos",
  "entregados",
  "por_vencer",
  "vencidos",
  "traslados_pendientes",
  "respuestas_externas",
];
const ETIQUETAS_INDICADOR = {
  total: "Todos los radicados",
  pendientes: "Pendientes",
  respondidos: "Respondidos",
  entregados: "Entregados",
  por_vencer: "Por vencer",
  vencidos: "Vencidos",
  traslados_pendientes: "Traslados pendientes",
  respuestas_externas: "Respuestas externas",
};
const ALCANCES_DEPENDENCIA = ["todos", "recibidos", "enviados", "asignados"];
const ETIQUETAS_ALCANCE_DEPENDENCIA = {
  todos: "Todos",
  recibidos: "Recibidos / destino",
  enviados: "Enviados / remitente",
  asignados: "Asignados / seguimiento",
};
const LIMITE_ALERTAS = 5;
const requiereRespuesta = (radicado) =>
  radicado.requiere_respuesta !== false && radicado.requiere_respuesta !== 0;
const esFinal = (radicado) =>
  ["Respondido", "Entregado", "Enterado"].includes(radicado.estado);
const estadosParaRadicado = (radicado, usuario) => {
  if (esGlobalRespuestaNoResponsable(radicado, usuario)) {
    const estadoActual = radicado.estado || "Recibido";
    return estadoActual === "Recibido" ? ["Recibido"] : [estadoActual];
  }
  const rol = usuario.rol;
  const restringirInformativo =
    ["funcionario", "ventanilla"].includes(rol) && !requiereRespuesta(radicado);
  const estadosBase = restringirInformativo ? ["Recibido"] : ESTADOS_POSIBLES;
  const estadoActual = radicado.estado || "Recibido";
  return [
    ...estadosBase.filter(
      (estado) =>
        estado !== "Recibido" || normalizarTexto(estadoActual) === "recibido",
    ),
    ...(!requiereRespuesta(radicado) ? ["Enterado"] : []),
    ...(![...estadosBase, "Enterado"].includes(estadoActual)
      ? [estadoActual]
      : []),
  ];
};
const claveEstado = (radicado) =>
  `${radicado.numero_radicado}-${radicado.radicado_dependencia_id || "single"}`;
const normalizarTexto = (valor) =>
  String(valor || "")
    // normalize es un método integrado de JavaScript para normalizar tildes.
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();
const esCierreInformativo = (evento, radicado) =>
  evento.event_type === "estado_cambiado" &&
  normalizarTexto(evento.valor_nuevo) === "enterado" &&
  !requiereRespuesta(radicado);
const obtenerTipoComunicacion = (radicado) => {
  const valor = normalizarTexto(
    radicado.tipo_comunicacion || radicado.tipo_documento,
  );
  return valor.includes("interna")
    ? "interna"
    : valor.includes("externa")
      ? "externa"
      : "sin-tipo";
};
const esGlobal = (radicado) => Number(radicado?.destino_todas_dependencias) === 1;
const esGlobalConRespuesta = (radicado) =>
  esGlobal(radicado) &&
  requiereRespuesta(radicado) &&
  Number(radicado?.dependencia_responsable_id) > 0;
const esGlobalRespuestaNoResponsable = (radicado, usuario) =>
  usuario?.rol === "funcionario" &&
  esGlobalConRespuesta(radicado) &&
  Number(usuario.dependencia_id) !== Number(radicado.dependencia_responsable_id);
const puedeVerRespuestaGlobal = (radicado, usuario) =>
  !esGlobalConRespuesta(radicado) ||
  ["administrador", "ventanilla"].includes(usuario.rol) ||
  Number(usuario.dependencia_id) === Number(radicado.dependencia_responsable_id);
const destinoRadicado = (radicado) =>
  esGlobal(radicado) ? "Todas las dependencias" : radicado.dependencia_destino;
const CLASES_FILA_PLAZO = {
  vencido: "fila-plazo fila-plazo--vencido",
  alerta: "fila-plazo fila-plazo--por-vencer",
};
const estadoRespuestaRadicado = (radicado) =>
  radicado.global_agrupado
    ? radicado.resumen_global?.estado_global || radicado.estado
    : radicado.estado;
// Los hacen Ventanilla o el Administrador: nunca tienen dependencia.
const EVENTOS_PIN = new Set(["comprobante_pin_consultado", "pin_portal_generado"]);
const DESCRIPCIONES_EVENTO = {
  radicado_creado: "Se registró el ingreso del documento al sistema.",
  radicado_asignado: "El expediente quedó asignado a la dependencia indicada.",
  documentos_radicado_adjuntados:
    "Se incorporaron documentos originales al expediente.",
  documento_original_abierto:
    "La dependencia abrió correctamente el documento original.",
  estado_cambiado: "Se actualizó el estado del expediente.",
  respuesta_enviada: "Se registró la respuesta institucional.",
  documentos_respuesta_adjuntados:
    "Se incorporaron documentos de soporte de la respuesta.",
  termino_ampliado: "Se amplió la fecha límite de respuesta.",
  regla_respuesta_aplicada:
    "Se configuró la regla de respuesta al registrar el radicado.",
  traslado_solicitado:
    "La dependencia solicitó la revisión de su asignación; el plazo continúa.",
  traslado_aprobado:
    "El control central cambió la dependencia responsable sin reiniciar plazos.",
  traslado_rechazado: "La dependencia de origen conserva la responsabilidad.",
  traslado_cancelado: "El expediente finalizó antes de resolver la solicitud.",
  entrega_registrada: "Se registró una actuación manual de envío o entrega.",
  entrega_acreditada:
    "Ventanilla Única confirmó la entrega final de la respuesta al ciudadano.",
  entrega_anulada: "Se anuló la entrega final; su evidencia se conserva.",
  entrega_estado_restaurado:
    "El estado del radicado volvió a Respondido porque la entrega final fue anulada.",
  respuesta_interna_abierta:
    "La dependencia de origen abrió la respuesta interna y confirmó su entrega.",
  dependencia_responsable_corregida:
    "Se corrigió la dependencia responsable del global antes de su respuesta.",
  comprobante_pin_consultado:
    "Se abrió el comprobante con el PIN de consulta del ciudadano.",
  pin_portal_generado:
    "El Administrador generó un PIN de consulta para el ciudadano.",
};
function presentarFechaEvento(evento) {
  if (evento.ocurrido_en_utc) {
    const fechaUtc = new Date(
      `${String(evento.ocurrido_en_utc).replace(" ", "T")}Z`,
    );
    return Number.isNaN(fechaUtc.getTime())
      ? "Fecha UTC inválida"
      : new Intl.DateTimeFormat("es-CO", {
          timeZone: "America/Bogota",
          dateStyle: "medium",
          timeStyle: "medium",
        }).format(fechaUtc);
  }
  return evento.creado_en
    ? `${evento.creado_en} · zona horaria histórica no confirmada`
    : "Fecha histórica no disponible";
}
const nombreActor = (evento) =>
  evento.actor_name ||
  (evento.usuario
    ? /^\d+$/.test(String(evento.usuario))
      ? "Usuario histórico sin nombre registrado"
      : `Referencia histórica: ${evento.usuario}`
    : null) ||
  "No identificado en el registro histórico";
const CONTEXTO_DEPENDENCIA = {
  radicado_creado: "Dependencia destinataria",
  radicado_asignado: "Dependencia destinataria",
  documentos_radicado_adjuntados: "Dependencia destinataria",
  documento_original_abierto: "Dependencia que abrió el documento",
  estado_cambiado: "Dependencia responsable",
  respuesta_enviada: "Dependencia que respondió",
  documentos_respuesta_adjuntados: "Dependencia que respondió",
  traslado_solicitado: "Oficina que solicita el traslado",
  traslado_aprobado: "Oficina de origen del traslado",
  traslado_rechazado: "Oficina de origen del traslado",
  traslado_cancelado: "Oficina de origen del traslado",
  respuesta_interna_abierta: "Dependencia de origen que abrió la respuesta",
};
const ETIQUETAS_ROL = {
  ventanilla: "Ventanilla Única",
  administrador: "Administrador",
  funcionario: "Funcionario de dependencia",
};
const esEventoEntrega = (evento) =>
  [
    "entrega_registrada",
    "entrega_acreditada",
    "entrega_anulada",
    "entrega_estado_restaurado",
  ].includes(evento.event_type);

function obtenerFiltrosInicialesConsulta() {
  const parametros = new URLSearchParams(window.location.search);
  const indicador = parametros.get("indicador");
  const desde = parametros.get("desde");
  const hasta = parametros.get("hasta");
  const dependenciaId = parametros.get("dependencia_id");
  const comunicacion = parametros.get("tipo_comunicacion");
  return {
    dependenciaId: /^[1-9]\d*$/.test(dependenciaId || "") ? dependenciaId : "",
    comunicacion: ["interna", "externa"].includes(comunicacion) ? comunicacion : "",
    indicador: INDICADORES_DASHBOARD.includes(indicador) ? indicador : "total",
    desde: /^\d{4}-\d{2}-\d{2}$/.test(desde || "") ? desde : "",
    hasta: /^\d{4}-\d{2}-\d{2}$/.test(hasta || "") ? hasta : "",
  };
}
function identidadActor(evento) {
  if (Number.isSafeInteger(evento.actor_id) && evento.actor_id > 0) {
    return `id:${evento.actor_id}:${evento.actor_name || ""}`;
  }
  if (evento.actor_id != null) return null;
  return evento.actor_name
    ? `nombre:${evento.actor_name}`
    : evento.usuario
      ? `historico:${evento.usuario}`
      : null;
}
function presentarMinutoEvento(evento) {
  if (!evento.ocurrido_en_utc) return presentarFechaEvento(evento);
  const fecha = new Date(
    `${String(evento.ocurrido_en_utc).replace(" ", "T")}Z`,
  );
  if (Number.isNaN(fecha.getTime())) return "Fecha UTC inválida";
  return `${new Intl.DateTimeFormat("es-CO", {
    timeZone: "America/Bogota",
    year: "numeric",
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  }).format(fecha)} · Bogotá`;
}
const COLORES_SEMAFORO = {
  completado: "verde",
  a_tiempo: "verde",
  alerta: "amarillo",
  vencido: "rojo",
};
const claseSemaforo = (semaforo) =>
  `semaforo semaforo--${COLORES_SEMAFORO[semaforo?.nivel] || "sin-calcular"}${semaforo?.nivel === "completado" ? " semaforo--completado" : ""}`;
// Sin plazo que vigilar, o sin dato del servidor, el detalle omite el semáforo.
const mostrarSemaforoDetalle = (radicado) =>
  requiereRespuesta(radicado) &&
  Boolean(COLORES_SEMAFORO[radicado.semaforo?.nivel] && radicado.semaforo.texto);
const claseEstadoDetalle = (estado) =>
  normalizarTexto(estado || "Recibido").replace(/[^a-z0-9]+/g, "-");
const presentarTipoRecepcion = (tipo) => {
  const valor = normalizarTexto(tipo);
  if (valor === "fisico") return "Físico";
  if (valor === "digital") return "Digital";
  return "No registrado";
};
function minutoEvento(evento) {
  // El minuto UTC coincide con el de Bogotá porque su desfase es de horas completas.
  const valor = evento.ocurrido_en_utc || evento.creado_en;
  return /^\d{4}-\d{2}-\d{2}[ T]\d{2}:\d{2}/.test(String(valor || ""))
    ? `${evento.ocurrido_en_utc ? "utc" : "local"}:${String(valor).slice(0, 16)}`
    : null;
}
// La agrupación visual no demuestra una única operación ni simultaneidad exacta.
function agruparEventos(eventos) {
  return eventos.reduce((grupos, evento) => {
    const anterior = grupos.at(-1)?.at(-1);
    const actor = identidadActor(evento);
    const minuto = minutoEvento(evento);
    if (
      anterior &&
      actor &&
      minuto &&
      identidadActor(anterior) === actor &&
      minutoEvento(anterior) === minuto
    ) {
      grupos.at(-1).push(evento);
    } else {
      grupos.push([evento]);
    }
    return grupos;
  }, []);
}
function esParejaEntrega(evento, siguiente, inicial, final) {
  return (
    evento.event_type === inicial &&
    siguiente?.event_type === final &&
    identidadActor(evento) &&
    identidadActor(evento) === identidadActor(siguiente) &&
    minutoEvento(evento) &&
    minutoEvento(evento) === minutoEvento(siguiente)
  );
}
function unificarEventosEntrega(eventos) {
  const visibles = [];
  for (let indice = 0; indice < eventos.length; indice += 1) {
    const evento = eventos[indice];
    const siguiente = eventos[indice + 1];
    if (
      esParejaEntrega(
        evento,
        siguiente,
        "entrega_registrada",
        "entrega_acreditada",
      ) ||
      esParejaEntrega(
        evento,
        siguiente,
        "entrega_anulada",
        "entrega_estado_restaurado",
      )
    ) {
      visibles.push({
        ...siguiente,
        motivo_actuacion_entrega: evento.motivo,
        entrega_unificada: true,
      });
      indice += 1;
    } else {
      visibles.push(evento);
    }
  }
  return visibles;
}

export function PaginaConsultaRadicados() {
  return (
    <ProteccionSesion>
      {(usuario) => <VistaConsultaRadicados usuario={usuario} />}
    </ProteccionSesion>
  );
}

const PESTANAS_DEPENDENCIA = [
  ["radicados", "Radicados"],
  ["respuestas", "Respuestas internas"],
  ["traslados", "Traslados"],
];

function PanelConsulta({ habilitado, id, actual, children }) {
  if (!habilitado) return <>{children}</>;
  return (
    <section
      id={`consulta-panel-${id}`}
      role="tabpanel"
      aria-labelledby={`consulta-tab-${id}`}
      hidden={actual !== id}
      tabIndex={0}
      className="consulta-panel"
    >
      {children}
    </section>
  );
}

// La bandeja reúne búsqueda, tabla y paginación en una sola hoja.
function HojaConsulta({ titulo, children }) {
  return (
    <section className="consulta-hoja" aria-labelledby="tabla-radicados-titulo">
      <h2 id="tabla-radicados-titulo">{titulo}</h2>
      {children}
    </section>
  );
}

function PanelSeguimientoGlobal({ id, radicado, dependencias, alCorregirResponsable }) {
  const esResponsable = (asignacion) =>
    Number(asignacion.dependencia_id) === Number(radicado.dependencia_responsable_id);
  // La responsable va primero; las demás conservan el orden del servidor.
  const asignaciones = [...(radicado.asignaciones || [])].sort(
    (a, b) => Number(esResponsable(b)) - Number(esResponsable(a)),
  );
  return (
    <div
      id={id}
      className="seguimiento-global"
      role="group"
      aria-label={`Seguimiento por dependencia de ${radicado.numero_radicado}`}
    >
      <div className="seguimiento-global__cabecera">
        <div>
          {esGlobalConRespuesta(radicado) ? (
            <>
              <p className="seguimiento-global__estado">
                Flujo: {radicado.resumen_global?.estado_global || (radicado.respuesta_disponible ? "Respondido" : "Pendiente")}
                {radicado.resumen_global?.respuesta_disponible || radicado.respuesta_disponible ? " · respuesta registrada" : " · sin respuesta"}
              </p>
              <div
                className="seguimiento-global__resumen"
                aria-label="Resumen numérico de dependencias"
              >
                <span className="seguimiento-global__contador seguimiento-global__contador--respondidas">
                  <strong>Respondidas:</strong>{" "}{Number(radicado.resumen_global?.respondidas || 0)}
                </span>
                <span className="seguimiento-global__contador seguimiento-global__contador--enteradas">
                  <strong>Enteradas:</strong>{" "}{Number(radicado.resumen_global?.enteradas || 0)}
                </span>
                <span className="seguimiento-global__contador seguimiento-global__contador--recibidas">
                  <strong>Recibidas:</strong>{" "}{Number(radicado.resumen_global?.recibidas || 0)}
                </span>
                {Number(radicado.resumen_global?.en_tramite || 0) > 0 && (
                  <span className="seguimiento-global__contador">
                    <strong>En trámite:</strong>{" "}{Number(radicado.resumen_global.en_tramite)}
                  </span>
                )}
                {Number(radicado.resumen_global?.pendientes || 0) > 0 && (
                  <span className="seguimiento-global__contador">
                    <strong>Pendientes:</strong>{" "}{Number(radicado.resumen_global.pendientes)}
                  </span>
                )}
              </div>
            </>
          ) : (
            <p className="seguimiento-global__estado">
              Enteradas: {radicado.resumen_global?.progreso || "0 / 0"}
            </p>
          )}
        </div>
        {esGlobalConRespuesta(radicado) && !radicado.respuesta_disponible && (
          <label className="seguimiento-global__responsable">
            Dependencia responsable
            <select
              name={`dependencia_responsable_${radicado.numero_radicado}`}
              value={radicado.dependencia_responsable_id || ""}
              onChange={(evento) => alCorregirResponsable(radicado, evento.target.value)}
            >
              {dependencias.map((dep) => <option key={dep.id} value={dep.id}>{dep.nombre}</option>)}
            </select>
          </label>
        )}
      </div>
      <ul className="seguimiento-global__lista">
        {asignaciones.map((asignacion) => (
          <li key={asignacion.radicado_dependencia_id}>
            <span>{asignacion.dependencia_nombre}</span>
            {esResponsable(asignacion) && (
              <strong className="seguimiento-global__responsable-badge">
                Responsable
              </strong>
            )}
            <span className={`seguimiento-estado seguimiento-estado--${normalizarTexto(asignacion.estado).replace(/\s+/g, "-")}`}>
              {asignacion.estado}
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}

const BuscadorRadicados = memo(function BuscadorRadicados({
  dependencias,
  puedeBuscarDependencia,
  busquedaConsulta,
  alBuscar,
  alCambiarEstadoPendiente,
}) {
  const [textoBusqueda, setTextoBusqueda] = useState("");
  const [sugerenciasAbiertas, setSugerenciasAbiertas] = useState(false);
  const [indiceSugerencia, setIndiceSugerencia] = useState(-1);
  const estadoPendiente = useRef(false);
  const dependenciasNormalizadas = useMemo(
    () =>
      dependencias.map((dependencia) => ({
        dependencia,
        nombreNormalizado: normalizarTexto(dependencia.nombre),
      })),
    [dependencias],
  );
  const sugerenciasDependencias = useMemo(() => {
    const termino = normalizarTexto(textoBusqueda.trim());
    if (termino.length < 2) return [];
    const coincidencias = [];
    for (const item of dependenciasNormalizadas) {
      if (!item.nombreNormalizado.includes(termino)) continue;
      coincidencias.push(item.dependencia);
      if (coincidencias.length === 8) break;
    }
    return coincidencias;
  }, [dependenciasNormalizadas, textoBusqueda]);

  function confirmarBusqueda(evento, dependencia = null) {
    evento?.preventDefault();
    const texto = (dependencia?.nombre || textoBusqueda).trim();
    const dependenciaExacta =
      dependencia ||
      dependenciasNormalizadas.find(
        (item) => item.nombreNormalizado === normalizarTexto(texto),
      )?.dependencia;
    alBuscar(texto, dependenciaExacta ? String(dependenciaExacta.id) : "");
    estadoPendiente.current = false;
    alCambiarEstadoPendiente(false);
    setTextoBusqueda(texto);
    setSugerenciasAbiertas(false);
    setIndiceSugerencia(-1);
  }

  function cambiarTextoBusqueda(evento) {
    const valor = evento.target.value;
    const pendiente = valor.trim() !== busquedaConsulta.trim();
    setTextoBusqueda(valor);
    setIndiceSugerencia(-1);
    setSugerenciasAbiertas(valor.trim().length >= 2);
    if (pendiente !== estadoPendiente.current) {
      estadoPendiente.current = pendiente;
      alCambiarEstadoPendiente(pendiente);
    }
  }

  function seleccionarDependencia(dependencia) {
    const pendiente =
      dependencia.nombre.trim() !== busquedaConsulta.trim();
    setTextoBusqueda(dependencia.nombre);
    setSugerenciasAbiertas(false);
    setIndiceSugerencia(-1);
    if (pendiente !== estadoPendiente.current) {
      estadoPendiente.current = pendiente;
      alCambiarEstadoPendiente(pendiente);
    }
  }

  function manejarTeclaBusqueda(evento) {
    if (evento.key === "Escape") {
      setSugerenciasAbiertas(false);
      setIndiceSugerencia(-1);
      return;
    }
    if (!sugerenciasAbiertas || !sugerenciasDependencias.length) return;
    if (evento.key === "ArrowDown") {
      evento.preventDefault();
      setIndiceSugerencia((indice) =>
        indice < sugerenciasDependencias.length - 1 ? indice + 1 : 0,
      );
    } else if (evento.key === "ArrowUp") {
      evento.preventDefault();
      setIndiceSugerencia((indice) =>
        indice > 0 ? indice - 1 : sugerenciasDependencias.length - 1,
      );
    } else if (evento.key === "Enter" && indiceSugerencia >= 0) {
      confirmarBusqueda(evento, sugerenciasDependencias[indiceSugerencia]);
    } else if (evento.key === "Tab" && indiceSugerencia >= 0) {
      seleccionarDependencia(sugerenciasDependencias[indiceSugerencia]);
    }
  }

  return (
    <form className="consulta-busqueda" onSubmit={confirmarBusqueda}>
      <input
        id="busqueda-radicados"
        name="busqueda_radicados"
        value={textoBusqueda}
        maxLength={150}
        onChange={cambiarTextoBusqueda}
        onFocus={() =>
          setSugerenciasAbiertas(textoBusqueda.trim().length >= 2)
        }
        onBlur={() => setSugerenciasAbiertas(false)}
        onKeyDown={manejarTeclaBusqueda}
        placeholder={
          puedeBuscarDependencia
            ? "Buscar por radicado, dependencia, documento o remitente…"
            : "Buscar por número de radicado, nombre del remitente, CC o NIT…"
        }
        aria-label="Buscar radicados"
        aria-autocomplete="list"
        aria-controls="sugerencias-dependencias"
        aria-expanded={
          sugerenciasAbiertas && sugerenciasDependencias.length > 0
        }
        aria-activedescendant={
          indiceSugerencia >= 0
            ? `sugerencia-dependencia-${sugerenciasDependencias[indiceSugerencia]?.id}`
            : undefined
        }
      />
      {sugerenciasAbiertas && sugerenciasDependencias.length > 0 && (
        <ul
          id="sugerencias-dependencias"
          className="consulta-sugerencias"
          role="listbox"
          aria-label="Sugerencias de dependencias"
        >
          {sugerenciasDependencias.map((dependencia, indice) => (
            <li key={dependencia.id}>
              <button
                id={`sugerencia-dependencia-${dependencia.id}`}
                type="button"
                role="option"
                tabIndex={-1}
                aria-selected={indice === indiceSugerencia}
                onMouseDown={(evento) => evento.preventDefault()}
                onClick={() => seleccionarDependencia(dependencia)}
              >
                {dependencia.nombre}
              </button>
            </li>
          ))}
        </ul>
      )}
      <button
        type="submit"
        disabled={textoBusqueda.trim() === busquedaConsulta.trim()}
      >
        Buscar
      </button>
    </form>
  );
});

function VistaConsultaRadicados({ usuario }) {
  const filtrosIniciales = obtenerFiltrosInicialesConsulta();
  const esDependencia = usuario.rol === "funcionario";
  const puedeBuscarDependencia = ["administrador", "ventanilla"].includes(
    usuario.rol,
  );
  const [pestanaConsulta, setPestanaConsulta] = useState("radicados");
  const pestanaAnterior = useRef("radicados");
  const [resumenRespuestasInternas, setResumenRespuestasInternas] =
    useState(null);
  const botonesPestanas = useRef({});
  const [solicitudTraslado, setSolicitudTraslado] = useState(null);
  const [mensajeTraslado, setMensajeTraslado] = useState("");
  const botonTraslado = useRef(null);
  const focoTrasRecarga = useRef(null);
  const [radicados, setRadicados] = useState([]);
  const [dependencias, setDependencias] = useState([]);
  const [dependenciaBusquedaId, setDependenciaBusquedaId] = useState(
    puedeBuscarDependencia ? filtrosIniciales.dependenciaId : "",
  );
  // El dashboard cuenta por dependencia de destino: el listado usa ese alcance.
  const [alcanceBusqueda, setAlcanceBusqueda] = useState(
    dependenciaBusquedaId ? "recibidos" : "todos",
  );
  const [alcanceAplicado, setAlcanceAplicado] = useState(alcanceBusqueda);
  const [busquedaPendiente, setBusquedaPendiente] = useState(false);
  const [reinicioBusqueda, setReinicioBusqueda] = useState(0);
  const [soloHoy, setSoloHoy] = useState(false);
  const [filtroComunicacion, setFiltroComunicacion] = useState(
    puedeBuscarDependencia ? filtrosIniciales.comunicacion : "",
  );
  const [busquedaConsulta, setBusquedaConsulta] = useState("");
  const [indicadorConsulta, setIndicadorConsulta] = useState(filtrosIniciales.indicador);
  const [fechaDesde, setFechaDesde] = useState(filtrosIniciales.desde);
  const [fechaHasta, setFechaHasta] = useState(filtrosIniciales.hasta);
  const [navegacion, setNavegacion] = useState({ filtros: "", pagina: 1 });
  const [revisionConsulta, setRevisionConsulta] = useState(0);
  const [paginacion, setPaginacion] = useState({ total: 0, paginas: 0 });
  const [resumenConsulta, setResumenConsulta] = useState({
    total: 0,
    hoy: 0,
    por_vencer: 0,
    vencidos: 0,
  });
  const [cargando, setCargando] = useState(true);
  const [mensajeError, setMensajeError] = useState("");
  const [guardandoEstados, setGuardandoEstados] = useState({});
  const [erroresEstado, setErroresEstado] = useState({});
  // Se guarda aquí para que el panel siga abierto cuando se recarga la tabla.
  const [seguimientosAbiertos, setSeguimientosAbiertos] = useState({});
  const estadosEnProceso = useRef(new Set());
  const cierresInformativosEnProceso = useRef(new Set());
  const [dependenciaAlertas, setDependenciaAlertas] = useState("");
  const [resumenAlertas, setResumenAlertas] = useState({
    porVencer: [],
    vencidos: [],
  });
  const [estadoAlertas, setEstadoAlertas] = useState(
    "Elige una dependencia para consultar alertas.",
  );
  const [errorAlertas, setErrorAlertas] = useState("");
  const [paginaAlertas, setPaginaAlertas] = useState(1);
  const [paginacionAlertas, setPaginacionAlertas] = useState({
    paginas: 0,
    total: 0,
  });
  const [cargandoAlertas, setCargandoAlertas] = useState(false);
  const [consultaAlertasValida, setConsultaAlertasValida] = useState(false);
  const solicitudAlertas = useRef(0);
  const seccionAlertas = useRef(null);
  const [radicadoSeleccionado, setRadicadoSeleccionado] = useState(null);
  const [archivoAdjunto, setArchivoAdjunto] = useState({
    url: "",
    estado: "",
    documentos: [],
  });
  const [historial, setHistorial] = useState({
    eventos: [],
    cargando: false,
    error: "",
    cursor: null,
    hayMas: false,
  });
  const [trazabilidadPortal, setTrazabilidadPortal] = useState({
    eventos: [],
    cargando: false,
    error: "",
  });
  const [urlComprobante, setUrlComprobante] = useState("");
  // Solo un false explícito indica que el navegador no muestra PDF dentro de la página.
  const sinVisorPdf = navigator.pdfViewerEnabled === false;
  const [generandoComprobante, setGenerandoComprobante] = useState(false);
  const solicitudComprobante = useRef(0);
  const comprobanteEnProceso = useRef(false);
  const [respuestaSeleccionada, setRespuestaSeleccionada] = useState(null);
  // El texto vive en CampoRespuesta; aquí solo queda lo que cambia la página.
  const textoRespuesta = useRef("");
  const [baseRespuesta, setBaseRespuesta] = useState({ texto: "" });
  const [textoRespuestaCorto, setTextoRespuestaCorto] = useState(true);
  const [textoRespuestaModificado, setTextoRespuestaModificado] = useState(false);
  const [pendientesRespuesta, setPendientesRespuesta] = useState(0);
  const motivoExcepcion = useRef("");
  const [motivoExcepcionCorto, setMotivoExcepcionCorto] = useState(true);
  const [motivoExcepcionEscrito, setMotivoExcepcionEscrito] = useState(false);
  const campoMotivoExcepcion = useRef(null);
  const [plantillaRespuesta, setPlantillaRespuesta] = useState("");
  // Plantilla elegida que espera permiso para reemplazar un texto ya escrito.
  const [plantillaPorAplicar, setPlantillaPorAplicar] = useState(null);
  const [confirmandoDescarte, setConfirmandoDescarte] = useState(false);
  const selectorPlantilla = useRef(null);
  const botonConservarTexto = useRef(null);
  const botonSeguirEscribiendo = useRef(null);
  const campoRespuesta = useRef(null);
  const focoAntesDescarte = useRef(null);
  const borradorRespuesta = useRef(false);
  // Guardamos la selección en una lista porque el formulario permite varios PDF.
  const [archivosRespuesta, setArchivosRespuesta] = useState([]);
  const [errorArchivosRespuesta, setErrorArchivosRespuesta] = useState("");
  const [detalleErrorArchivosRespuesta, setDetalleErrorArchivosRespuesta] =
    useState("");
  const [errorEnvioRespuesta, setErrorEnvioRespuesta] = useState("");
  const [arrastreArchivosRespuesta, setArrastreArchivosRespuesta] =
    useState(false);
  const [enviandoRespuesta, setEnviandoRespuesta] = useState(false);
  const [guardandoEntrega, setGuardandoEntrega] = useState(false);
  const [vistaRegistroEntrega, setVistaRegistroEntrega] = useState(false);
  const pieEntrega = useRef(null);
  const [mensajeRespuesta, setMensajeRespuesta] = useState("");
  const [respuestaConsultada, setRespuestaConsultada] = useState(null);
  const [publicandoPortal, setPublicandoPortal] = useState(false);
  const [errorPublicacionPortal, setErrorPublicacionPortal] = useState("");
  const [mensajePublicacionPortal, setMensajePublicacionPortal] = useState("");
  const [confirmandoRetiro, setConfirmandoRetiro] = useState(false);
  const botonRetirarPortal = useRef(null);
  const botonCancelarRetiro = useRef(null);
  const devolverFocoRetiro = useRef(false);
  const [radicadoRotacionPin, setRadicadoRotacionPin] = useState(null);
  const [resultadoRotacionPin, setResultadoRotacionPin] = useState(null);
  const [errorRotacionPin, setErrorRotacionPin] = useState("");
  const [rotandoPin, setRotandoPin] = useState(false);
  const dialogoDetalle = useRef(null);
  const tituloDetalle = useRef(null);
  const botonDetalle = useRef(null);
  const dialogoComprobante = useRef(null);
  const dialogoRespuesta = useRef(null);
  const tituloRespuesta = useRef(null);
  const dialogoRotacionPin = useRef(null);
  const tituloRotacionPin = useRef(null);
  const resultadoPin = useRef(null);
  const entradaArchivosRespuesta = useRef(null);
  const botonSeleccionArchivosRespuesta = useRef(null);
  const selectorArchivosRespuestaAbierto = useRef(false);
  const selectorArchivosEntregaAbierto = useRef(false);
  const botonSelectorArchivosEntrega = useRef(null);
  const solicitudDetalle = useRef(0);
  const solicitudHistorial = useRef(0);
  const solicitudTrazabilidadPortal = useRef(0);
  const solicitudDocumento = useRef(0);
  const solicitudRespuesta = useRef(0);
  const respuestaEnProceso = useRef(false);
  const urlsRespuestaEnCarga = useRef(new Set());
  const resultadosRadicados = useRef(null);
  useEffect(() => {
    if (window.location.hash !== "#resultados-radicados") return;
    const destino = resultadosRadicados.current;
    if (!destino) return;
    destino.scrollIntoView?.({ behavior: "auto", block: "start" });
    destino.focus({ preventScroll: true });
  }, []);

  useEffect(() => {
    if (pestanaConsulta === "radicados" && pestanaAnterior.current !== "radicados") {
      setRevisionConsulta((valor) => valor + 1);
    }
    pestanaAnterior.current = pestanaConsulta;
  }, [pestanaConsulta]);

  useEffect(() => {
    const actualizarAlVolver = () => {
      if (document.visibilityState === "visible") {
        setRevisionConsulta((valor) => valor + 1);
      }
    };
    document.addEventListener("visibilitychange", actualizarAlVolver);
    return () => document.removeEventListener("visibilitychange", actualizarAlVolver);
  }, []);

  function liberarUrlsRespuestaEnCarga() {
    urlsRespuestaEnCarga.current.forEach((url) => URL.revokeObjectURL(url));
    urlsRespuestaEnCarga.current.clear();
  }

  useEffect(
    () => () => {
      solicitudDetalle.current += 1;
      solicitudHistorial.current += 1;
      solicitudTrazabilidadPortal.current += 1;
      solicitudDocumento.current += 1;
      solicitudRespuesta.current += 1;
      liberarUrlsRespuestaEnCarga();
    },
    [],
  );

  function cerrarDetalle() {
    solicitudDetalle.current += 1;
    solicitudHistorial.current += 1;
    solicitudTrazabilidadPortal.current += 1;
    solicitudDocumento.current += 1;
    setRadicadoSeleccionado(null);
    setArchivoAdjunto({ url: "", documentos: [], estado: "" });
    setHistorial({
      eventos: [],
      cargando: false,
      error: "",
      cursor: null,
      hayMas: false,
    });
    setTrazabilidadPortal({ eventos: [], cargando: false, error: "" });
    if (dialogoDetalle.current?.open) dialogoDetalle.current.close();
    if (botonDetalle.current?.isConnected) botonDetalle.current.focus();
  }

  function limpiarAvisosPortal() {
    setErrorPublicacionPortal("");
    setMensajePublicacionPortal("");
    setConfirmandoRetiro(false);
  }

  function cerrarRespuesta() {
    if (respuestaEnProceso.current) return;
    borradorRespuesta.current = false;
    setPlantillaPorAplicar(null);
    setConfirmandoDescarte(false);
    limpiarAvisosPortal();
    selectorArchivosRespuestaAbierto.current = false;
    selectorArchivosEntregaAbierto.current = false;
    botonSelectorArchivosEntrega.current = null;
    solicitudRespuesta.current += 1;
    liberarUrlsRespuestaEnCarga();
    setRespuestaSeleccionada(null);
    setRespuestaConsultada(null);
    setVistaRegistroEntrega(false);
    if (dialogoRespuesta.current?.open) dialogoRespuesta.current.close();
  }

  function abrirRotacionPin(radicado) {
    if (rotandoPin) return;
    setRadicadoRotacionPin(radicado);
    setResultadoRotacionPin(null);
    setErrorRotacionPin("");
  }

  function cerrarRotacionPin() {
    if (rotandoPin) return;
    setRadicadoRotacionPin(null);
    setResultadoRotacionPin(null);
    setErrorRotacionPin("");
  }

  async function ejecutarRotacionPin() {
    if (!radicadoRotacionPin || rotandoPin) return;
    setRotandoPin(true);
    setErrorRotacionPin("");
    try {
      const respuesta = await solicitarApi("/api/public/portal/pin", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          numero_radicado: radicadoRotacionPin.numero_radicado,
          rotar: true,
        }),
      });
      const resultado = await respuesta.json();
      if (resultado.success !== true || !/^\d{8}$/.test(String(resultado.pin || ""))) {
        throw new Error(resultado.message || "El servidor no devolvió un PIN válido.");
      }
      setResultadoRotacionPin({
        numero_radicado: resultado.numero_radicado,
        pin: resultado.pin,
        version: resultado.version,
      });
      setRadicados((actual) => actual.map((fila) =>
        fila.numero_radicado === resultado.numero_radicado
          ? { ...fila, portal_pin: resultado.pin }
          : fila,
      ));
    } catch (error) {
      setErrorRotacionPin(error.message);
    } finally {
      setRotandoPin(false);
    }
  }

  async function generarComprobantePinRotado() {
    if (!radicadoRotacionPin || !resultadoRotacionPin?.pin) return;
    const radicado = radicadoRotacionPin;
    const pin = resultadoRotacionPin.pin;
    cerrarRotacionPin();
    await mostrarComprobante({ ...radicado, portal_pin: pin });
  }

  function cerrarComprobante() {
    solicitudComprobante.current += 1;
    comprobanteEnProceso.current = false;
    setGenerandoComprobante(false);
    setUrlComprobante("");
    if (dialogoComprobante.current?.open) dialogoComprobante.current.close();
  }

  function retirarVistasSinAcceso(error) {
    if (![403, 404].includes(error.status)) return false;
    respuestaEnProceso.current = false;
    setEnviandoRespuesta(false);
    cerrarDetalle();
    cerrarRespuesta();
    cerrarComprobante();
    setRevisionConsulta((valor) => valor + 1);
    window.alert(
      `El expediente o documento ya no está disponible para esta sesión. ${error.message}`,
    );
    return true;
  }

  const confirmarBusqueda = useCallback(
    (texto, dependenciaId) => {
      setDependenciaBusquedaId(dependenciaId);
      setBusquedaConsulta(texto);
    },
    [],
  );

  const claveFechaHoy = obtenerFechaBogota(new Date());
  const parametrosConsulta = new URLSearchParams({
    busqueda: busquedaConsulta,
    hoy: soloHoy ? "1" : "0",
    tipo_comunicacion: filtroComunicacion,
    presentacion: esDependencia ? "detallada" : "agrupada",
  });
  if (puedeBuscarDependencia)
    parametrosConsulta.set("alcance_dependencia", alcanceBusqueda);
  if (puedeBuscarDependencia && dependenciaBusquedaId)
    parametrosConsulta.set("dependencia_busqueda_id", dependenciaBusquedaId);
  if (indicadorConsulta !== "total") {
    parametrosConsulta.set("indicador", indicadorConsulta);
  }
  if (fechaDesde) parametrosConsulta.set("desde", fechaDesde);
  if (fechaHasta) parametrosConsulta.set("hasta", fechaHasta);
  const filtrosConsulta = parametrosConsulta.toString();
  const paginaConsulta =
    navegacion.filtros === filtrosConsulta ? navegacion.pagina : 1;

  useEffect(() => {
    let vigente = true;
    const controlador = new AbortController();
    setCargando(true);
    setMensajeError("");
    solicitarApi(
      `/api/radicados?pagina=${paginaConsulta}&limite=25&${filtrosConsulta}`,
      { signal: controlador.signal },
    )
      .then((respuesta) => respuesta.json())
      .then((resultadoRadicados) => {
        if (!vigente) return;
        if (
          resultadoRadicados.success !== true ||
          !Array.isArray(resultadoRadicados.radicados) ||
          !Number.isInteger(resultadoRadicados.total) ||
          !Number.isInteger(resultadoRadicados.paginas) ||
          !resultadoRadicados.resumen ||
          !["total", "hoy", "por_vencer", "vencidos"].every((campo) =>
            Number.isInteger(resultadoRadicados.resumen[campo]),
          )
        )
          throw new Error(
            "La respuesta de radicados no tiene el formato esperado.",
          );
        const alcanceRespuesta =
          resultadoRadicados.alcance_dependencia ?? alcanceBusqueda;
        if (
          !ALCANCES_DEPENDENCIA.includes(alcanceRespuesta) ||
          (resultadoRadicados.alcance_dependencia &&
            alcanceRespuesta !== alcanceBusqueda)
        )
          throw new Error(
            "El servidor devolvió un alcance de dependencia diferente al solicitado.",
          );
        setRadicados(resultadoRadicados.radicados);
        setPaginacion({
          total: resultadoRadicados.total,
          paginas: resultadoRadicados.paginas,
        });
        setResumenConsulta(resultadoRadicados.resumen);
        setAlcanceAplicado(alcanceRespuesta);
        if (paginaConsulta > Math.max(1, resultadoRadicados.paginas)) {
          setNavegacion({
            filtros: filtrosConsulta,
            pagina: Math.max(1, resultadoRadicados.paginas),
          });
        }
        setCargando(false);
      })
      .catch((error) => {
        if (!vigente) return;
        setMensajeError(error.message);
        setCargando(false);
      });
    return () => {
      vigente = false;
      controlador.abort();
    };
  }, [
    usuario.id,
    usuario.rol,
    usuario.dependencia_id,
    paginaConsulta,
    filtrosConsulta,
    revisionConsulta,
    claveFechaHoy,
  ]);

  // La recarga vuelve a crear las filas: recupera el foco si se perdió con ellas.
  useEffect(() => {
    const numero = focoTrasRecarga.current;
    if (cargando || !numero) return;
    focoTrasRecarga.current = null;
    if (document.activeElement && document.activeElement !== document.body) return;
    const resultados = resultadosRadicados.current;
    const boton = [...(resultados?.querySelectorAll(".ver-detalle") ?? [])].find(
      (elemento) => elemento.textContent.trim() === numero,
    );
    (boton ?? resultados)?.focus();
  }, [cargando]);

  useEffect(() => {
    let vigente = true;
    solicitarApi("/api/dependencias")
      .then((respuesta) => respuesta.json())
      .then((resultadoDependencias) => {
        if (!vigente) return;
        if (
          resultadoDependencias.success !== true ||
          !Array.isArray(resultadoDependencias.dependencias)
        )
          throw new Error("No se pudieron cargar las dependencias.");
        setDependencias(resultadoDependencias.dependencias);
        if (usuario.rol === "funcionario")
          setDependenciaAlertas(String(usuario.dependencia_id));
      })
      .catch((error) => {
        if (!vigente) return;
        setErrorAlertas(error.message);
      });
    return () => {
      vigente = false;
    };
  }, [usuario.id, usuario.rol, usuario.dependencia_id]);

  const radicadosVisibles = radicados;

  async function cargarAlertas() {
    if (!dependenciaAlertas) {
      setEstadoAlertas("Elige una dependencia para consultar alertas.");
      return;
    }
    const solicitud = ++solicitudAlertas.current;
    setCargandoAlertas(true);
    setErrorAlertas("");
    setConsultaAlertasValida(false);
    setResumenAlertas({ porVencer: [], vencidos: [] });
    setEstadoAlertas("Consultando alertas…");
    try {
      const respuesta = await solicitarApi(
        `/api/alertas?dependencia_id=${encodeURIComponent(dependenciaAlertas)}&pagina=${paginaAlertas}&limite=${LIMITE_ALERTAS}`,
      );
      const resultado = await respuesta.json();
      if (solicitud !== solicitudAlertas.current) return;
      if (
        resultado.success !== true ||
        !Array.isArray(resultado.alertas) ||
        resultado.alertas.length > LIMITE_ALERTAS ||
        !Number.isSafeInteger(resultado.total) ||
        resultado.total < 0 ||
        resultado.paginas !== Math.ceil(resultado.total / LIMITE_ALERTAS) ||
        resultado.alertas.some(
          (radicado) =>
            !radicado ||
            typeof radicado.numero_radicado !== "string" ||
            !["alerta", "vencido"].includes(radicado.semaforo?.nivel),
        )
      )
        throw new Error(
          resultado.message ||
            "La respuesta de alertas no tiene el formato esperado.",
        );
      setResumenAlertas({
        porVencer: resultado.alertas.filter(
          (radicado) => radicado.semaforo?.nivel === "alerta",
        ),
        vencidos: resultado.alertas.filter(
          (radicado) => radicado.semaforo?.nivel === "vencido",
        ),
      });
      setEstadoAlertas(
        `${resultado.total} alertas encontradas. Mostrando ${resultado.alertas.length}.`,
      );
      setPaginacionAlertas({
        paginas: resultado.paginas,
        total: resultado.total,
      });
      setConsultaAlertasValida(true);
      if (paginaAlertas > Math.max(1, resultado.paginas))
        setPaginaAlertas(Math.max(1, resultado.paginas));
    } catch (error) {
      if (solicitud === solicitudAlertas.current)
        setErrorAlertas(error.message);
    } finally {
      if (solicitud === solicitudAlertas.current) setCargandoAlertas(false);
    }
  }

  useEffect(() => {
    if (dependenciaAlertas) cargarAlertas();
    return () => {
      solicitudAlertas.current += 1;
    };
  }, [usuario.rol, dependenciaAlertas, paginaAlertas, revisionConsulta]);

  function renderPaginacionAlertas(posicion) {
    if (
      !consultaAlertasValida ||
      cargandoAlertas ||
      paginacionAlertas.paginas <= 1
    )
      return null;
    const inicioPagina = (paginaAlertas - 1) * LIMITE_ALERTAS;
    const finPagina = Math.min(
      paginaAlertas * LIMITE_ALERTAS,
      paginacionAlertas.total,
    );
    return (
      <nav
        className={`alerts-controls alertas-paginacion alertas-paginacion--${posicion}`}
        aria-label={`Paginación de alertas ${posicion}`}
      >
        <button
          type="button"
          disabled={paginaAlertas <= 1}
          onClick={() => setPaginaAlertas((valor) => valor - 1)}
        >
          Anteriores
        </button>
        <span aria-live="polite">
          Página {paginaAlertas} de {Math.max(1, paginacionAlertas.paginas)} ·{" "}
          Mostrando {inicioPagina + 1}-{finPagina} de{" "}
          {paginacionAlertas.total} alertas
        </span>
        <button
          type="button"
          disabled={paginaAlertas >= paginacionAlertas.paginas}
          onClick={() => setPaginaAlertas((valor) => valor + 1)}
        >
          Siguientes
        </button>
      </nav>
    );
  }

  useEffect(() => {
    if (
      radicadoSeleccionado &&
      dialogoDetalle.current &&
      !dialogoDetalle.current.open
    ) {
      dialogoDetalle.current.showModal();
      tituloDetalle.current?.focus();
    }
    if (!radicadoSeleccionado && dialogoDetalle.current?.open)
      dialogoDetalle.current.close();
  }, [radicadoSeleccionado]);

  useEffect(() => {
    if (
      urlComprobante &&
      dialogoComprobante.current &&
      !dialogoComprobante.current.open
    )
      dialogoComprobante.current.showModal();
    if (!urlComprobante && dialogoComprobante.current?.open)
      dialogoComprobante.current.close();
  }, [urlComprobante]);

  useEffect(() => {
    if (
      (respuestaSeleccionada || respuestaConsultada) &&
      dialogoRespuesta.current &&
      !dialogoRespuesta.current.open
    )
      dialogoRespuesta.current.showModal();
    if (
      !respuestaSeleccionada &&
      !respuestaConsultada &&
      dialogoRespuesta.current?.open
    )
      dialogoRespuesta.current.close();
  }, [respuestaSeleccionada, respuestaConsultada]);

  useEffect(() => {
    if (radicadoRotacionPin && dialogoRotacionPin.current && !dialogoRotacionPin.current.open) {
      dialogoRotacionPin.current.showModal();
      tituloRotacionPin.current?.focus();
    }
    if (!radicadoRotacionPin && dialogoRotacionPin.current?.open) {
      dialogoRotacionPin.current.close();
    }
  }, [radicadoRotacionPin]);

  useEffect(() => {
    if (resultadoRotacionPin) resultadoPin.current?.focus();
  }, [resultadoRotacionPin]);

  useEffect(() => {
    if (respuestaConsultada) tituloRespuesta.current?.focus();
  }, [respuestaSeleccionada, respuestaConsultada?.cargando]);

  useEffect(() => {
    if (confirmandoRetiro) botonCancelarRetiro.current?.focus();
    else if (devolverFocoRetiro.current && !publicandoPortal) {
      devolverFocoRetiro.current = false;
      botonRetirarPortal.current?.focus();
    }
  }, [confirmandoRetiro, publicandoPortal]);

  useEffect(() => {
    if (plantillaPorAplicar) botonConservarTexto.current?.focus();
  }, [plantillaPorAplicar]);

  useEffect(() => {
    if (confirmandoDescarte) botonSeguirEscribiendo.current?.focus();
  }, [confirmandoDescarte]);

  useEffect(
    () => () => {
      // Los enlaces blob son temporales; liberamos memoria al cerrar o cambiar la respuesta.
      (respuestaConsultada?.documentos || []).forEach((documento) => {
        if (documento.url) URL.revokeObjectURL(documento.url);
      });
    },
    [respuestaConsultada],
  );

  // Al escribir, React omite el redibujado mientras estos valores no cambien.
  function registrarTextoRespuesta(texto, textoPlantilla) {
    textoRespuesta.current = texto;
    setTextoRespuestaCorto(texto.trim().length < 10);
    setTextoRespuestaModificado(Boolean(texto.trim()) && texto !== textoPlantilla);
    setPendientesRespuesta(espaciosPendientes(texto).length);
  }

  function registrarMotivoExcepcion(texto) {
    motivoExcepcion.current = texto;
    setMotivoExcepcionCorto(texto.trim().length < 10);
    setMotivoExcepcionEscrito(Boolean(texto.trim()));
  }

  function reemplazarTextoRespuesta(texto) {
    setBaseRespuesta({ texto });
    registrarTextoRespuesta(texto, texto);
  }

  function aplicarPlantilla(clave) {
    setPlantillaRespuesta(clave);
    reemplazarTextoRespuesta(
      crearTextoPlantilla(clave, { radicado: respuestaSeleccionada, usuario }),
    );
  }

  function elegirPlantilla(clave) {
    if (!textoRespuestaModificado) aplicarPlantilla(clave);
    else if (clave) setPlantillaPorAplicar(clave);
    // «Sin plantilla» no trae texto: conserva lo escrito sin preguntar.
    else setPlantillaRespuesta("");
  }

  function resolverReemplazo(reemplazar) {
    if (reemplazar) aplicarPlantilla(plantillaPorAplicar);
    setPlantillaPorAplicar(null);
    selectorPlantilla.current?.focus();
  }

  function irAlEspacioPendiente() {
    const [espacio] = espaciosPendientes(textoRespuesta.current);
    if (!espacio || !campoRespuesta.current) return;
    // Al enfocar después de seleccionar, el navegador lleva la vista a la selección.
    campoRespuesta.current.setSelectionRange(espacio.inicio, espacio.fin);
    campoRespuesta.current.focus();
  }

  function irALoQueFalta() {
    if (pendientesRespuesta) irAlEspacioPendiente();
    else if (faltaMotivoExcepcion) {
      campoMotivoExcepcion.current?.focus();
      // focus() no desplaza un campo que ya se ve a medias.
      campoMotivoExcepcion.current?.scrollIntoView?.({ block: "center" });
    } else botonSeleccionArchivosRespuesta.current?.focus();
  }

  // Cierres pedidos por la persona: con un borrador, primero confirma.
  function solicitarCierreRespuesta() {
    if (respuestaEnProceso.current || confirmandoDescarte) return;
    if (!hayBorradorRespuesta) {
      cerrarRespuesta();
      return;
    }
    focoAntesDescarte.current = document.activeElement;
    setPlantillaPorAplicar(null);
    setConfirmandoDescarte(true);
  }

  function seguirEscribiendo() {
    // El pie debe volver a mostrarse antes de devolver el foco.
    flushSync(() => setConfirmandoDescarte(false));
    const anterior = focoAntesDescarte.current;
    if (anterior?.isConnected && anterior !== document.body) anterior.focus();
    else campoRespuesta.current?.focus();
  }

  function abrirFormularioRespuesta(radicado) {
    if (respuestaEnProceso.current) return;
    solicitudRespuesta.current += 1;
    liberarUrlsRespuestaEnCarga();
    setRespuestaConsultada(null);
    reemplazarTextoRespuesta("");
    registrarMotivoExcepcion("");
    setPlantillaRespuesta("");
    setPlantillaPorAplicar(null);
    setConfirmandoDescarte(false);
    setArchivosRespuesta([]);
    setErrorArchivosRespuesta("");
    setDetalleErrorArchivosRespuesta("");
    setErrorEnvioRespuesta("");
    setArrastreArchivosRespuesta(false);
    selectorArchivosRespuestaAbierto.current = false;
    if (entradaArchivosRespuesta.current)
      entradaArchivosRespuesta.current.value = "";
    setMensajeRespuesta("");
    setRespuestaSeleccionada(radicado);
  }

  function aceptarArchivosRespuesta(archivosCandidatos, elemento = null) {
    const seleccion = Array.from(archivosCandidatos || []);
    if (!seleccion.length) return;
    let error =
      seleccion.length > 5 ? "Puedes adjuntar máximo 5 archivos PDF." : "";
    let detalle =
      seleccion.length > 5
        ? `Seleccionaste ${seleccion.length} archivos. El máximo permitido es 5 PDF.`
        : "";
    for (const archivo of seleccion) {
      if (error) break;
      if (!archivo.name.toLowerCase().endsWith(".pdf")) {
        error = `El archivo "${archivo.name}" no tiene extensión PDF. Selecciona un documento .pdf.`;
      } else if (archivo.size === 0) {
        error = `El archivo "${archivo.name}" está vacío. Selecciona un PDF con contenido.`;
      } else if (archivo.size > 10 * 1024 * 1024) {
        error = `El archivo "${archivo.name}" pesa ${(archivo.size / 1024 / 1024).toFixed(2)} MB (${archivo.size} bytes) y supera el máximo de 10 MB (10485760 bytes) por archivo.`;
      }
    }
    if (error && !detalle)
      detalle = "Corrige el archivo indicado y vuelve a seleccionar un PDF.";
    setMensajeRespuesta("");
    setErrorEnvioRespuesta("");
    setErrorArchivosRespuesta(error);
    setDetalleErrorArchivosRespuesta(detalle);
    if (error) {
      if (elemento) elemento.value = "";
      return;
    }
    setArchivosRespuesta(seleccion);
  }

  async function enviarRespuesta(evento) {
    evento.preventDefault();
    if (
      respuestaEnProceso.current ||
      !respuestaSeleccionada ||
      !textoRespuesta.current.trim()
    )
      return;
    if (pendientesRespuesta || faltaMotivoExcepcion || faltaPdfRespuesta) {
      irALoQueFalta();
      return;
    }
    respuestaEnProceso.current = true;
    const solicitud = solicitudRespuesta.current;
    setEnviandoRespuesta(true);
    setErrorEnvioRespuesta("");
    setMensajeRespuesta("Enviando respuesta…");
    try {
      const datos = new FormData();
      datos.append("contenido", textoRespuesta.current.trim());
      datos.append("plantilla", plantillaRespuesta);
      if (respondeComoExcepcion)
        datos.append("motivo_excepcion", motivoExcepcion.current.trim());
      if (respuestaSeleccionada.radicado_dependencia_id)
        datos.append(
          "radicado_dependencia_id",
          respuestaSeleccionada.radicado_dependencia_id,
        );
      // El nombre del campo debe coincidir con uploadRespuesta.array("archivos") del backend.
      archivosRespuesta.forEach((archivo) => datos.append("archivos", archivo));
      const respuesta = await solicitarApi(
        `/api/radicados/${encodeURIComponent(respuestaSeleccionada.numero_radicado)}/respuesta`,
        { method: "POST", body: datos },
      );
      const resultado = await respuesta.json();
      if (solicitud !== solicitudRespuesta.current) return;
      if (!respuesta.ok || resultado.success !== true)
        throw new Error(resultado.message || "No se pudo enviar la respuesta.");
      setRadicados((actual) =>
        actual.map((fila) =>
          (
            respuestaSeleccionada.radicado_dependencia_id
              ? fila.radicado_dependencia_id ===
                respuestaSeleccionada.radicado_dependencia_id
              : fila.numero_radicado === respuestaSeleccionada.numero_radicado
          )
            ? {
                ...fila,
                estado: resultado.estado,
                fecha_respuesta: resultado.fecha_respuesta,
                numero_radicado_respuesta: resultado.numero_radicado_respuesta || null,
                semaforo: resultado.semaforo,
              }
            : fila,
        ),
      );
      setRevisionConsulta((valor) => valor + 1);
      setEnviandoRespuesta(false);
      respuestaEnProceso.current = false;
      consultarRespuesta(
        {
          ...respuestaSeleccionada,
          estado: resultado.estado,
          fecha_respuesta: resultado.fecha_respuesta,
          numero_radicado_respuesta: resultado.numero_radicado_respuesta || null,
          semaforo: resultado.semaforo,
        },
        { guardada: true },
      );
    } catch (error) {
      if (
        solicitud === solicitudRespuesta.current &&
        retirarVistasSinAcceso(error)
      )
        return;
      if (solicitud === solicitudRespuesta.current) {
        setMensajeRespuesta("");
        setErrorEnvioRespuesta(error.message);
      }
    } finally {
      respuestaEnProceso.current = false;
      if (solicitud === solicitudRespuesta.current) setEnviandoRespuesta(false);
    }
  }

  async function cambiarPublicacionPortal(accion) {
    if (publicandoPortal || !respuestaConsultada?.id) return;
    // Si el modal se cierra o cambia de radicado, el resultado tardío no debe reabrirlo.
    const solicitud = solicitudRespuesta.current;
    setPublicandoPortal(true);
    setErrorPublicacionPortal("");
    setMensajePublicacionPortal("");
    try {
      const respuesta = await solicitarApi(
        `/api/radicados/${encodeURIComponent(respuestaConsultada.radicado.numero_radicado)}/respuesta/publicacion`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ respuesta_id: respuestaConsultada.id, accion }),
        },
      );
      const resultado = await respuesta.json();
      if (resultado.success !== true) throw new Error(resultado.message || "No se pudo actualizar la publicación.");
      setRevisionConsulta(valor => valor + 1);
      if (solicitud !== solicitudRespuesta.current) return;
      setConfirmandoRetiro(false);
      setMensajePublicacionPortal(accion === "publicar"
        ? "Respuesta publicada en el portal ciudadano."
        : "Respuesta retirada del portal ciudadano.");
      await consultarRespuesta(respuestaConsultada.radicado, { conservarVista: true });
    } catch (fallo) {
      if (solicitud !== solicitudRespuesta.current) {
        window.alert(`No se pudo actualizar la publicación de ${respuestaConsultada.radicado.numero_radicado}. ${fallo.message}`);
        return;
      }
      devolverFocoRetiro.current = accion === "retirar";
      setConfirmandoRetiro(false);
      setErrorPublicacionPortal(fallo.message);
    } finally {
      setPublicandoPortal(false);
    }
  }

  function cancelarRetiroPortal() {
    if (publicandoPortal) return;
    devolverFocoRetiro.current = true;
    setConfirmandoRetiro(false);
  }

  // `guardada` confirma un guardado real; `conservarVista` solo mantiene el modal abierto si falla la lectura.
  async function consultarRespuesta(radicado, { guardada = false, conservarVista = guardada } = {}) {
    if (respuestaEnProceso.current) return;
    if (!conservarVista) limpiarAvisosPortal();
    const solicitud = ++solicitudRespuesta.current;
    liberarUrlsRespuestaEnCarga();
    setVistaRegistroEntrega(false);
    setRespuestaSeleccionada(null);
    setRespuestaConsultada({
      radicado,
      guardada,
      conservarVista,
      cargando: true,
      documentos: [],
    });
    const documentosCargados = [];
    let publicados = false;
    try {
      const respuestaApi = await solicitarApi(
        `/api/radicados/${encodeURIComponent(radicado.numero_radicado)}/respuesta${radicado.radicado_dependencia_id ? `?radicado_dependencia_id=${encodeURIComponent(radicado.radicado_dependencia_id)}` : ""}`,
      );
      const resultado = await respuestaApi.json();
      if (solicitud !== solicitudRespuesta.current) return;
      if (respuestaApi.ok === false || resultado?.success === false) {
        throw new Error(resultado?.message || "No se pudo consultar la respuesta institucional.");
      }
      if (!resultado || typeof resultado !== "object" || Array.isArray(resultado)) {
        throw new Error("El servidor devolvió una respuesta institucional inválida.");
      }
      if (!resultado.respuesta || typeof resultado.respuesta !== "object" || Array.isArray(resultado.respuesta)) {
        throw new Error("El servidor devolvió una respuesta institucional incompleta.");
      }
      const documentosRespuesta = resultado.respuesta.documentos ?? [];
      if (!Array.isArray(documentosRespuesta)) {
        throw new Error("El servidor devolvió una lista de documentos inválida.");
      }
      // /uploads está protegido: cada PDF se obtiene con el token de sesión.
      const documentos = [];
      for (const documento of documentosRespuesta) {
        // Codificamos cada segmento por separado para conservar la carpeta en la URL.
        const rutaArchivo = documento.ruta_archivo
          .split("/")
          .map(encodeURIComponent)
          .join("/");
        const archivo = await solicitarApi(`/uploads/${rutaArchivo}`);
        const blob = await archivo.blob();
        if (solicitud !== solicitudRespuesta.current) return;
        const url = URL.createObjectURL(blob);
        documentosCargados.push(url);
        urlsRespuestaEnCarga.current.add(url);
        documentos.push({ ...documento, url });
      }
      setRespuestaConsultada({
        radicado,
        ...resultado.respuesta,
        guardada,
        conservarVista,
        documentos,
        cargando: false,
      });
      publicados = true;
      documentosCargados.forEach((url) =>
        urlsRespuestaEnCarga.current.delete(url),
      );
    } catch (error) {
      if (solicitud !== solicitudRespuesta.current) return;
      if (retirarVistasSinAcceso(error)) return;
      if (conservarVista) {
        setRespuestaConsultada({
          radicado,
          guardada,
          conservarVista,
          cargando: false,
          documentos: [],
          error: `No se pudo cargar la respuesta o sus documentos. ${error.message}`,
        });
      } else {
        setRespuestaConsultada(null);
        window.alert(`No se pudo consultar la respuesta. ${error.message}`);
      }
    } finally {
      if (!publicados)
        documentosCargados.forEach((url) => {
          if (urlsRespuestaEnCarga.current.delete(url))
            URL.revokeObjectURL(url);
        });
    }
  }

  useEffect(
    () => () => {
      if (archivoAdjunto.url) URL.revokeObjectURL(archivoAdjunto.url);
    },
    [archivoAdjunto.url],
  );
  useEffect(
    () => () => {
      if (urlComprobante) URL.revokeObjectURL(urlComprobante);
    },
    [urlComprobante],
  );

  async function abrirDetalle(radicado) {
    const solicitud = ++solicitudDetalle.current;
    const solicitudAuditoria = ++solicitudHistorial.current;
    const solicitudPortal = ++solicitudTrazabilidadPortal.current;
    solicitudDocumento.current += 1;
    setRadicadoSeleccionado(radicado);
    setArchivoAdjunto({
      url: "",
      documentos: [],
      estado: "Cargando documentos…",
    });
    setHistorial({
      eventos: [],
      cargando: true,
      error: "",
      cursor: null,
      hayMas: false,
    });
    setTrazabilidadPortal({ eventos: [], cargando: false, error: "" });
    cargarHistorial(radicado, solicitudAuditoria, null, false);
    if (
      String(radicado.tipo_comunicacion).trim().toLowerCase() === "externa" &&
      ["Respondido", "Entregado"].includes(String(radicado.estado).trim())
    ) {
      cargarTrazabilidadPortal(radicado, solicitudPortal);
    }
    try {
      const respuesta = await solicitarApi(
        `/api/radicados/${encodeURIComponent(radicado.numero_radicado)}/documentos`,
      );
      const resultado = await respuesta.json();
      if (solicitud !== solicitudDetalle.current) return;
      const documentos = resultado.documentos || [];
      setArchivoAdjunto({
        url: "",
        documentos,
        estado: documentos.length
          ? `${documentos.length} ${documentos.length === 1 ? "documento disponible" : "documentos disponibles"}.`
          : "Este radicado no tiene documentos adjuntos.",
      });
    } catch (error) {
      if (solicitud !== solicitudDetalle.current) return;
      setArchivoAdjunto({
        url: "",
        documentos: [],
        estado:
          error.status === 403 || error.status === 404
            ? "Los documentos originales no están disponibles para esta dependencia."
            : `No se pudo abrir el soporte. ${error.message}`,
      });
    }
  }

  async function cargarHistorial(radicado, solicitud, cursor, anexar) {
    try {
      const parametros = new URLSearchParams({ limite: "25" });
      if (cursor) parametros.set("cursor", String(cursor));
      const respuesta = await solicitarApi(
        `/api/radicados/${encodeURIComponent(radicado.numero_radicado)}/historial?${parametros}`,
      );
      const resultado = await respuesta.json();
      if (solicitud !== solicitudHistorial.current) return;
      const eventos = resultado.historial || [];
      setHistorial((actual) => ({
        eventos: anexar ? [...actual.eventos, ...eventos] : eventos,
        cargando: false,
        error: "",
        cursor: resultado.next_cursor ?? null,
        hayMas: resultado.has_more === true,
      }));
    } catch (error) {
      if (solicitud !== solicitudHistorial.current) return;
      if (retirarVistasSinAcceso(error)) return;
      setHistorial((actual) => ({
        ...actual,
        cargando: false,
        error: error.message,
      }));
    }
  }

  async function cargarTrazabilidadPortal(radicado, solicitud) {
    setTrazabilidadPortal({ eventos: [], cargando: true, error: "" });
    try {
      const respuesta = await solicitarApi(
        `/api/radicados/${encodeURIComponent(radicado.numero_radicado)}/entregas?pagina=1`,
      );
      const resultado = await respuesta.json();
      if (
        resultado.success !== true ||
        !Array.isArray(resultado.eventos_portal) ||
        resultado.eventos_portal.some(
          (evento) =>
            !evento ||
            ![
              "descarga",
              "acuse",
              "acceso",
              "publicacion",
              "respuesta_registrada",
            ].includes(evento.tipo),
        )
      ) {
        throw new Error("El servidor devolvió una trazabilidad del portal inválida.");
      }
      if (solicitud !== solicitudTrazabilidadPortal.current) return;
      const eventosPortal = resultado.eventos_portal
        .filter((evento) => ["descarga", "acuse"].includes(evento.tipo))
        .sort((a, b) => {
          const porFecha = String(a.ocurrido_en_utc).localeCompare(
            String(b.ocurrido_en_utc),
          );
          if (porFecha !== 0) return porFecha;
          return (a.tipo === "acuse" ? 1 : 0) - (b.tipo === "acuse" ? 1 : 0);
        });
      setTrazabilidadPortal({
        eventos: eventosPortal,
        cargando: false,
        error: "",
      });
    } catch (error) {
      if (solicitud !== solicitudTrazabilidadPortal.current) return;
      setTrazabilidadPortal({
        eventos: [],
        cargando: false,
        error: `No se pudo cargar la trazabilidad del portal. ${error.message}`,
      });
    }
  }

  function cargarMasHistorial() {
    if (
      !radicadoSeleccionado ||
      historial.cargando ||
      !historial.hayMas ||
      !historial.cursor
    )
      return;
    setHistorial((actual) => ({ ...actual, cargando: true, error: "" }));
    cargarHistorial(
      radicadoSeleccionado,
      solicitudHistorial.current,
      historial.cursor,
      true,
    );
  }

  async function abrirDocumentoAdjunto(documento) {
    const solicitud = ++solicitudDocumento.current;
    try {
      const rutaArchivo = documento.ruta_archivo
        .split("/")
        .map(encodeURIComponent)
        .join("/");
      const respuesta = await solicitarApi(`/uploads/${rutaArchivo}`);
      const blob = await respuesta.blob();
      if (solicitud !== solicitudDocumento.current) return;
      const url = URL.createObjectURL(blob);
      setArchivoAdjunto((actual) => {
        return {
          ...actual,
          url,
          estado: `Vista previa: ${documento.nombre_archivo}`,
        };
      });
      const confirmoEnterado = await confirmarEnteradoInformativo(
        radicadoSeleccionado || {},
      );
      if (!confirmoEnterado) {
        await recargarHistorialTrasApertura(radicadoSeleccionado || {});
      }
    } catch (error) {
      if (solicitud !== solicitudDocumento.current) return;
      setArchivoAdjunto((actual) => ({
        ...actual,
        estado: `No se pudo abrir el documento. ${error.message}`,
      }));
    }
  }

  function estadoBloqueadoPorTraslado(radicado) {
    return (
      usuario.rol === "funcionario" &&
      !radicado.destino_todas_dependencias &&
      radicado.traslado_pendiente
    );
  }

  function actualizarRadicadoEnVista(radicado, cambios) {
    const coincide = (fila) =>
      radicado.radicado_dependencia_id
        ? fila.radicado_dependencia_id === radicado.radicado_dependencia_id
        : fila.numero_radicado === radicado.numero_radicado;
    setRadicados((actual) =>
      actual.map((fila) => (coincide(fila) ? { ...fila, ...cambios } : fila)),
    );
    setRadicadoSeleccionado((actual) =>
      actual && coincide(actual) ? { ...actual, ...cambios } : actual,
    );
  }

  function actualizarRadicadoTrasApertura(actualizacion) {
    if (!actualizacion?.numero_radicado) return;
    actualizarRadicadoEnVista(
      {
        numero_radicado: actualizacion.numero_radicado,
        radicado_dependencia_id: actualizacion.radicado_dependencia_id,
      },
      {
        estado: actualizacion.estado || "Entregado",
        respuesta_interna_pendiente: false,
      },
    );
  }

  async function confirmarEnteradoInformativo(radicado) {
    const puedeConfirmarEnterado =
      !requiereRespuesta(radicado) || esGlobalRespuestaNoResponsable(radicado, usuario);
    if (
      usuario.rol !== "funcionario" ||
      !puedeConfirmarEnterado ||
      esFinal(radicado)
    )
      return false;
    const clave = claveEstado(radicado);
    if (cierresInformativosEnProceso.current.has(clave)) return false;
    cierresInformativosEnProceso.current.add(clave);
    try {
      const respuesta = await solicitarApi(
        `/api/radicados/${encodeURIComponent(radicado.numero_radicado)}/estado`,
        {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            estado: "Enterado",
            radicado_dependencia_id: radicado.radicado_dependencia_id || null,
          }),
        },
      );
      const resultado = await respuesta.json();
      if (resultado.estado !== "Enterado") {
        throw new Error("El servidor no confirmó el estado Enterado.");
      }
      const cambios = {
        estado: resultado.estado,
        semaforo: resultado.semaforo,
        fecha_enterado: resultado.fecha_enterado,
      };
      actualizarRadicadoEnVista(radicado, cambios);
      setArchivoAdjunto((actual) => ({
        ...actual,
        estado: `${actual.estado} El radicado quedó Enterado.`,
      }));
      setRevisionConsulta((valor) => valor + 1);
      await recargarHistorialTrasApertura({ ...radicado, ...cambios });
      return true;
    } catch (error) {
      cierresInformativosEnProceso.current.delete(clave);
      if (error.status === 409) {
        setRevisionConsulta((valor) => valor + 1);
        return false;
      }
      setArchivoAdjunto((actual) => ({
        ...actual,
        estado: `${actual.estado} No se pudo confirmar Enterado. ${error.message}`,
      }));
      return false;
    }
  }

  async function recargarHistorialTrasApertura(radicado) {
    const solicitud = ++solicitudHistorial.current;
    setHistorial((actual) => ({
      ...actual,
      eventos: [],
      cargando: true,
      error: "",
    }));
    await cargarHistorial(radicado, solicitud, null, false);
  }

  async function cambiarEstado(radicado, nuevoEstado) {
    const clave = claveEstado(radicado);
    if (
      ["funcionario", "ventanilla"].includes(usuario.rol) &&
      !requiereRespuesta(radicado) &&
      nuevoEstado === "Enterado"
    ) {
      setErroresEstado((actual) => ({
        ...actual,
        [clave]:
          "Abre correctamente el documento adjunto para confirmar Enterado.",
      }));
      return;
    }
    if (estadoBloqueadoPorTraslado(radicado) && nuevoEstado !== "Enterado") {
      setErroresEstado((actual) => ({
        ...actual,
        [clave]:
          "Traslado pendiente de decisión. No puedes cambiar el estado mientras se resuelve la solicitud.",
      }));
      return;
    }
    if (estadosEnProceso.current.has(clave)) return;
    estadosEnProceso.current.add(clave);
    setGuardandoEstados((actual) => ({ ...actual, [clave]: true }));
    setErroresEstado((actual) => ({ ...actual, [clave]: "" }));
    const estadoAnterior = radicado.estado || "Recibido";
    actualizarRadicadoEnVista(radicado, { estado: nuevoEstado });
    try {
      const respuesta = await solicitarApi(
        `/api/radicados/${encodeURIComponent(radicado.numero_radicado)}/estado`,
        {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            estado: nuevoEstado,
            radicado_dependencia_id: radicado.radicado_dependencia_id || null,
          }),
        },
      );
      const resultado = await respuesta.json();
      if (resultado.success === false || !resultado.estado)
        throw new Error(resultado.message || "No se pudo guardar el estado.");
      actualizarRadicadoEnVista(radicado, {
        estado: resultado.estado,
        semaforo: resultado.semaforo,
        fecha_enterado: resultado.fecha_enterado,
      });
      setRevisionConsulta((valor) => valor + 1);
    } catch (error) {
      if (retirarVistasSinAcceso(error)) return;
      actualizarRadicadoEnVista(radicado, { estado: estadoAnterior });
      window.alert(error.message);
      setErroresEstado((actual) => ({ ...actual, [clave]: error.message }));
      if (error.status === 409) setRevisionConsulta((valor) => valor + 1);
    } finally {
      estadosEnProceso.current.delete(clave);
      setGuardandoEstados((actual) => ({ ...actual, [clave]: false }));
    }
  }

  async function corregirDependenciaResponsable(radicado, dependenciaId) {
    if (!esGlobalConRespuesta(radicado) || !["administrador", "ventanilla"].includes(usuario.rol)) return;
    try {
      const respuesta = await solicitarApi(
        `/api/radicados/${encodeURIComponent(radicado.numero_radicado)}/dependencia-responsable`,
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ dependencia_responsable_id: Number(dependenciaId) }),
        },
      );
      const resultado = await respuesta.json();
      if (!resultado.success) throw new Error(resultado.message || "No se pudo corregir el responsable.");
      actualizarRadicadoEnVista(radicado, {
        dependencia_responsable_id: resultado.dependencia_responsable_id,
        dependencia_responsable: resultado.dependencia_responsable,
      });
      setRevisionConsulta((valor) => valor + 1);
    } catch (error) {
      window.alert(error.message);
    }
  }

  useEffect(
    () => () => {
      solicitudComprobante.current += 1;
    },
    [],
  );

  async function mostrarComprobante(radicado) {
    if (comprobanteEnProceso.current) return;
    comprobanteEnProceso.current = true;
    setGenerandoComprobante(true);
    const solicitud = ++solicitudComprobante.current;
    try {
      if (!obtenerDiaRadicacion(radicado))
        throw new Error("El radicado no tiene fecha válida.");
      let datosComprobante = {
        ...radicado,
        fecha_hora: formatearFechaRadicacion(radicado),
      };
      let avisoPortal = "";
      // El Funcionario no recibe el PIN del ciudadano (SEC-120).
      if (
        usuario.rol !== "funcionario" &&
        String(radicado.tipo_comunicacion || "").trim().toLowerCase() === "externa"
      ) {
        if (radicado.portal_pin) {
          datosComprobante = {
            ...datosComprobante,
            portal_url: new URL(
              `consultar.html?radicado=${encodeURIComponent(radicado.numero_radicado)}`,
              window.location.href,
            ).href,
          };
        } else {
          try {
            const respuestaPin = await solicitarApi(
              `/api/public/portal/reimpresion/${encodeURIComponent(radicado.numero_radicado)}`,
            );
            const acceso = await respuestaPin.json();
            datosComprobante = {
              ...datosComprobante,
              portal_pin: acceso.portal_pin,
              portal_url: new URL(
                `consultar.html?radicado=${encodeURIComponent(radicado.numero_radicado)}`,
                window.location.href,
              ).href,
            };
          } catch (error) {
            if (error.status !== 409) throw error;
            avisoPortal = error.message;
          }
        }
      }
      const pdf = await crearPdfComprobante(datosComprobante);
      if (solicitud !== solicitudComprobante.current) return;
      setUrlComprobante(URL.createObjectURL(pdf.output("blob")));
      if (avisoPortal) {
        window.alert(`${avisoPortal} Se mostrará el comprobante interno sin QR ni PIN.`);
      }
    } catch (error) {
      if (solicitud === solicitudComprobante.current) {
        window.alert(`No se pudo generar el comprobante. ${error.message}`);
      }
    } finally {
      if (solicitud === solicitudComprobante.current) {
        comprobanteEnProceso.current = false;
        setGenerandoComprobante(false);
      }
    }
  }

  const radicadosHoy = resumenConsulta.hoy;
  function limpiarBusqueda() {
    setDependenciaBusquedaId("");
    setBusquedaConsulta("");
    setBusquedaPendiente(false);
    setReinicioBusqueda((valor) => valor + 1);
  }
  // Desde el dashboard llega solo el id, sin texto en el buscador.
  const dependenciaSinTexto =
    puedeBuscarDependencia && dependenciaBusquedaId && !busquedaConsulta.trim();
  const nombreDependenciaFiltro =
    dependencias.find(({ id }) => String(id) === dependenciaBusquedaId)?.nombre ||
    "seleccionada en el dashboard";
  const hayFiltrosActivos =
    soloHoy ||
    dependenciaSinTexto ||
    filtroComunicacion ||
    busquedaConsulta.trim() ||
    (puedeBuscarDependencia && alcanceBusqueda !== "todos") ||
    indicadorConsulta !== "total" ||
    fechaDesde ||
    fechaHasta;
  const filtrosActivos = [
    indicadorConsulta !== "total"
      ? {
          key: "indicador",
          label: `Indicador: ${ETIQUETAS_INDICADOR[indicadorConsulta]}`,
          onRemove: () => setIndicadorConsulta("total"),
        }
      : null,
    fechaDesde || fechaHasta
      ? {
          key: "periodo",
          label: `Periodo: ${fechaDesde || "inicio"} a ${fechaHasta || "actualidad"}`,
          onRemove: () => {
            setFechaDesde("");
            setFechaHasta("");
          },
        }
      : null,
    soloHoy
      ? {
          key: "hoy",
          label: "Fecha: hoy",
          onRemove: () => setSoloHoy(false),
        }
      : null,
    filtroComunicacion
      ? {
          key: "tipo",
          label: `Tipo: ${filtroComunicacion === "interna" ? "Interna" : "Externa"}`,
          onRemove: () => setFiltroComunicacion(""),
        }
      : null,
    busquedaConsulta.trim()
      ? {
          key: "busqueda",
          label: `Búsqueda: ${busquedaConsulta.trim()}`,
          onRemove: limpiarBusqueda,
        }
      : null,
    dependenciaSinTexto
      ? {
          key: "dependencia",
          label: `${alcanceBusqueda === "recibidos" ? "Dependencia destino" : "Dependencia"}: ${nombreDependenciaFiltro}`,
          onRemove: () => {
            setDependenciaBusquedaId("");
            setAlcanceBusqueda("todos");
          },
        }
      : null,
    puedeBuscarDependencia &&
    alcanceBusqueda !== "todos" &&
    !(dependenciaSinTexto && alcanceBusqueda === "recibidos")
      ? {
          key: "alcance-dependencia",
          label: `Dependencia: ${ETIQUETAS_ALCANCE_DEPENDENCIA[alcanceBusqueda]}`,
          onRemove: () => setAlcanceBusqueda("todos"),
        }
      : null,
  ].filter(Boolean);

  function limpiarFiltros() {
    limpiarBusqueda();
    setAlcanceBusqueda("todos");
    setSoloHoy(false);
    setFiltroComunicacion("");
    setIndicadorConsulta("total");
    setFechaDesde("");
    setFechaHasta("");
  }

  function trasladoAprobado() {
    setRevisionConsulta((valor) => valor + 1);
  }

  function solicitudTrasladoGuardada() {
    focoTrasRecarga.current = solicitudTraslado.numero_radicado;
    setSolicitudTraslado(null);
    // «Solicitar traslado» desaparece al quedar pendiente: el foco pasa al número.
    botonTraslado.current?.closest("tr")?.querySelector(".ver-detalle")?.focus();
    cerrarDetalle();
    cerrarRespuesta();
    cerrarComprobante();
    setRevisionConsulta((valor) => valor + 1);
  }

  function navegarPestanas(evento, indice) {
    let siguiente;
    if (evento.key === "ArrowRight")
      siguiente = (indice + 1) % PESTANAS_DEPENDENCIA.length;
    else if (evento.key === "ArrowLeft")
      siguiente =
        (indice + PESTANAS_DEPENDENCIA.length - 1) %
        PESTANAS_DEPENDENCIA.length;
    else if (evento.key === "Home") siguiente = 0;
    else if (evento.key === "End") siguiente = PESTANAS_DEPENDENCIA.length - 1;
    else return;
    evento.preventDefault();
    const id = PESTANAS_DEPENDENCIA[siguiente][0];
    setPestanaConsulta(id);
    botonesPestanas.current[id]?.focus();
  }

  const respondeComoExcepcion = usuario.rol === "administrador";
  const faltaMotivoExcepcion = respondeComoExcepcion && motivoExcepcionCorto;
  const faltaPdfRespuesta = archivosRespuesta.length === 0;
  // Un aviso a la vez: el texto, el motivo del Administrador (spec 105) y el PDF (spec 104).
  let avisoEnvioRespuesta = "";
  let accionAvisoRespuesta = "Ir al espacio";
  if (pendientesRespuesta === 1)
    avisoEnvioRespuesta = "Completa 1 espacio de la plantilla para poder enviar.";
  else if (pendientesRespuesta > 1)
    avisoEnvioRespuesta = `Completa ${pendientesRespuesta} espacios de la plantilla para poder enviar.`;
  else if (!textoRespuestaCorto && faltaMotivoExcepcion) {
    avisoEnvioRespuesta = "Escribe el motivo de la excepción para poder enviar.";
    accionAvisoRespuesta = "Ir al motivo";
  } else if (!textoRespuestaCorto && faltaPdfRespuesta) {
    avisoEnvioRespuesta = "Adjunta al menos un PDF para poder enviar.";
    accionAvisoRespuesta = "Ir a adjuntos";
  }
  const hayBorradorRespuesta = Boolean(
    respuestaSeleccionada &&
    (textoRespuestaModificado || motivoExcepcionEscrito || archivosRespuesta.length),
  );
  useEffect(() => {
    borradorRespuesta.current = hayBorradorRespuesta;
  }, [hayBorradorRespuesta]);
  const errorEnvioEsAdjunto = Boolean(
    errorEnvioRespuesta &&
    /pdf|cifrado|protegido|archivo|10 mb/i.test(errorEnvioRespuesta),
  );

  const tituloListado =
    indicadorConsulta === "total"
      ? "Listado de documentos recibidos"
      : `Radicados: ${ETIQUETAS_INDICADOR[indicadorConsulta]}`;
  const filtrosActivosResumen = (
    <div className="filtros-activos-resumen" aria-live="polite">
      {filtrosActivos.length ? (
        <ul
          className="filtros-activos-lista"
          aria-label="Filtros activos"
        >
          {filtrosActivos.map((filtro) => (
            <li key={filtro.key}>
              <button
                type="button"
                className="filtro-badge"
                onClick={filtro.onRemove}
                aria-label={`Quitar filtro ${filtro.label}`}
              >
                <span>{filtro.label}</span>
                <strong aria-hidden="true">×</strong>
              </button>
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );

  function alternarSeguimiento(numero) {
    setSeguimientosAbiertos((actual) => ({ ...actual, [numero]: !actual[numero] }));
  }

  function accionesRespuesta(radicado) {
    const claseAccion = "generar-comprobante accion-principal";
    return (
      <>
        {usuario.rol !== "ventanilla" &&
          !esGlobalRespuestaNoResponsable(radicado, usuario) &&
          !(
            usuario.rol === "administrador" &&
            String(radicado.tipo_comunicacion)
              .trim()
              .toLowerCase() === "interna" &&
            !radicado.destino_todas_dependencias
          ) &&
          requiereRespuesta(radicado) &&
          !esFinal(radicado) && (
            <button
              type="button"
              className={claseAccion}
              onClick={() =>
                abrirFormularioRespuesta(radicado)
              }
            >
              Responder
            </button>
          )}
        {usuario.rol === "funcionario" &&
          usuario.dependencia_id === radicado.dependencia_remitente_id &&
          radicado.respuesta_interna_pendiente && (
          <small role="status">
            Nueva respuesta interna sin abrir
          </small>
        )}
        {["Respondido", "Entregado"].includes(
          estadoRespuestaRadicado(radicado),
        ) && puedeVerRespuestaGlobal(radicado, usuario) && (
          <button
            type="button"
            className={claseAccion}
            onClick={() => consultarRespuesta(radicado)}
          >
            Ver respuesta
          </button>
        )}
      </>
    );
  }

  const respuestaExterna =
    String(respuestaConsultada?.radicado.tipo_comunicacion).trim().toLowerCase() === "externa";
  // Tras registrar o anular una entrega manda el estado del radicado; en globales, el resumen.
  const estadoConsultado = ["Respondido", "Entregado"].includes(respuestaConsultada?.radicado.estado)
    ? respuestaConsultada.radicado.estado
    : respuestaConsultada && estadoRespuestaRadicado(respuestaConsultada.radicado);
  const respuestaPublicada = respuestaConsultada?.publicacion_portal_estado === "publicada";
  const acusePortal = respuestaConsultada?.portal_acuse_confirmado_en;

  return (
    <div
      className={`page-consult app-page consulta-operativa ${esDependencia ? "consulta-dependencia" : "consulta-ventanilla"}`}
    >
      <EncabezadoAplicacion usuario={usuario} pantallaActual="consultar" />
      <main id="contenido-principal" className="consult-main">
        <header className="consulta-intro">
          <h1>Consultar radicados</h1>
          {esDependencia ? (
            <p>{usuario.dependencia_nombre || "Mi dependencia"}</p>
          ) : (
            <a href="index.html">Registrar nuevo radicado</a>
          )}
        </header>
        {esDependencia && (
          <>
            <nav
              className="consulta-pestanas"
              role="tablist"
              aria-label="Secciones de consulta"
            >
              {PESTANAS_DEPENDENCIA.map(([id, nombre], indice) => (
                <button
                  key={id}
                  type="button"
                  role="tab"
                  id={`consulta-tab-${id}`}
                  ref={(nodo) => {
                    botonesPestanas.current[id] = nodo;
                  }}
                  aria-selected={pestanaConsulta === id}
                  aria-controls={`consulta-panel-${id}`}
                  tabIndex={0}
                  onClick={() => setPestanaConsulta(id)}
                  onKeyDown={(evento) => navegarPestanas(evento, indice)}
                >
                  {nombre}
                  {id === "respuestas" &&
                    !resumenRespuestasInternas?.cargando &&
                    !resumenRespuestasInternas?.error &&
                    Number.isSafeInteger(
                      resumenRespuestasInternas?.resumen?.pendientes,
                    ) &&
                    resumenRespuestasInternas.resumen.pendientes > 0 && (
                      <span
                        className="consulta-pestana-insignia"
                        aria-label={`${resumenRespuestasInternas.resumen.pendientes} ${resumenRespuestasInternas.resumen.pendientes === 1 ? "respuesta interna sin abrir" : "respuestas internas sin abrir"}`}
                      >
                        {resumenRespuestasInternas.resumen.pendientes} nueva
                        {resumenRespuestasInternas.resumen.pendientes === 1 ? "" : "s"}
                      </span>
                    )}
                </button>
              ))}
            </nav>
            <PanelConsulta habilitado id="respuestas" actual={pestanaConsulta}>
              <RespuestasInternas
                key={usuario.id}
                usuario={usuario}
                directa
                activa={pestanaConsulta === "respuestas"}
                alResumen={setResumenRespuestasInternas}
                alVerTrazabilidad={abrirDetalle}
                alRadicadoActualizado={actualizarRadicadoTrasApertura}
              />
            </PanelConsulta>
          </>
        )}
        {esDependencia && (
          <PanelConsulta habilitado id="traslados" actual={pestanaConsulta}>
            <BandejaTraslados
              usuario={usuario}
              revision={revisionConsulta}
              alGuardar={trasladoAprobado}
              directa={esDependencia}
              activa={pestanaConsulta === "traslados"}
            />
          </PanelConsulta>
        )}
        <PanelConsulta
          habilitado={esDependencia}
          id="radicados"
          actual={pestanaConsulta}
        >
          {!esDependencia && (
            <BandejaTraslados
              usuario={usuario}
              revision={revisionConsulta}
              alGuardar={trasladoAprobado}
            />
          )}
          {mensajeTraslado && (
            <MensajeEstado tono="success">{mensajeTraslado}</MensajeEstado>
          )}
          {solicitudTraslado && (
            <SolicitudTraslado
              key={solicitudTraslado.numero_radicado}
              radicado={solicitudTraslado}
              plazo={
                requiereRespuesta(solicitudTraslado) ? (
                  <>
                    {formatearFechaDia(solicitudTraslado.fecha_limite_actual)}{" "}
                    {mostrarSemaforoDetalle(solicitudTraslado) && (
                      <span className={claseSemaforo(solicitudTraslado.semaforo)}>
                        <i className="semaforo__dot" aria-hidden="true" />
                        {solicitudTraslado.semaforo.texto}
                      </span>
                    )}
                  </>
                ) : (
                  "No aplica"
                )
              }
              alCerrar={() => {
                setSolicitudTraslado(null);
                botonTraslado.current?.focus();
              }}
              alGuardar={(resultado) => {
                setMensajeTraslado(
                  `Solicitud de traslado confirmada para ${resultado.numero_radicado}. Consulta Traslados para ver su estado.`,
                );
                solicitudTrasladoGuardada();
              }}
            />
          )}

          <section
            className="consulta-bloque consulta-bloque--indicadores"
            aria-label="Indicadores principales"
          >
            <div className="dashboard-cards" aria-label="Resumen y filtros">
              <button
                className={`dashboard-card dashboard-card--total ${!hayFiltrosActivos ? "filtro-activo" : ""}`}
                type="button"
                aria-pressed={!hayFiltrosActivos}
                onClick={limpiarFiltros}
              >
                <span>Total</span>
                <strong>{resumenConsulta.total}</strong>
                <small>Mostrar todos los registros</small>
              </button>
              {[
                ["por_vencer", "por-vencer", "Vencen hoy o en los próximos 3 días"],
                ["vencidos", "vencidos", "Superaron su fecha límite"],
              ].map(([indicador, clase, ayuda]) => {
                const activa = indicadorConsulta === indicador;
                return (
                  <button
                    key={indicador}
                    className={`dashboard-card dashboard-card--${clase} ${activa ? "filtro-activo" : ""}`}
                    type="button"
                    aria-pressed={activa}
                    onClick={() => setIndicadorConsulta(activa ? "total" : indicador)}
                  >
                    <span>{ETIQUETAS_INDICADOR[indicador]}</span>
                    <strong>{resumenConsulta[indicador]}</strong>
                    <small>{ayuda}</small>
                  </button>
                );
              })}
              <button
                className={`dashboard-card dashboard-card--hoy ${soloHoy ? "filtro-activo" : ""}`}
                type="button"
                aria-pressed={soloHoy}
                onClick={() => setSoloHoy((valor) => !valor)}
              >
                <span>Registrados hoy</span>
                <strong>{radicadosHoy}</strong>
                <small>Activar o quitar filtro de hoy</small>
              </button>
              <a className="consulta-ir-alertas" href="#seccion-alertas">
                Ver alertas por dependencia
              </a>
            </div>
          </section>

          <HojaConsulta titulo={tituloListado}>
          <section className="consult-filters" aria-label="Buscar y filtrar">
            <label htmlFor="busqueda-radicados">Buscar radicados</label>
            <BuscadorRadicados
              key={reinicioBusqueda}
              dependencias={puedeBuscarDependencia ? dependencias : []}
              puedeBuscarDependencia={puedeBuscarDependencia}
              busquedaConsulta={busquedaConsulta}
              alBuscar={confirmarBusqueda}
              alCambiarEstadoPendiente={setBusquedaPendiente}
            />
            {puedeBuscarDependencia && (
              <div className="consulta-alcance">
                <label htmlFor="alcance-busqueda">Buscar dependencia en</label>
                <select
                  id="alcance-busqueda"
                  value={alcanceBusqueda}
                  onChange={(evento) => setAlcanceBusqueda(evento.target.value)}
                  aria-label="Buscar dependencia en"
                  aria-describedby="alcance-busqueda-ayuda"
                >
                  <option value="todos">Todos</option>
                  <option value="recibidos">Recibidos / destino</option>
                  <option value="enviados">Enviados / remitente</option>
                  <option value="asignados">Asignados / seguimiento</option>
                </select>
                <small id="alcance-busqueda-ayuda">
                  {alcanceBusqueda === "todos"
                    ? ""
                    : cargando
                      ? "Actualizando este alcance…"
                      : `Aplicado: ${ETIQUETAS_ALCANCE_DEPENDENCIA[alcanceAplicado]}`}
                </small>
              </div>
            )}
            <label
              className="consulta-tipo"
              htmlFor="filtro-tipo-comunicacion"
            >
              Tipo de comunicación
              <select
                id="filtro-tipo-comunicacion"
                name="filtro_tipo_comunicacion"
                value={filtroComunicacion}
                onChange={(evento) =>
                  setFiltroComunicacion(evento.target.value)
                }
                disabled={cargando}
              >
                <option value="">Todos</option>
                <option value="interna">Interna</option>
                <option value="externa">Externa</option>
              </select>
            </label>
            <div className="consulta-estado">
              <p
                role="status"
                aria-label="Estado de la consulta de radicados"
                aria-live="polite"
              >
                {cargando
                  ? "Cargando radicados…"
                  : mensajeError
                    ? `No se pudieron cargar radicados. ${mensajeError}`
                    : busquedaPendiente
                      ? "Escribe y presiona Buscar para aplicar el texto."
                      : `Mostrando ${radicadosVisibles.length} de ${paginacion.total}. ${hayFiltrosActivos ? "Hay filtros activos." : "Sin filtros activos."}`}
              </p>
              {filtrosActivosResumen}
              <button
                type="button"
                onClick={limpiarFiltros}
                disabled={!hayFiltrosActivos}
              >
                Limpiar filtros
              </button>
              {mensajeError && (
                <button
                  type="button"
                  onClick={() => setRevisionConsulta((valor) => valor + 1)}
                >
                  Reintentar consulta
                </button>
              )}
            </div>
          </section>

          <section className="table-card">
            <p className="tabla-ayuda">
              En pantallas intermedias, desplaza la tabla para ver todas las
              columnas.
            </p>
            <div
              className="table-scroll"
              id="resultados-radicados"
              role="region"
              aria-label="Listado de radicados"
              tabIndex={0}
              ref={resultadosRadicados}
            >
              <table
                id="tabla-radicados"
                className="tabla-adaptable"
                role="table"
                aria-label="Radicados"
              >
                <thead role="rowgroup">
                  <tr role="row">
                    <th scope="col" role="columnheader">
                      Radicado
                    </th>
                    <th scope="col" role="columnheader">
                      Tipo / fecha
                    </th>
                    <th scope="col" role="columnheader">
                      Remitente
                    </th>
                    <th scope="col" role="columnheader">
                      Semáforo
                    </th>
                    <th scope="col" role="columnheader">
                      Estado
                    </th>
                    <th scope="col" role="columnheader">
                      Acciones
                    </th>
                  </tr>
                </thead>
                <tbody role="rowgroup">
                  {cargando ? (
                    <tr>
                      <td colSpan="6">Cargando radicados…</td>
                    </tr>
                  ) : mensajeError ? (
                    <tr>
                      <td colSpan="6" className="text-red-500">
                        {mensajeError}
                      </td>
                    </tr>
                  ) : radicadosVisibles.length === 0 ? (
                    <tr>
                      <td colSpan="6">
                        No se encontraron registros.
                        {hayFiltrosActivos &&
                          " Quita un filtro o cambia la búsqueda."}
                      </td>
                    </tr>
                  ) : (
                    radicadosVisibles.map((radicado) => {
                      const seguimientoAbierto = Boolean(
                        radicado.global_agrupado &&
                          seguimientosAbiertos[radicado.numero_radicado],
                      );
                      const idSeguimiento = `seguimiento-${String(radicado.numero_radicado).replace(/[^A-Za-z0-9_-]/g, "-")}`;
                      const clasePlazo =
                        CLASES_FILA_PLAZO[radicado.semaforo?.nivel] || "";
                      return (
                      <Fragment
                        key={`${radicado.numero_radicado}-${radicado.radicado_dependencia_id || "single"}`}
                      >
                      <tr
                        role="row"
                        className={
                          `${clasePlazo}${seguimientoAbierto ? " fila-con-seguimiento" : ""}`.trim() ||
                          undefined
                        }
                      >
                        <CeldaAdaptable etiqueta="Radicado">
                          <button
                            className="ver-detalle"
                            type="button"
                            onClick={(evento) => {
                              botonDetalle.current = evento.currentTarget;
                              abrirDetalle(radicado);
                            }}
                          >
                            {radicado.numero_radicado}
                          </button>
                          {radicado.asunto_documento && (
                            <p className="radicado-asunto">
                              {radicado.asunto_documento}
                            </p>
                          )}
                          {/* El semáforo ya lo dice cuando su nivel es sin_respuesta. */}
                          {!requiereRespuesta(radicado) &&
                            radicado.semaforo?.nivel !== "sin_respuesta" && (
                              <small className="regla-respuesta">
                                No requiere respuesta
                              </small>
                            )}
                          {radicado.destino_todas_dependencias === 1 &&
                            radicado.seguimiento_dependencia_nombre && (
                              <small>
                                Seguimiento:{" "}
                                {radicado.seguimiento_dependencia_nombre}
                              </small>
                            )}
                          {radicado.global_agrupado && (
                            <button
                              type="button"
                              className="seguimiento-boton"
                              aria-expanded={seguimientoAbierto}
                              aria-controls={
                                seguimientoAbierto ? idSeguimiento : undefined
                              }
                              onClick={() =>
                                alternarSeguimiento(radicado.numero_radicado)
                              }
                            >
                              {seguimientoAbierto ? "Ocultar" : "Ver"} seguimiento de{" "}
                              {radicado.resumen_global?.total_dependencias || radicado.asignaciones?.length || 0} dependencias
                            </button>
                          )}
                        </CeldaAdaptable>
                        <CeldaAdaptable etiqueta="Tipo / fecha">
                          <span
                            className={`badge-comunicacion badge-comunicacion--${obtenerTipoComunicacion(radicado)}`}
                          >
                            {obtenerTipoComunicacion(radicado)}
                          </span>
                          <small>{formatearFechaRadicacion(radicado)}</small>
                        </CeldaAdaptable>
                        <CeldaAdaptable etiqueta="Remitente">
                          <strong>
                            {radicado.remitente_nombre || "No registrado"}
                          </strong>
                          <small>
                            CC/NIT:{" "}
                            {radicado.remitente_documento ||
                              radicado.remitente_nit ||
                              "N/A"}
                          </small>
                          {!esDependencia && destinoRadicado(radicado) && (
                            <small className="radicado-destino">
                              Para: {destinoRadicado(radicado)}
                            </small>
                          )}
                        </CeldaAdaptable>
                        <CeldaAdaptable etiqueta="Semáforo">
                          <span
                            className={claseSemaforo(radicado.semaforo)}
                          >
                            <i className="semaforo__dot" />
                            {radicado.semaforo?.texto || "Sin calcular"}
                          </span>
                        </CeldaAdaptable>
                        <CeldaAdaptable etiqueta="Estado">
                          {radicado.global_agrupado ? (
                              <span className="estado-global tabla-etiqueta-consulta" aria-label={`Estado global de ${radicado.numero_radicado}`}>
                              {radicado.resumen_global?.estado_global || radicado.estado || "Pendiente"}
                            </span>
                          ) : esFinal(radicado) &&
                          !guardandoEstados[claveEstado(radicado)] ? (
                            <span
                              className="estado-final tabla-etiqueta-consulta"
                              aria-label={`Estado de ${radicado.numero_radicado}: ${radicado.estado}`}
                            >
                              {radicado.estado}
                            </span>
                          ) : (
                            <select
                              id={`estado-radicado-${String(radicado.numero_radicado).replace(/[^A-Za-z0-9_-]/g, "-")}-${String(radicado.radicado_dependencia_id || "single").replace(/[^A-Za-z0-9_-]/g, "-")}`}
                              name={`estado_radicado_${String(radicado.numero_radicado).replace(/[^A-Za-z0-9_-]/g, "_")}_${String(radicado.radicado_dependencia_id || "single").replace(/[^A-Za-z0-9_-]/g, "_")}`}
                              aria-label={`Estado de ${radicado.numero_radicado}`}
                              disabled={
                                usuario.rol === "ventanilla" ||
                                estadoBloqueadoPorTraslado(radicado) ||
                                guardandoEstados[claveEstado(radicado)]
                              }
                              value={radicado.estado || "Recibido"}
                              onChange={(evento) =>
                                cambiarEstado(radicado, evento.target.value)
                              }
                            >
                              {estadosParaRadicado(radicado, usuario).map(
                                (estadoPosible) => (
                                  <option
                                    key={estadoPosible}
                                    disabled={
                                      (!ESTADOS_POSIBLES.includes(
                                        estadoPosible,
                                      ) &&
                                        estadoPosible !== "Enterado") ||
                                      (["funcionario", "ventanilla"].includes(
                                        usuario.rol,
                                      ) &&
                                        !requiereRespuesta(radicado) &&
                                        (estadoPosible === "Enterado" ||
                                          !["Recibido", "Enterado"].includes(
                                            estadoPosible,
                                          )))
                                    }
                                  >
                                    {estadoPosible}
                                  </option>
                                ),
                              )}
                            </select>
                          )}
                          {estadoBloqueadoPorTraslado(radicado) &&
                            !esFinal(radicado) && (
                              <>
                                <small role="status">
                                  Traslado pendiente de decisión
                                </small>
                              </>
                            )}
                          {guardandoEstados[claveEstado(radicado)] && (
                            <small role="status">Guardando estado…</small>
                          )}
                          {erroresEstado[claveEstado(radicado)] && (
                            <small role="alert">
                              {erroresEstado[claveEstado(radicado)]}
                            </small>
                          )}
                        </CeldaAdaptable>
                        <CeldaAdaptable etiqueta="Acciones">
                          {accionesRespuesta(radicado)}
                          {usuario.rol === "funcionario" &&
                            !radicado.destino_todas_dependencias &&
                            Number(radicado.dependencia_destino_id) > 0 &&
                            !estadoBloqueadoPorTraslado(radicado) &&
                            !esFinal(radicado) && (
                              <button
                                type="button"
                                className="generar-comprobante"
                                onClick={(evento) => {
                                  botonTraslado.current = evento.currentTarget;
                                  setSolicitudTraslado(radicado);
                                }}
                              >
                                Solicitar traslado
                              </button>
                            )}
                          <button
                            className="generar-comprobante"
                            disabled={generandoComprobante}
                            type="button"
                            onClick={() => mostrarComprobante(radicado)}
                          >
                            Ver comprobante
                          </button>
                          {usuario.rol === "administrador" &&
                            String(radicado.tipo_comunicacion).trim().toLowerCase() === "externa" && (
                              <button
                                className="generar-comprobante"
                                type="button"
                                onClick={() => abrirRotacionPin(radicado)}
                                disabled={rotandoPin}
                              >
                                Rotar PIN
                              </button>
                            )}
                          {esGlobalConRespuesta(radicado) &&
                            Boolean(radicado.respuesta_disponible) &&
                            !puedeVerRespuestaGlobal(radicado, usuario) && (
                              <small role="status">Respuesta recibida; contenido reservado.</small>
                            )}
                        </CeldaAdaptable>
                      </tr>
                      {seguimientoAbierto && (
                        <tr
                          role="row"
                          className={`${clasePlazo} fila-seguimiento`.trim()}
                        >
                          <td role="cell" colSpan="6">
                            <PanelSeguimientoGlobal
                              id={idSeguimiento}
                              radicado={radicado}
                              dependencias={dependencias}
                              alCorregirResponsable={corregirDependenciaResponsable}
                            />
                          </td>
                        </tr>
                      )}
                      </Fragment>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </section>

          {paginacion.paginas > 1 && (
            <nav
              className="alerts-controls"
              aria-label="Paginación de radicados"
            >
              <button
                type="button"
                disabled={cargando || paginaConsulta <= 1}
                onClick={() =>
                  setNavegacion({
                    filtros: filtrosConsulta,
                    pagina: paginaConsulta - 1,
                  })
                }
              >
                Anterior
              </button>
              <span>
                Página {paginaConsulta} de {Math.max(1, paginacion.paginas)}
              </span>
              <button
                type="button"
                disabled={cargando || paginaConsulta >= paginacion.paginas}
                onClick={() =>
                  setNavegacion({
                    filtros: filtrosConsulta,
                    pagina: paginaConsulta + 1,
                  })
                }
              >
                Siguiente
              </button>
            </nav>
          )}
          </HojaConsulta>
          <section
            id="seccion-alertas"
            className="alerts-card"
            ref={seccionAlertas}
            aria-labelledby="alertas-titulo"
          >
            <h2 id="alertas-titulo">Alertas por dependencia</h2>
            <p className="alertas-nota">
              Seguimiento de plazos de respuesta de la dependencia seleccionada.
            </p>
            <div className="alerts-controls">
              <div className="alertas-filtro">
                <label htmlFor="alertas-dependencia">Dependencia</label>
                <select
                  id="alertas-dependencia"
                  name="dependencia_alertas"
                  value={dependenciaAlertas}
                  disabled={usuario.rol === "funcionario"}
                  onChange={(evento) => {
                    setPaginaAlertas(1);
                    setCargandoAlertas(false);
                    setDependenciaAlertas(evento.target.value);
                    setResumenAlertas({ porVencer: [], vencidos: [] });
                    setPaginacionAlertas({ paginas: 0, total: 0 });
                    setErrorAlertas("");
                    setConsultaAlertasValida(false);
                    setEstadoAlertas(
                      "Elige una dependencia para consultar alertas.",
                    );
                  }}
                >
                  <option value="">Selecciona una dependencia</option>
                  {dependencias.map((dep) => (
                    <option key={dep.id} value={dep.id}>
                      {dep.nombre}
                    </option>
                  ))}
                </select>
              </div>
              <button
                type="button"
                disabled={!dependenciaAlertas || cargandoAlertas}
                onFocus={() => {
                  seccionAlertas.current?.scrollIntoView({
                    behavior: window.matchMedia?.(
                      "(prefers-reduced-motion: reduce)",
                    ).matches
                      ? "auto"
                      : "smooth",
                    block: "nearest",
                    inline: "nearest",
                  });
                }}
                onClick={cargarAlertas}
              >
                Actualizar alertas
              </button>
            </div>
            {errorAlertas ? (
              <p className="alertas-error" role="alert">
                {errorAlertas}
              </p>
            ) : !dependenciaAlertas ? (
              <div className="alertas-vacio">
                <MensajeEstado>{estadoAlertas}</MensajeEstado>
              </div>
            ) : cargandoAlertas ? (
              <MensajeEstado>{estadoAlertas}</MensajeEstado>
            ) : (
              consultaAlertasValida && (
                <>
                  {renderPaginacionAlertas("superior")}
                  {paginacionAlertas.total === 0 ? (
                    <div className="alertas-vacio">
                      <h3>Sin alertas para esta dependencia</h3>
                      <p>
                        No hay radicados próximos a vencer ni vencidos en esta
                        consulta.
                      </p>
                    </div>
                  ) : (
                    <>
                      <MensajeEstado>{estadoAlertas}</MensajeEstado>
                      <div className="alerts-columns">
                        {[
                          ["porVencer", "Próximos a vencer", "alerta"],
                          ["vencidos", "Vencidos", "vencido"],
                        ].map(([grupo, titulo, nivel]) => (
                          <section
                            className={`alertas-grupo alertas-grupo--${nivel}`}
                            key={grupo}
                            aria-label={titulo}
                          >
                            <div className="alertas-grupo-cabecera">
                              <h3>{titulo}</h3>
                              <span>
                                {resumenAlertas[grupo].length} en esta página
                              </span>
                            </div>
                            {resumenAlertas[grupo].length ? (
                              <ul className="alertas-listado">
                                {resumenAlertas[grupo].map((radicado) => (
                                  <li
                                    className="alertas-tarjeta"
                                    key={claveEstado(radicado)}
                                  >
                                    <h4>{radicado.numero_radicado}</h4>
                                    <span
                                      className={`alertas-etiqueta alertas-etiqueta--${nivel}`}
                                    >
                                      {radicado.semaforo?.texto || titulo}
                                    </span>
                                    <dl>
                                      <div>
                                        <dt>Remitente</dt>
                                        <dd>
                                          {radicado.remitente_nombre ||
                                            "No registrado"}
                                        </dd>
                                      </div>
                                      <div>
                                        <dt>Fecha límite</dt>
                                        <dd>
                                          {radicado.fecha_limite_actual ||
                                            "No registrada"}
                                        </dd>
                                      </div>
                                    </dl>
                                  </li>
                                ))}
                              </ul>
                            ) : (
                              <p className="alertas-grupo-vacio">
                                Sin alertas de este grupo en esta página.
                              </p>
                            )}
                          </section>
                        ))}
                      </div>
                    </>
                  )}
                </>
              )
            )}
            {renderPaginacionAlertas("inferior")}
          </section>
        </PanelConsulta>
      </main>
      <PiePagina />

      {generandoComprobante && <p role="status">Generando comprobante…</p>}
      <dialog
        ref={dialogoDetalle}
        id="modal-detalle"
        aria-labelledby="detalle-radicado-titulo"
        onClose={() => {
          if (!dialogoDetalle.current?.open) cerrarDetalle();
        }}
        onCancel={(evento) => {
          evento.preventDefault();
          cerrarDetalle();
        }}
      >
        {radicadoSeleccionado && (
          <div className="modal-dialog">
            <div className="modal-header">
              <h2
                id="detalle-radicado-titulo"
                ref={tituloDetalle}
                tabIndex={-1}
              >
                Detalle del radicado:{" "}
                <span className="detalle-numero">
                  {radicadoSeleccionado.numero_radicado}
                </span>
              </h2>
              <button
                type="button"
                className="modal-close"
                aria-label="Cerrar detalle del radicado"
                onClick={cerrarDetalle}
              >
                ×
              </button>
            </div>
            <div className="modal-content">
              <section
                className="detalle-seccion detalle-asunto-seccion"
                aria-labelledby="detalle-asunto-titulo"
              >
                <h3 id="detalle-asunto-titulo">Asunto</h3>
                <p className="detalle-asunto">
                  {radicadoSeleccionado.asunto_documento ||
                    "Asunto no registrado."}
                </p>
              </section>
              <div className="detalle-lateral">
                <section
                  className="detalle-resumen"
                  aria-label="Resumen del radicado"
                >
                  <CampoDetalle etiqueta="Fecha límite" clase="detalle-plazo">
                    {requiereRespuesta(radicadoSeleccionado)
                      ? formatearFechaDia(
                          radicadoSeleccionado.fecha_limite_actual,
                        )
                      : "No aplica"}{" "}
                    {mostrarSemaforoDetalle(radicadoSeleccionado) && (
                      <span
                        className={claseSemaforo(radicadoSeleccionado.semaforo)}
                      >
                        <i className="semaforo__dot" aria-hidden="true" />
                        {radicadoSeleccionado.semaforo.texto}
                      </span>
                    )}
                  </CampoDetalle>
                  <CampoDetalle etiqueta="Estado">
                    <span
                      className={`detalle-badge detalle-badge--estado-${claseEstadoDetalle(radicadoSeleccionado.estado)}`}
                    >
                      {radicadoSeleccionado.estado || "Recibido"}
                    </span>
                  </CampoDetalle>
                  <CampoDetalle
                    etiqueta={
                      esGlobal(radicadoSeleccionado)
                        ? "Destino compartido"
                        : "Dependencia responsable actual"
                    }
                    valor={
                      esGlobal(radicadoSeleccionado)
                        ? "Todas las dependencias asignadas"
                        : radicadoSeleccionado.dependencia_destino
                    }
                  />
                  {esGlobal(radicadoSeleccionado) && (
                    <CampoDetalle
                      etiqueta="Seguimiento mostrado"
                      valor={
                        radicadoSeleccionado.seguimiento_dependencia_nombre ||
                        "Cada dependencia tiene su propio estado y respuesta"
                      }
                    />
                  )}
                  <CampoDetalle etiqueta="Requisito de respuesta">
                    <span
                      className={`detalle-badge ${requiereRespuesta(radicadoSeleccionado) ? "detalle-badge--requiere" : "detalle-badge--no-requiere"}`}
                    >
                      {requiereRespuesta(radicadoSeleccionado)
                        ? "Requiere respuesta"
                        : "No requiere respuesta"}
                    </span>
                  </CampoDetalle>
                  <CampoDetalle
                    etiqueta="Fecha de radicación"
                    valor={formatearFechaRadicacion(radicadoSeleccionado)}
                  />
                  <CampoDetalle
                    etiqueta="Tiempo de respuesta"
                    valor={radicadoSeleccionado.tiempo_de_respuesta}
                  />
                  {radicadoSeleccionado.fecha_enterado && (
                    <CampoDetalle
                      etiqueta="Fecha de enterado"
                      valor={formatearFechaHoraLocalBogota(
                        radicadoSeleccionado.fecha_enterado,
                      )}
                    />
                  )}
                </section>
                <section
                  className="detalle-seccion"
                  aria-labelledby="detalle-remitente-titulo"
                >
                  <h3 id="detalle-remitente-titulo">Remitente</h3>
                  <div className="detalle-grid">
                    <CampoDetalle
                      etiqueta="Remitente"
                      valor={radicadoSeleccionado.remitente_nombre}
                    />
                    <CampoDetalle
                      etiqueta="Documento"
                      valor={
                        radicadoSeleccionado.remitente_documento ||
                        radicadoSeleccionado.remitente_nit
                      }
                    />
                    {radicadoSeleccionado.tipo_comunicacion === "Externa" && (
                      <>
                        <CampoDetalle
                          etiqueta="Tipo de persona"
                          valor={
                            radicadoSeleccionado.remitente_tipo_persona ===
                            "juridica"
                              ? "Jurídica"
                              : radicadoSeleccionado.remitente_tipo_persona ===
                                  "natural"
                                ? "Natural"
                                : "No registrado"
                          }
                        />
                        <CampoDetalle
                          etiqueta="Entidad / razón social"
                          valor={radicadoSeleccionado.remitente_entidad}
                        />
                        <CampoDetalle
                          etiqueta="NIT"
                          valor={radicadoSeleccionado.remitente_nit}
                        />
                      </>
                    )}
                    <CampoDetalle
                      etiqueta="Teléfono"
                      valor={radicadoSeleccionado.remitente_telefono}
                    />
                    <CampoDetalle
                      etiqueta="Correo"
                      valor={radicadoSeleccionado.remitente_email}
                    />
                  </div>
                </section>
                <section
                  className="detalle-seccion"
                  aria-labelledby="detalle-tramite-titulo"
                >
                  <h3 id="detalle-tramite-titulo">Trámite</h3>
                  <div className="detalle-grid">
                    <CampoDetalle
                      etiqueta="Clase de comunicación"
                      valor={radicadoSeleccionado.tipo_comunicacion}
                    />
                    {radicadoSeleccionado.tipo_comunicacion === "Interna" && (
                      <CampoDetalle
                        etiqueta="Dependencia remitente"
                        valor={
                          radicadoSeleccionado.dependencia_remitente ||
                          "No registrada"
                        }
                      />
                    )}
                    <CampoDetalle
                      etiqueta="Tipo de trámite"
                      valor={radicadoSeleccionado.tipo_tramite}
                    />
                    <CampoDetalle
                      etiqueta="Fundamento legal"
                      valor={radicadoSeleccionado.fundamento_legal_aplicado}
                      ancho
                    />
                  </div>
                </section>
              </div>
              <div className="detalle-principal">
                <section
                  className="detalle-seccion detalle-documentos"
                  aria-labelledby="detalle-documentos-titulo"
                >
                  <h3 id="detalle-documentos-titulo">Documentos adjuntos</h3>
                  <p role="status">{archivoAdjunto.estado}</p>
                  {archivoAdjunto.documentos.map((documento) => (
                    <p key={documento.id}>
                      <button
                        type="button"
                        onClick={() => abrirDocumentoAdjunto(documento)}
                      >
                        <span className="detalle-archivo-icono" aria-hidden="true">
                          PDF
                        </span>
                        Ver {documento.nombre_archivo || "archivo PDF"}
                      </button>
                    </p>
                  ))}
                  {archivoAdjunto.url && (
                    <>
                      <a
                        href={archivoAdjunto.url}
                        target="_blank"
                        rel="noreferrer"
                      >
                        Abrir PDF en otra pestaña
                      </a>
                      <iframe
                        title="Documento adjunto"
                        src={archivoAdjunto.url}
                      />
                    </>
                  )}
                </section>
                <section
                  className="detalle-seccion detalle-historial"
                  aria-labelledby="historial-radicado-titulo"
                >
                  <h3 id="historial-radicado-titulo">Historial de actuaciones</h3>
                  <ResumenTraslados
                    key={radicadoSeleccionado.numero_radicado}
                    numero={radicadoSeleccionado.numero_radicado}
                  />
                  <p className="timeline-ayuda">
                    Registros cargados en orden de registro, del más antiguo al
                    más reciente. Las fechas nuevas se muestran en hora de Bogotá.
                    Puedes cargar eventos anteriores si hay más historial.
                  </p>
                  {historial.error && <p role="alert">{historial.error}</p>}
                  {historial.cargando && historial.eventos.length === 0 && (
                    <p role="status">Cargando historial…</p>
                  )}
                  {!historial.cargando &&
                    !historial.error &&
                    historial.eventos.length === 0 && (
                      <p>No hay eventos de trazabilidad registrados.</p>
                    )}
                  {historial.eventos.length > 0 && (
                    <ol
                      className="radicado-timeline"
                      aria-label="Línea de tiempo del radicado"
                    >
                      {agruparEventos([...historial.eventos].reverse()).map(
                        (grupo) => {
                          return (
                            <li
                              key={grupo[0].id}
                              className={
                                grupo.length > 1 ? "timeline-grupo" : undefined
                              }
                            >
                              <div className="timeline-cabecera">
                                <time className="timeline-fecha">
                                  {presentarMinutoEvento(grupo[0])}
                                </time>
                                <p className="timeline-dato">
                                  <strong>Registrado por: </strong>
                                  {nombreActor(grupo[0])}
                                </p>
                                {grupo.length > 1 && (
                                  <p className="timeline-resumen-grupo">
                                    {grupo.length} registros del mismo usuario en
                                    este minuto. Cada evento conserva su hora; no
                                    son necesariamente acciones manuales
                                    separadas.
                                  </p>
                                )}
                              </div>
                              <ul className="timeline-subeventos">
                                {unificarEventosEntrega(grupo).map((evento) => (
                                  <li key={evento.id}>
                                    <article
                                      className={`timeline-evento${evento.event_type === "entrega_acreditada" ? " timeline-evento--entrega-final" : ""}${evento.event_type === "entrega_estado_restaurado" ? " timeline-evento--entrega-anulada" : ""}${evento.event_type === "respuesta_interna_abierta" ? " timeline-evento--entrega-interna" : ""}${esCierreInformativo(evento, radicadoSeleccionado) ? " timeline-evento--informativo-finalizado" : ""}`}
                                    >
                                      <h4>
                                        {esCierreInformativo(
                                          evento,
                                          radicadoSeleccionado,
                                        )
                                          ? "Trámite informativo enterado"
                                          : ETIQUETAS_EVENTO[evento.event_type] ||
                                            (evento.campo_modificado === "estado"
                                              ? "Cambio de estado histórico"
                                              : "Evento histórico")}
                                      </h4>
                                      <time className="timeline-fecha">
                                        {presentarFechaEvento(evento)}
                                      </time>
                                      {esEventoEntrega(evento) ? (
                                        <p className="timeline-dato timeline-responsable-entrega">
                                          <strong>
                                            Responsable de la actuación:{" "}
                                          </strong>
                                          {nombreActor(evento)}
                                          {evento.actor_role && (
                                            <>
                                              {" "}
                                              ·{" "}
                                              {ETIQUETAS_ROL[evento.actor_role] ||
                                                evento.actor_role}
                                            </>
                                          )}
                                        </p>
                                      ) : EVENTOS_PIN.has(evento.event_type) ? null : (
                                        <p className="timeline-dato">
                                          <strong>
                                            {esCierreInformativo(
                                              evento,
                                              radicadoSeleccionado,
                                            )
                                              ? "Dependencia que confirmó Enterado"
                                              : CONTEXTO_DEPENDENCIA[
                                                  evento.event_type
                                                ] ||
                                                "Dependencia asociada al evento"}
                                            :
                                          </strong>{" "}
                                          {evento.dependencia_nombre ||
                                            "No registrada en este evento"}
                                        </p>
                                      )}
                                      {evento.event_type ===
                                        "respuesta_interna_abierta" &&
                                        evento.actor_role && (
                                          <p className="timeline-dato timeline-responsable-entrega">
                                            <strong>
                                              Responsable de la apertura:{" "}
                                            </strong>
                                            {nombreActor(evento)} ·{" "}
                                            {ETIQUETAS_ROL[evento.actor_role] ||
                                              evento.actor_role}
                                          </p>
                                        )}
                                      {evento.event_type ===
                                        "regla_respuesta_aplicada" && (
                                        <p className="timeline-automatico">
                                          Registro automático: el sistema aplicó
                                          la regla del trámite al guardar el
                                          radicado; no es una respuesta enviada.
                                        </p>
                                      )}
                                      <p className="timeline-descripcion">
                                        {esCierreInformativo(
                                          evento,
                                          radicadoSeleccionado,
                                        )
                                          ? "La dependencia destinataria abrió el documento y confirmó que quedó enterada."
                                          : evento.event_type ===
                                              "respuesta_interna_abierta"
                                            ? DESCRIPCIONES_EVENTO.respuesta_interna_abierta
                                            : evento.event_type ===
                                                  "entrega_acreditada" &&
                                                evento.entrega_unificada
                                              ? DESCRIPCIONES_EVENTO.entrega_acreditada
                                              : evento.event_type ===
                                                    "entrega_estado_restaurado" &&
                                                  evento.entrega_unificada
                                                ? DESCRIPCIONES_EVENTO.entrega_anulada
                                                : evento.motivo ||
                                                  DESCRIPCIONES_EVENTO[
                                                    evento.event_type
                                                  ] ||
                                                  "Registro conservado del historial del expediente."}
                                      </p>
                                      {evento.event_type ===
                                        "respuesta_interna_abierta" && (
                                        <>
                                          <p className="timeline-dato">
                                            <strong>
                                              Canal de recepción del
                                              radicado:{" "}
                                            </strong>
                                            {presentarTipoRecepcion(
                                              radicadoSeleccionado.tipo_recepcion,
                                            )}
                                          </p>
                                          <p className="timeline-dato">
                                            <strong>
                                              Apertura de la respuesta:{" "}
                                            </strong>
                                            registrada en la aplicación web
                                          </p>
                                        </>
                                      )}
                                      {evento.motivo_actuacion_entrega && (
                                        <p className="timeline-detalle-entrega">
                                          <strong>Actuación registrada: </strong>
                                          {evento.motivo_actuacion_entrega}
                                        </p>
                                      )}
                                      {(evento.event_type === "estado_cambiado" ||
                                        evento.event_type ===
                                          "respuesta_enviada" ||
                                        evento.event_type ===
                                          "entrega_acreditada" ||
                                        evento.event_type ===
                                          "entrega_estado_restaurado" ||
                                        evento.event_type ===
                                          "respuesta_interna_abierta" ||
                                        evento.campo_modificado === "estado") &&
                                        (evento.valor_anterior ||
                                          evento.event_type ===
                                            "entrega_acreditada" ||
                                          evento.event_type ===
                                            "entrega_estado_restaurado" ||
                                          evento.event_type ===
                                            "respuesta_interna_abierta" ||
                                          esCierreInformativo(
                                            evento,
                                            radicadoSeleccionado,
                                          )) &&
                                        (evento.valor_nuevo ||
                                          evento.event_type ===
                                            "entrega_acreditada" ||
                                          evento.event_type ===
                                            "entrega_estado_restaurado" ||
                                          evento.event_type ===
                                            "respuesta_interna_abierta" ||
                                          esCierreInformativo(
                                            evento,
                                            radicadoSeleccionado,
                                          )) && (
                                          <p className="timeline-cambio">
                                            <strong>Estado del radicado: </strong>
                                            {evento.valor_anterior ||
                                              (esCierreInformativo(
                                                evento,
                                                radicadoSeleccionado,
                                              )
                                                ? "Recibido"
                                                : evento.event_type ===
                                                      "entrega_acreditada" ||
                                                    evento.event_type ===
                                                      "respuesta_interna_abierta"
                                                  ? "Respondido"
                                                  : "Entregado")}{" "}
                                            →{" "}
                                            {evento.valor_nuevo ||
                                              (esCierreInformativo(
                                                evento,
                                                radicadoSeleccionado,
                                              )
                                                ? "Enterado"
                                                : evento.event_type ===
                                                      "entrega_acreditada" ||
                                                    evento.event_type ===
                                                      "respuesta_interna_abierta"
                                                  ? "Entregado"
                                                  : "Respondido")}
                                          </p>
                                        )}
                                      {evento.event_type ===
                                        "respuesta_enviada" &&
                                        radicadoSeleccionado.tipo_comunicacion ===
                                          "Externa" && (
                                          <p className="timeline-aclaracion-evento">
                                            Se guardó la respuesta institucional.
                                            Este evento no acredita su envío ni su
                                            entrega al destinatario.
                                          </p>
                                        )}
                                      {evento.event_type ===
                                        "termino_ampliado" && (
                                        <p className="timeline-cambio">
                                          <strong>Fecha límite: </strong>
                                          {formatearFechaDia(
                                            evento.valor_anterior,
                                            "No registrada",
                                          )}{" "}
                                          →{" "}
                                          {formatearFechaDia(
                                            evento.valor_nuevo,
                                            "No registrada",
                                          )}
                                        </p>
                                      )}
                                      {[
                                        "traslado_solicitado",
                                        "traslado_aprobado",
                                      ].includes(evento.event_type) && (
                                        <p className="timeline-cambio">
                                          <strong>
                                            {evento.event_type ===
                                            "traslado_solicitado"
                                              ? "Destino propuesto: "
                                              : "Reasignación: "}
                                          </strong>
                                          {evento.valor_anterior} →{" "}
                                          {evento.valor_nuevo}
                                        </p>
                                      )}
                                    </article>
                                  </li>
                                ))}
                              </ul>
                            </li>
                          );
                        },
                      )}
                    </ol>
                  )}
                  {historial.hayMas && (
                    <button
                      type="button"
                      onClick={cargarMasHistorial}
                      disabled={historial.cargando}
                    >
                      {historial.cargando
                        ? "Cargando…"
                        : "Cargar eventos anteriores"}
                    </button>
                  )}
                     {(trazabilidadPortal.error || trazabilidadPortal.eventos.length > 0) &&
                       String(radicadoSeleccionado.tipo_comunicacion)
                     .trim()
                     .toLowerCase() === "externa" &&
                     ["Respondido", "Entregado"].includes(
                      String(radicadoSeleccionado.estado).trim(),
                    ) && (
                      <section
                        className="detalle-trazabilidad-portal"
                        aria-labelledby="trazabilidad-portal-titulo"
                      >
                        <h4 id="trazabilidad-portal-titulo">
                          Descargas y acuses digitales
                        </h4>
                        {trazabilidadPortal.cargando && (
                          <p role="status">
                            Cargando descargas y acuses del portal…
                          </p>
                     )}
                        {trazabilidadPortal.error && (
                          <>
                            <p role="alert">{trazabilidadPortal.error}</p>
                            <button
                              type="button"
                              onClick={() => {
                                const solicitud =
                                  ++solicitudTrazabilidadPortal.current;
                                cargarTrazabilidadPortal(
                                  radicadoSeleccionado,
                                  solicitud,
                                );
                              }}
                            >
                              Reintentar consulta del portal
                            </button>
                          </>
                        )}
                        {!trazabilidadPortal.cargando &&
                          !trazabilidadPortal.error &&
                          trazabilidadPortal.eventos.length === 0 && (
                            <p>
                              Todavía no hay descargas ni acuses digitales
                              registrados.
                            </p>
                          )}
                        {trazabilidadPortal.eventos.length > 0 && (
                          <ol
                            className="radicado-timeline"
                            aria-label="Descargas y acuses del portal web"
                          >
                            <li className="timeline-grupo">
                              <div className="timeline-cabecera">
                                <time className="timeline-fecha">
                                  {presentarMinutoEvento(
                                    trazabilidadPortal.eventos[0],
                                  )}
                                </time>
                                <p className="timeline-dato">
                                  <strong>Registrado por: </strong>Ciudadano
                                </p>
                                <p className="timeline-dato">
                                  <strong>Canal: </strong>Portal web
                                </p>
                                <p className="timeline-resumen-grupo">
                                  La descarga y el acuse se muestran en el orden
                                  en que ocurrieron.
                                </p>
                              </div>
                              <ul className="timeline-subeventos">
                                {trazabilidadPortal.eventos.map(
                                  (evento, indice) => (
                                    <li
                                      key={`${evento.tipo}:${evento.ocurrido_en_utc}:${indice}`}
                                    >
                                      <article className="timeline-evento">
                                        <h4>{evento.titulo}</h4>
                                        <time className="timeline-fecha">
                                          {formatearFechaHoraUtcBogota(
                                            evento.ocurrido_en_utc,
                                            { segundos: true },
                                          )}
                                        </time>
                                      </article>
                                    </li>
                                  ),
                                )}
                              </ul>
                            </li>
                          </ol>
                        )}
                      </section>
                    )}
                </section>
              </div>
            </div>
            <div className="modal-footer">
              <button type="button" onClick={cerrarDetalle}>
                Cerrar
              </button>
            </div>
          </div>
        )}
      </dialog>

      <dialog
        ref={dialogoRespuesta}
        className={`respuesta-dialog${respuestaConsultada && !vistaRegistroEntrega ? " respuesta-dialog--consulta" : ""}${respuestaSeleccionada ? " respuesta-dialog--formulario" : ""}`}
        aria-labelledby="respuesta-dialogo-titulo"
        onClose={() => {
          if (dialogoRespuesta.current?.open) return;
          if (borradorRespuesta.current) {
            // Repetir Escape puede cerrar el diálogo sin avisar: se reabre con el borrador.
            dialogoRespuesta.current.showModal();
            if (!respuestaEnProceso.current) setConfirmandoDescarte(true);
            return;
          }
          cerrarRespuesta();
        }}
        onCancel={(evento) => {
          if (selectorArchivosRespuestaAbierto.current) {
            evento.preventDefault();
            selectorArchivosRespuestaAbierto.current = false;
            window.setTimeout(() => {
              botonSeleccionArchivosRespuesta.current?.focus({
                preventScroll: true,
              });
            }, 0);
            return;
          }
          if (selectorArchivosEntregaAbierto.current) {
            evento.preventDefault();
            selectorArchivosEntregaAbierto.current = false;
            window.setTimeout(() => {
              if (botonSelectorArchivosEntrega.current?.isConnected) {
                botonSelectorArchivosEntrega.current.focus({ preventScroll: true });
              }
            }, 0);
            return;
          }
          if (confirmandoRetiro) {
            evento.preventDefault();
            cancelarRetiroPortal();
            return;
          }
          evento.preventDefault();
          if (confirmandoDescarte) seguirEscribiendo();
          else if (plantillaPorAplicar) resolverReemplazo(false);
          else solicitarCierreRespuesta();
        }}
      >
        {respuestaConsultada && (
          <div className="modal-dialog">
            <div className="modal-header">
              <h2
                id="respuesta-dialogo-titulo"
                ref={tituloRespuesta}
                tabIndex={-1}
              >
                  {vistaRegistroEntrega
                    ? "Registrar envío/entrega"
                    : "Respuesta institucional"}{" "}
                  <span className="respuesta-numero">
                    Trámite principal: {respuestaConsultada.radicado.numero_radicado}
                  </span>
              </h2>
              <button
                type="button"
                className="modal-close"
                aria-label="Cerrar"
                onClick={cerrarRespuesta}
                disabled={guardandoEntrega}
              >
                ×
              </button>
            </div>
            <div className="modal-content">
              {respuestaConsultada.guardada && !vistaRegistroEntrega && (
                <p role="status" className="respuesta-aviso-guardado">
                  Respuesta guardada correctamente.
                  {respuestaConsultada.radicado.numero_radicado_respuesta && (
                    <>
                      {" "}
                      Radicado de respuesta:{" "}
                      <strong>{respuestaConsultada.radicado.numero_radicado_respuesta}</strong>.
                    </>
                  )}
                  {respuestaExterna &&
                    (respuestaConsultada.radicado.estado === "Entregado"
                      ? " La entrega final está registrada. Consulta el canal y la evidencia en la trazabilidad."
                      : " Esto no acredita su envío ni su entrega al destinatario.")}
                </p>
              )}
              {respuestaConsultada.cargando ? (
                <p role="status">Cargando respuesta y documentos…</p>
              ) : respuestaConsultada.error ? (
                <div>
                  {mensajePublicacionPortal && <p role="status">{mensajePublicacionPortal}</p>}
                  <p role="alert">{respuestaConsultada.error}</p>
                  <button
                    type="button"
                    onClick={() =>
                      consultarRespuesta(respuestaConsultada.radicado, {
                        guardada: respuestaConsultada.guardada,
                        conservarVista: respuestaConsultada.conservarVista,
                      })
                    }
                  >
                    Reintentar consulta de respuesta
                  </button>
                </div>
              ) : (
                <div className="respuesta-contenido-consultado">
                  <section
                    className="detalle-seccion respuesta-grupo respuesta-consulta-contenido"
                    aria-labelledby="respuesta-contenido-titulo"
                    hidden={vistaRegistroEntrega}
                  >
                    <h3 id="respuesta-contenido-titulo">
                      Contenido de la respuesta
                    </h3>
                    <p className="detalle-asunto">
                      {respuestaConsultada.contenido}
                    </p>
                  </section>
                  <aside
                    className="respuesta-ficha"
                    aria-label="Estado y datos de la respuesta"
                    hidden={vistaRegistroEntrega}
                  >
                    <section className="respuesta-ficha-estado" aria-label="Estado del trámite">
                      <p>
                        <span
                          className={`detalle-badge detalle-badge--estado-${claseEstadoDetalle(estadoConsultado)}`}
                        >
                          {estadoConsultado}
                        </span>
                      </p>
                      {respuestaExterna && (
                        <p role="status">
                          {respuestaConsultada.radicado.estado === "Entregado"
                            ? "Entrega final registrada; consulta el canal y la evidencia en la trazabilidad."
                            : "Respuesta registrada; pendiente de entrega por Ventanilla."}
                        </p>
                      )}
                    </section>
                    {respuestaExterna &&
                      ["administrador", "ventanilla"].includes(usuario.rol) && (
                        <section
                          className="portal-publicacion"
                          aria-label="Publicación en portal ciudadano"
                        >
                          <div className="portal-publicacion-cabecera">
                            <h3>Portal ciudadano</h3>
                            <span
                              className={`detalle-badge${respuestaPublicada ? " detalle-badge--publicada" : ""}`}
                            >
                              {respuestaPublicada ? "Publicada" : "Sin publicar"}
                            </span>
                          </div>
                          <p role="status">
                            {respuestaPublicada
                              ? <>Publicada por {respuestaConsultada.publicacion_portal_actor_nombre || "usuario autorizado"} · <span className="portal-publicacion-fecha">{formatearFechaHoraUtcBogota(respuestaConsultada.publicacion_portal_fecha_utc)}</span></>
                              : "La respuesta todavía no está publicada. Publicarla no acredita su entrega final."}
                          </p>
                          {acusePortal && (
                            <p role="status" className="portal-publicacion-acuse">
                              El ciudadano confirmó la recepción: {formatearFechaHoraUtcBogota(acusePortal)}. La publicación y la entrega ya no se pueden retirar ni alterar.
                            </p>
                          )}
                          {mensajePublicacionPortal && (
                            <p role="status" className="entregas-mensaje entregas-mensaje--exito">
                              {mensajePublicacionPortal}
                            </p>
                          )}
                          {errorPublicacionPortal && (
                            <p role="alert" className="entregas-mensaje entregas-mensaje--error">
                              {errorPublicacionPortal}
                            </p>
                          )}
                          {!respuestaPublicada && (
                            <button
                              type="button"
                              className="entregas-boton entregas-boton--primario"
                              disabled={publicandoPortal}
                              onClick={() => cambiarPublicacionPortal("publicar")}
                            >
                              {publicandoPortal ? "Publicando…" : "Publicar respuesta en portal"}
                            </button>
                          )}
                          {respuestaPublicada && !acusePortal && !confirmandoRetiro && (
                            <button
                              ref={botonRetirarPortal}
                              type="button"
                              className="entregas-boton"
                              disabled={publicandoPortal}
                              onClick={() => setConfirmandoRetiro(true)}
                            >
                              Retirar del portal
                            </button>
                          )}
                          {respuestaPublicada && !acusePortal && confirmandoRetiro && (
                            <div
                              className="portal-publicacion-confirmacion"
                              role="group"
                              aria-labelledby="retiro-portal-titulo"
                              aria-describedby="retiro-portal-ayuda"
                            >
                              <strong id="retiro-portal-titulo">
                                ¿Retirar la respuesta del portal?
                              </strong>
                              <p id="retiro-portal-ayuda">
                                El ciudadano dejará de verla. Podrás publicarla de nuevo.
                              </p>
                              <div className="entregas-acciones">
                                <button
                                  type="button"
                                  className="entregas-boton entregas-boton--peligro"
                                  disabled={publicandoPortal}
                                  onClick={() => cambiarPublicacionPortal("retirar")}
                                >
                                  {publicandoPortal ? "Retirando…" : "Sí, retirar"}
                                </button>
                                <button
                                  ref={botonCancelarRetiro}
                                  type="button"
                                  className="entregas-boton"
                                  disabled={publicandoPortal}
                                  onClick={cancelarRetiroPortal}
                                >
                                  Cancelar
                                </button>
                              </div>
                            </div>
                          )}
                        </section>
                      )}
                    <section
                      className="detalle-resumen"
                      aria-label="Resumen de la respuesta"
                    >
                      {respuestaConsultada.numero_radicado_respuesta && (
                        <CampoDetalle etiqueta="Radicado de respuesta">
                          <span className="respuesta-numero-valor">
                            {respuestaConsultada.numero_radicado_respuesta}
                          </span>
                        </CampoDetalle>
                      )}
                      <CampoDetalle
                        etiqueta="Respondida por"
                        valor={respuestaConsultada.funcionario_nombre}
                      />
                      <CampoDetalle
                        etiqueta="Dependencia responsable"
                        valor={
                          respuestaConsultada.dependencia_responsable ||
                          "No registrada"
                        }
                      />
                      <CampoDetalle
                        etiqueta="Fecha de registro de respuesta"
                        valor={formatearFechaHoraLocalBogota(
                          respuestaConsultada.fecha_envio,
                        )}
                      />
                      <CampoDetalle etiqueta="Plantilla">
                        <span className="detalle-badge detalle-badge--plantilla">
                          {NOMBRES_PLANTILLA[respuestaConsultada.plantilla] ||
                            respuestaConsultada.plantilla ||
                            "Sin plantilla"}
                        </span>
                      </CampoDetalle>
                    </section>
                  </aside>
                  <section
                    className="detalle-seccion respuesta-grupo respuesta-consulta-documentos"
                    aria-labelledby="respuesta-documentos-titulo"
                    hidden={vistaRegistroEntrega}
                  >
                    <h3 id="respuesta-documentos-titulo">
                      Documentos adjuntos
                    </h3>
                    {respuestaConsultada.numero_radicado_respuesta && (
                      <p className="respuesta-consulta-nota">
                        Estos documentos corresponden al radicado de respuesta{" "}
                        <strong>{respuestaConsultada.numero_radicado_respuesta}</strong>.
                      </p>
                    )}
                    {respuestaConsultada.documentos.length ? (
                      <ul className="detalle-archivos">
                        {respuestaConsultada.documentos.map((documento) => (
                          <li key={documento.id}>
                            <span
                              className="detalle-archivo-icono"
                              aria-hidden="true"
                            >
                              PDF
                            </span>
                            <a
                              href={documento.url}
                              target="_blank"
                              rel="noreferrer"
                            >
                              {documento.nombre_archivo}
                            </a>
                            <span className="detalle-archivo-tamano">
                              {(
                                Number(documento.tamano_bytes) /
                                (1024 * 1024)
                              ).toFixed(1)}{" "}
                              MB
                            </span>
                          </li>
                        ))}
                      </ul>
                    ) : (
                      <p>La respuesta no tiene PDF adjuntos.</p>
                    )}
                  </section>
                  {respuestaExterna && (
                    <SeguimientoEntrega
                      key={`${respuestaConsultada.radicado.numero_radicado}:${respuestaConsultada.id || "respuesta"}:${usuario.id}`}
                      radicado={respuestaConsultada.radicado}
                      usuario={usuario}
                      alSelectorArchivos={(abierto, boton) => {
                        selectorArchivosEntregaAbierto.current = abierto;
                        if (boton) botonSelectorArchivosEntrega.current = boton;
                      }}
                      alVistaRegistro={setVistaRegistroEntrega}
                      alEntregaConfirmada={(estado) => {
                        if (!estado) return;
                        setRadicados((actual) =>
                          actual.map((fila) =>
                            fila.numero_radicado ===
                            respuestaConsultada.radicado.numero_radicado
                              ? {
                                  ...fila,
                                  estado,
                                  ...(fila.global_agrupado && fila.resumen_global
                                    ? {
                                        resumen_global: {
                                          ...fila.resumen_global,
                                          estado_global: estado,
                                        },
                                      }
                                    : {}),
                                }
                              : fila,
                          ),
                        );
                        setRespuestaConsultada((actual) =>
                          actual
                            ? {
                                ...actual,
                                radicado: { ...actual.radicado, estado },
                              }
                            : actual,
                        );
                        setRevisionConsulta((valor) => valor + 1);
                      }}
                      contenedorAcciones={pieEntrega.current}
                      alProceso={(valor) => {
                        respuestaEnProceso.current = valor;
                        setGuardandoEntrega(valor);
                      }}
                      alPerderAcceso={retirarVistasSinAcceso}
                    />
                  )}
                  {String(respuestaConsultada.radicado.tipo_comunicacion)
                    .trim()
                    .toLowerCase() === "interna" &&
                    !respuestaConsultada.radicado
                      .destino_todas_dependencias && (
                      <TrazabilidadInterna
                        key={`${respuestaConsultada.radicado.numero_radicado}:${respuestaConsultada.id || "respuesta"}:${usuario.id}`}
                        radicado={respuestaConsultada.radicado}
                        usuario={usuario}
                        alRecepcionActualizada={(recepcion) => {
                          const estado = recepcion.radicado_estado || "Entregado";
                          setRadicados((actual) => actual.map((fila) =>
                            fila.numero_radicado === respuestaConsultada.radicado.numero_radicado
                              ? { ...fila, estado, respuesta_interna_pendiente: false }
                              : fila,
                          ));
                          setRespuestaConsultada((actual) => actual
                            ? {
                                ...actual,
                                radicado: {
                                  ...actual.radicado,
                                  estado,
                                  respuesta_interna_pendiente: false,
                                },
                              }
                            : actual);
                          setRevisionConsulta((valor) => valor + 1);
                        }}
                      />
                    )}
                </div>
              )}
            </div>
            <div className="modal-footer">
              <div ref={pieEntrega} className="entregas-pie-destino" />
              <button
                type="button"
                hidden={vistaRegistroEntrega}
                onClick={cerrarRespuesta}
                disabled={guardandoEntrega}
              >
                Cerrar
              </button>
            </div>
          </div>
        )}
        {respuestaSeleccionada && (
          <form className="modal-dialog" onSubmit={enviarRespuesta}>
            <div className="modal-header">
              <h2 id="respuesta-dialogo-titulo">
                Respuesta institucional{" "}
                <span className="respuesta-numero">
                  Trámite principal: {respuestaSeleccionada.numero_radicado}
                </span>
              </h2>
              <button
                type="button"
                className="modal-close"
                aria-label="Cerrar"
                onClick={solicitarCierreRespuesta}
                disabled={enviandoRespuesta}
              >
                ×
              </button>
            </div>
            <div className="modal-content">
              <section
                className="detalle-resumen respuesta-contexto"
                aria-labelledby="respuesta-contexto-titulo"
              >
                <h3 id="respuesta-contexto-titulo">Radicado a responder</h3>
                <CampoDetalle
                  etiqueta="Asunto"
                  valor={respuestaSeleccionada.asunto_documento || "Sin asunto"}
                  ancho
                />
                <CampoDetalle
                  etiqueta="Remitente"
                  valor={respuestaSeleccionada.remitente_nombre}
                />
                <CampoDetalle
                  etiqueta="Tipo de comunicación"
                  valor={respuestaSeleccionada.tipo_comunicacion}
                />
                <CampoDetalle
                  etiqueta="Dependencia responsable"
                  valor={dependenciaQueResponde(respuestaSeleccionada)}
                />
                <CampoDetalle etiqueta="Fecha límite" clase="respuesta-contexto-plazo">
                  <span>{formatearFechaDia(respuestaSeleccionada.fecha_limite_actual)}</span>
                  {mostrarSemaforoDetalle(respuestaSeleccionada) && (
                    <span className={claseSemaforo(respuestaSeleccionada.semaforo)}>
                      <i className="semaforo__dot" aria-hidden="true" />
                      {respuestaSeleccionada.semaforo.texto}
                    </span>
                  )}
                </CampoDetalle>
                <p className="respuesta-contexto-nota">
                  Al enviar, el radicado pasa a «Respondido» y la respuesta ya no se puede editar.
                </p>
              </section>
              <section
                className="detalle-seccion respuesta-grupo respuesta-grupo--redaccion"
                aria-labelledby="respuesta-redaccion-titulo"
              >
                <h3 id="respuesta-redaccion-titulo">Redacción</h3>
                {respondeComoExcepcion && (
                  <CampoMotivoExcepcion
                    ref={campoMotivoExcepcion}
                    dependencia={dependenciaQueResponde(respuestaSeleccionada)}
                    disabled={enviandoRespuesta}
                    alCambiar={registrarMotivoExcepcion}
                  />
                )}
                <label htmlFor="plantilla-respuesta">
                  Plantilla institucional
                </label>
                <select
                  id="plantilla-respuesta"
                  ref={selectorPlantilla}
                  aria-describedby="ayuda-plantilla-respuesta"
                  disabled={enviandoRespuesta}
                  value={plantillaRespuesta}
                  onChange={(e) => elegirPlantilla(e.target.value)}
                >
                  <option value="">Sin plantilla</option>
                  {PLANTILLAS_RESPUESTA.map(({ clave, nombre }) => (
                    <option key={clave} value={clave}>{nombre}</option>
                  ))}
                </select>
                {plantillaPorAplicar && (
                  <div
                    className="respuesta-confirmacion"
                    role="group"
                    aria-labelledby="reemplazo-respuesta-titulo"
                    aria-describedby="reemplazo-respuesta-ayuda"
                  >
                    <div>
                      <strong id="reemplazo-respuesta-titulo">
                        ¿Reemplazar el texto escrito?
                      </strong>
                      <p id="reemplazo-respuesta-ayuda">
                        La plantilla «{NOMBRES_PLANTILLA[plantillaPorAplicar]}» sustituirá lo que escribiste.
                      </p>
                    </div>
                    <div className="respuesta-confirmacion-acciones">
                      <button
                        type="button"
                        className="respuesta-boton respuesta-boton--peligro"
                        disabled={enviandoRespuesta}
                        onClick={() => resolverReemplazo(true)}
                      >
                        Reemplazar
                      </button>
                      <button
                        ref={botonConservarTexto}
                        type="button"
                        className="respuesta-boton"
                        disabled={enviandoRespuesta}
                        onClick={() => resolverReemplazo(false)}
                      >
                        Conservar mi texto
                      </button>
                    </div>
                  </div>
                )}
                <p id="ayuda-plantilla-respuesta" className="respuesta-plantilla-ayuda">
                  Las plantillas solo preparan el texto y puedes editarlo antes de enviarlo. Los traslados se gestionan desde la bandeja de traslados.
                </p>
                <label htmlFor="contenido-respuesta">
                  Contenido de la respuesta *
                </label>
                <CampoRespuesta
                  ref={campoRespuesta}
                  base={baseRespuesta}
                  disabled={enviandoRespuesta}
                  alCambiar={(texto) =>
                    registrarTextoRespuesta(
                      texto,
                      crearTextoPlantilla(plantillaRespuesta, {
                        radicado: respuestaSeleccionada,
                        usuario,
                      }),
                    )
                  }
                />
              </section>
              <section
                className="detalle-seccion respuesta-grupo respuesta-grupo--adjuntos"
                aria-labelledby="respuesta-adjuntos-titulo"
              >
                <h3 id="respuesta-adjuntos-titulo">Adjuntos de la respuesta</h3>
                <div
                  className={`respuesta-adjuntos-selector${errorArchivosRespuesta || errorEnvioEsAdjunto ? " respuesta-adjuntos-selector--error" : ""}${archivosRespuesta.length ? " respuesta-adjuntos-selector--con-archivos" : ""}${arrastreArchivosRespuesta ? " respuesta-adjuntos-selector--arrastrando" : ""}`}
                  onDragEnter={(evento) => {
                    evento.preventDefault();
                    setArrastreArchivosRespuesta(true);
                  }}
                  onDragOver={(evento) => {
                    evento.preventDefault();
                    evento.dataTransfer.dropEffect = "copy";
                  }}
                  onDragLeave={(evento) => {
                    if (evento.currentTarget === evento.target)
                      setArrastreArchivosRespuesta(false);
                  }}
                  onDrop={(evento) => {
                    evento.preventDefault();
                    setArrastreArchivosRespuesta(false);
                    selectorArchivosRespuestaAbierto.current = false;
                    aceptarArchivosRespuesta(
                      evento.dataTransfer.files,
                      entradaArchivosRespuesta.current,
                    );
                  }}
                >
                  <div className="respuesta-adjuntos-selector__surface">
                    <span
                      className="respuesta-adjuntos-selector__icono"
                      aria-hidden="true"
                    >
                      PDF
                    </span>
                    <p className="respuesta-adjuntos-selector__titulo">
                      Adjunta los documentos de la respuesta *
                    </p>
                    <p
                      id="ayuda-adjuntos-respuesta"
                      className="respuesta-adjuntos-selector__ayuda"
                    >
                      De 1 a 5 archivos PDF · Máximo 10 MB por archivo
                    </p>
                    <div className="respuesta-adjuntos-selector__acciones">
                      <button
                        type="button"
                        className="respuesta-adjuntos-selector__boton"
                        ref={botonSeleccionArchivosRespuesta}
                        onClick={() => {
                          if (!entradaArchivosRespuesta.current) return;
                          selectorArchivosRespuestaAbierto.current = true;
                          entradaArchivosRespuesta.current.click();
                        }}
                      >
                        Seleccionar archivos PDF
                      </button>
                      <span>o arrástralos aquí</span>
                    </div>
                    <label
                      className="respuesta-adjuntos-selector__etiqueta-oculta"
                      htmlFor="adjunto-respuesta"
                    >
                      Documentos de respuesta
                    </label>
                    <input
                      ref={entradaArchivosRespuesta}
                      id="adjunto-respuesta"
                      disabled={enviandoRespuesta}
                      tabIndex={-1}
                      type="file"
                      accept="application/pdf,.pdf"
                      multiple
                      className="respuesta-adjuntos-selector__input"
                      aria-invalid={Boolean(
                        errorArchivosRespuesta || errorEnvioEsAdjunto,
                      )}
                      aria-describedby={[
                        "ayuda-adjuntos-respuesta",
                        errorArchivosRespuesta || errorEnvioEsAdjunto
                          ? "error-archivos-respuesta"
                          : "",
                      ]
                        .filter(Boolean)
                        .join(" ")}
                      onChange={(evento) => {
                        selectorArchivosRespuestaAbierto.current = false;
                        aceptarArchivosRespuesta(
                          evento.target.files,
                          evento.target,
                        );
                        window.setTimeout(() => {
                          botonSeleccionArchivosRespuesta.current?.focus({
                            preventScroll: true,
                          });
                        }, 0);
                      }}
                    />
                    {archivosRespuesta.length > 0 && (
                      <p
                        className="respuesta-adjuntos-selector__contador"
                        role="status"
                        aria-live="polite"
                      >
                        {archivosRespuesta.length} de 5 archivos seleccionados
                      </p>
                    )}
                    {(errorArchivosRespuesta || errorEnvioEsAdjunto) && (
                      <div
                        id="error-archivos-respuesta"
                        className="respuesta-adjuntos-error"
                        role="alert"
                        aria-live="assertive"
                      >
                        <strong>No se pudo adjuntar el documento</strong>
                        {errorArchivosRespuesta && (
                          <p>{errorArchivosRespuesta}</p>
                        )}
                        {detalleErrorArchivosRespuesta && (
                          <p>{detalleErrorArchivosRespuesta}</p>
                        )}
                        {errorArchivosRespuesta && (
                          <p>
                            {archivosRespuesta.length > 0
                              ? "Se conservan los adjuntos válidos anteriores."
                              : "No se ha adjuntado ningún archivo."}
                          </p>
                        )}
                        {errorEnvioEsAdjunto && <p>{errorEnvioRespuesta}</p>}
                        <p className="respuesta-adjuntos-error__ayuda">
                          {errorEnvioRespuesta
                            ?.toLowerCase()
                            .includes("cifrado")
                            ? "Retira el archivo protegido o selecciona una copia PDF sin contraseña."
                            : "Corrige el archivo indicado y vuelve a intentarlo."}
                        </p>
                      </div>
                    )}
                    {archivosRespuesta.length > 0 && (
                      <ul
                        className="detalle-archivos"
                        aria-label="Archivos seleccionados"
                      >
                        {archivosRespuesta.map((archivo, indice) => (
                          <li key={`${archivo.name}-${archivo.lastModified}`}>
                            <span
                              className="detalle-archivo-icono"
                              aria-hidden="true"
                            >
                              PDF
                            </span>
                            <span className="detalle-archivo-nombre">
                              {archivo.name}
                            </span>
                            <span className="detalle-archivo-tamano">
                              {(archivo.size / (1024 * 1024)).toFixed(1)} MB
                            </span>
                            <button
                              type="button"
                              aria-label={`Quitar ${archivo.name}`}
                              disabled={enviandoRespuesta}
                              onClick={() => {
                                setArchivosRespuesta((actual) =>
                                  actual.filter(
                                    (_, posicion) => posicion !== indice,
                                  ),
                                );
                                setErrorArchivosRespuesta("");
                                setDetalleErrorArchivosRespuesta("");
                                setErrorEnvioRespuesta("");
                                if (entradaArchivosRespuesta.current)
                                  entradaArchivosRespuesta.current.value = "";
                              }}
                            >
                              Quitar
                            </button>
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                </div>
              </section>
            </div>
            {(mensajeRespuesta ||
              (errorEnvioRespuesta && !errorEnvioEsAdjunto)) && (
              <div
                className={`respuesta-mensajes${errorEnvioRespuesta && !errorEnvioEsAdjunto ? " respuesta-mensajes--error" : ""}`}
              >
                <p role="status" aria-live="polite">
                  {mensajeRespuesta}
                </p>
                {errorEnvioRespuesta && !errorEnvioEsAdjunto && (
                  <div role="alert" aria-live="assertive">
                    <strong>No se pudo enviar la respuesta</strong>
                    <p>{errorEnvioRespuesta}</p>
                    <p>Revisa la información e inténtalo nuevamente.</p>
                  </div>
                )}
              </div>
            )}
            {confirmandoDescarte && (
              <div
                className="respuesta-confirmacion respuesta-confirmacion--pie"
                role="group"
                aria-labelledby="descarte-respuesta-titulo"
                aria-describedby="descarte-respuesta-ayuda"
              >
                <div>
                  <strong id="descarte-respuesta-titulo">
                    ¿Descartar la respuesta?
                  </strong>
                  <p id="descarte-respuesta-ayuda">
                    Se perderán el texto y los PDF que no has enviado.
                  </p>
                </div>
                <div className="respuesta-confirmacion-acciones">
                  <button
                    type="button"
                    className="respuesta-boton respuesta-boton--peligro"
                    onClick={cerrarRespuesta}
                  >
                    Descartar
                  </button>
                  <button
                    ref={botonSeguirEscribiendo}
                    type="button"
                    className="respuesta-boton"
                    onClick={seguirEscribiendo}
                  >
                    Seguir escribiendo
                  </button>
                </div>
              </div>
            )}
            <div className="modal-footer" hidden={confirmandoDescarte}>
              <div className="respuesta-pendientes">
                <p id="respuesta-pendientes-aviso" role="status">
                  {avisoEnvioRespuesta}
                </p>
                {avisoEnvioRespuesta && (
                  <button
                    type="button"
                    className="respuesta-boton"
                    disabled={enviandoRespuesta}
                    onClick={irALoQueFalta}
                  >
                    {accionAvisoRespuesta}
                  </button>
                )}
              </div>
              <button
                type="button"
                onClick={solicitarCierreRespuesta}
                disabled={enviandoRespuesta}
              >
                Cancelar
              </button>
              <button
                type="submit"
                className="respuesta-enviar"
                disabled={enviandoRespuesta || textoRespuestaCorto}
                // Sigue enfocable: al pulsarlo lleva a lo que falta.
                aria-disabled={Boolean(avisoEnvioRespuesta) || undefined}
                aria-describedby={
                  avisoEnvioRespuesta ? "respuesta-pendientes-aviso" : undefined
                }
              >
                {enviandoRespuesta ? "Enviando respuesta…" : "Enviar respuesta"}
              </button>
            </div>
          </form>
        )}
      </dialog>

      <dialog
        ref={dialogoRotacionPin}
        className="respuesta-dialog respuesta-dialog--pin"
        aria-labelledby="rotacion-pin-dialogo-titulo"
        onCancel={(evento) => {
          evento.preventDefault();
          if (!rotandoPin) cerrarRotacionPin();
        }}
      >
        {radicadoRotacionPin && (
          <div className="modal-dialog">
            <div className="modal-header">
              <h2 id="rotacion-pin-dialogo-titulo" ref={tituloRotacionPin} tabIndex={-1}>
                Rotar PIN de consulta{" "}
                <span className="respuesta-numero">{radicadoRotacionPin.numero_radicado}</span>
              </h2>
              <button
                type="button"
                className="modal-close"
                aria-label="Cerrar"
                onClick={cerrarRotacionPin}
                disabled={rotandoPin}
              >
                ×
              </button>
            </div>
            <div className="modal-content">
              {!resultadoRotacionPin ? (
                <>
                  <p>
                    Se generará un PIN nuevo para que{" "}
                    <strong>{radicadoRotacionPin.remitente_nombre || "el ciudadano"}</strong>{" "}
                    consulte este radicado en el portal.
                  </p>
                  <ul className="pin-consecuencias">
                    <li>El PIN anterior dejará de funcionar de inmediato.</li>
                    <li>El comprobante que ya tiene quedará desactualizado: entrégale uno nuevo.</li>
                    <li>Si tiene el portal abierto, deberá entrar otra vez con el PIN nuevo.</li>
                  </ul>
                  <p className="pin-nota">La rotación queda en el historial del radicado, sin mostrar el PIN.</p>
                  {errorRotacionPin && <p className="respuesta-mensajes--error" role="alert">{errorRotacionPin}</p>}
                </>
              ) : (
                <section
                  className="pin-resultado"
                  aria-label="Nuevo PIN de consulta"
                  ref={resultadoPin}
                  tabIndex={-1}
                >
                  <p className="pin-confirmacion" role="status">
                    PIN generado. El anterior ya no funciona.
                  </p>
                  <p className="pin-nuevo">
                    <span>PIN nuevo</span>
                    <code>{resultadoRotacionPin.pin}</code>
                  </p>
                  <p>
                    Genera el comprobante actualizado y entrégaselo a{" "}
                    <strong>{radicadoRotacionPin.remitente_nombre || "el ciudadano"}</strong>:
                    incluye este PIN y el código QR.
                  </p>
                  <p className="pin-nota">
                    Si cierras esta ventana, puedes verlo otra vez en «Ver comprobante».
                  </p>
                </section>
              )}
            </div>
            <div className="modal-footer">
              {!resultadoRotacionPin ? (
                <>
                  <button type="button" onClick={cerrarRotacionPin} disabled={rotandoPin}>
                    Cancelar
                  </button>
                  <button
                    type="button"
                    className="respuesta-enviar"
                    onClick={ejecutarRotacionPin}
                    disabled={rotandoPin}
                  >
                    {rotandoPin ? "Rotando PIN…" : "Confirmar rotación"}
                  </button>
                </>
              ) : (
                <>
                  <button type="button" onClick={cerrarRotacionPin}>
                    Cerrar
                  </button>
                  <button
                    type="button"
                    className="respuesta-enviar"
                    onClick={generarComprobantePinRotado}
                  >
                    Generar comprobante actualizado
                  </button>
                </>
              )}
            </div>
          </div>
        )}
      </dialog>

      <dialog
        ref={dialogoComprobante}
        className={`receipt-dialog${sinVisorPdf ? " receipt-dialog--sin-visor" : ""}`}
        onClose={() => {
          if (!dialogoComprobante.current?.open) cerrarComprobante();
        }}
        onCancel={(evento) => {
          evento.preventDefault();
          cerrarComprobante();
        }}
      >
        <div className="comprobante-cabecera">
          <h2>Comprobante de recepción</h2>
          <div className="comprobante-acciones">
            {urlComprobante && (
              // Alternativa para navegadores móviles que no muestran PDF dentro de un iframe.
              <a
                className="comprobante-abrir"
                href={urlComprobante}
                target="_blank"
                rel="noreferrer"
                aria-label="Abrir PDF en otra pestaña"
              >
                Abrir PDF
              </a>
            )}
            <button className="comprobante-cerrar" type="button" onClick={cerrarComprobante}>
              Cerrar
            </button>
          </div>
        </div>
        {urlComprobante && sinVisorPdf && (
          <p className="comprobante-aviso">
            Tu navegador no puede mostrar el PDF aquí. Usa <strong>Abrir PDF</strong> para verlo.
          </p>
        )}
        {urlComprobante && !sinVisorPdf && (
          // FitH pide al visor de PDF ajustar la etiqueta al ancho de la ventana.
          <iframe
            title="Vista previa del comprobante"
            src={`${urlComprobante}#view=FitH`}
          />
        )}
      </dialog>
    </div>
  );
}

function CampoDetalle({ etiqueta, valor, ancho = false, clase = "", children }) {
  return (
    <div
      className={`modal-field${ancho ? " modal-field--ancho" : ""}${clase ? ` ${clase}` : ""}`}
    >
      <strong>{etiqueta}</strong>
      <p>{children || valor || "No registrado"}</p>
    </div>
  );
}
