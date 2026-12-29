import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { solicitarApi } from "../servicios/api";
import {
  convertirFechaBogota,
  formatearFechaHoraLocalBogota,
  formatearFechaHoraUtcBogota,
} from "../servicios/fechas";

const RESULTADOS = { pendiente_de_envio: "Pendiente de envío", enviado: "Envío registrado",
  entrega_acreditada: "Entrega acreditada", intento_fallido: "Intento fallido" };
const RESULTADOS_OPCIONES = [
  { valor: "enviado", titulo: "Envío registrado", descripcion: "La respuesta fue enviada; no significa que haya sido recibida." },
  { valor: "intento_fallido", titulo: "Intento fallido", descripcion: "No fue posible entregar la respuesta." },
  { valor: "entrega_acreditada", titulo: "Entrega acreditada", descripcion: "El destinatario recibió la respuesta." },
];
const RESULTADOS_OPCIONES_PRESENCIAL = [
  { valor: "enviado", titulo: "Entrega registrada", descripcion: "Se registró la gestión presencial; esto no acredita que el ciudadano recibió la respuesta." },
  { valor: "intento_fallido", titulo: "Intento fallido", descripcion: "No fue posible entregar la respuesta en el lugar indicado." },
  { valor: "entrega_acreditada", titulo: "Entrega acreditada", descripcion: "El ciudadano recibió la respuesta en el lugar indicado." },
];
const CANALES = { correo_electronico: "Correo electrónico (manual)", presencial: "Entrega presencial", mensajeria: "Correo físico o mensajería" };
const incierto = (error) => !error.status || error.status >= 500 || error.resultadoIncierto;
const TIEMPOS_SOLICITUD = { documentos: 30000, archivos: 30000, entrega: 60000 };
const idValido = valor => Number.isSafeInteger(valor) && valor > 0;
const ahoraBogota = () => new Date(Date.now() - 5 * 3600000).toISOString().slice(0, 19);
const separarFechaActuacion = valor => {
  const [dia = "", hora = ""] = String(valor || "").split("T");
  return { dia, hora };
};
const combinarFechaActuacion = (dia, hora) => dia && hora
  ? `${dia}T${hora.length === 5 ? `${hora}:00` : hora}` : "";
const fechaValida = valor => typeof valor === "string" &&
  /^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}(?:\.\d{1,6})?$/.test(valor) &&
  Number.isFinite(new Date(`${valor.replace(" ", "T")}Z`).getTime());
function registroValido(r) {
  return r && idValido(r.id) && CANALES[r.canal] && RESULTADOS[r.resultado] && r.resultado !== "pendiente_de_envio" &&
    (r.fecha_real_declarada === undefined || typeof r.fecha_real_declarada === "boolean") &&
    (r.justificacion_fecha_anterior == null || typeof r.justificacion_fecha_anterior === "string") &&
    ["destinatario", "destino", "actor_nombre", "observaciones"].every(c => typeof r[c] === "string") &&
    fechaValida(r.fecha_actuacion_utc) && fechaValida(r.creado_en_utc) &&
    (r.anulado_en_utc === null || (fechaValida(r.anulado_en_utc) &&
      typeof r.anulador_nombre === "string" && typeof r.motivo_anulacion === "string")) &&
    Array.isArray(r.evidencias) && r.evidencias.length <= 10 &&
    r.evidencias.every(e => e && idValido(e.id) && typeof e.nombre_archivo === "string" &&
      Number.isSafeInteger(e.tamano_bytes) && e.tamano_bytes > 0 && /^[a-f0-9]{64}$/.test(e.sha256) &&
      (e.origen === undefined || ["legado", "documento_respuesta", "evidencia_adicional"].includes(e.origen)));
}
function fecha(valor) {
  return formatearFechaHoraUtcBogota(valor);
}
function fechaEventoPortal(evento) {
  return evento.tipo === "respuesta_registrada"
    ? formatearFechaHoraLocalBogota(evento.ocurrido_en_utc)
    : formatearFechaHoraUtcBogota(evento.ocurrido_en_utc);
}
// Junta solo accesos seguidos; publicaciones, retiros, descargas y acuses quedan siempre separados.
export function agruparAccesosPortal(eventos) {
  return eventos.reduce((grupos, evento) => {
    const anterior = grupos.at(-1);
    if (evento.tipo === "acceso" && anterior?.[0].tipo === "acceso") anterior.push(evento);
    else grupos.push([evento]);
    return grupos;
  }, []);
}
async function confirmar(ruta, opciones) {
  const datos = await solicitarConTiempo(ruta, opciones, TIEMPOS_SOLICITUD.entrega,
    "No se pudo confirmar la entrega dentro del tiempo esperado. La confirmación quedó pendiente; consulta el historial antes de reintentar.",
    respuesta => respuesta.json());
  if (datos.success !== true || !registroValido(datos.registro)) throw new Error("Confirmación incompleta. Consulta el historial o reintenta sin cambiar los datos.");
  return datos;
}

function solicitarConTiempo(ruta, opciones, milisegundos, mensajeTimeout, transformar = respuesta => respuesta) {
  const controlador = new AbortController();
  let temporizador;
  const solicitud = Promise.resolve(solicitarApi(ruta, { ...opciones, signal: controlador.signal }))
    .then(transformar);
  const limite = new Promise((_, rechazar) => {
    temporizador = setTimeout(() => {
      controlador.abort();
      const error = new Error(mensajeTimeout);
      error.resultadoIncierto = true;
      error.tiempoAgotado = true;
      rechazar(error);
    }, milisegundos);
  });
  return Promise.race([solicitud, limite]).finally(() => clearTimeout(temporizador));
}

export function SeguimientoEntrega({ radicado, usuario, alProceso, alPerderAcceso, alVistaRegistro, alEntregaConfirmada, alSelectorArchivos, contenedorAcciones }) {
  const ruta = `/api/radicados/${encodeURIComponent(radicado.numero_radicado)}/entregas`;
  const [abierto, setAbierto] = useState(false);
  const [registrando, setRegistrando] = useState(false);
  const [pagina, setPagina] = useState(1);
  const [revision, setRevision] = useState(0);
  const [historial, setHistorial] = useState(null);
  const [cargando, setCargando] = useState(false);
  const [errorCarga, setErrorCarga] = useState("");
  const [error, setError] = useState("");
  const [mensaje, setMensaje] = useState("");
  const [canal, setCanal] = useState("correo_electronico");
  const [resultado, setResultado] = useState("enviado");
  const [destinatario, setDestinatario] = useState(radicado.remitente_nombre || "");
  const [destinos, setDestinos] = useState({ correo_electronico: radicado.remitente_email || "", presencial: "", mensajeria: "" });
  const [confirmacionEntrega, setConfirmacionEntrega] = useState(false);
  const [documentos, setDocumentos] = useState(null);
  const [seleccionados, setSeleccionados] = useState([]);
  const [errorDocumentos, setErrorDocumentos] = useState("");
  const [revisionDocumentos, setRevisionDocumentos] = useState(0);
  const [fechaActuacion, setFechaActuacion] = useState("");
  const [fechaActuacionDia, setFechaActuacionDia] = useState("");
  const [horaActuacion, setHoraActuacion] = useState("");
  const [fechaRespuesta, setFechaRespuesta] = useState(null);
  const [avisoDocumentos, setAvisoDocumentos] = useState("");
  const [errorArchivos, setErrorArchivos] = useState("");
  const [observaciones, setObservaciones] = useState("");
  const [archivos, setArchivos] = useState([]);
  const [validandoArchivos, setValidandoArchivos] = useState(false);
  const [ocupado, setOcupado] = useState(false);
  const [bloqueado, setBloqueado] = useState(false);
  const [bloqueoConflicto, setBloqueoConflicto] = useState(false);
  const [modoNuevaClave, setModoNuevaClave] = useState(false);
  const [consultandoIntento, setConsultandoIntento] = useState(false);
  const [anularId, setAnularId] = useState(null);
  const [motivo, setMotivo] = useState("");
  const [urls, setUrls] = useState({});
  const [arrastreArchivos, setArrastreArchivos] = useState(false);
  const urlsRef = useRef(new Set());
  const version = useRef(0);
  const enviando = useRef(false);
  const intento = useRef(null);
  const catalogoAnterior = useRef(null);
  const archivosInput = useRef(null);
  const botonArchivos = useRef(null);
  const canalInput = useRef(null);
  const registrarBoton = useRef(null);
  const motivoInput = useRef(null);
  const cabeceraRef = useRef(null);
  const anularBoton = useRef(null);
  const errorRef = useRef(null);
  const errorArchivosRef = useRef(null);
  const observacionesInput = useRef(null);
  const fechaInput = useRef(null);
  const horaInput = useRef(null);
  const validacionArchivos = useRef(0);
  const accesoRef = useRef(alPerderAcceso);
  const procesoRef = useRef(alProceso);
  const vistaAnterior = useRef(false);
  accesoRef.current = alPerderAcceso;
  procesoRef.current = alProceso;
  const central = ["ventanilla", "administrador"].includes(usuario.rol);
  const fechaElegida = convertirFechaBogota(fechaActuacion);
  const fechaAnterior = fechaElegida && fechaRespuesta !== null && fechaElegida.getTime() < fechaRespuesta * 1000;
  const ahoraLocal = ahoraBogota();
  const hoyBogota = ahoraLocal.slice(0, 10);
  const horaMaxima = fechaActuacionDia === hoyBogota ? ahoraLocal.slice(11) : undefined;
  const destino = destinos[canal] || "";
  const faltaFecha = !fechaElegida || fechaElegida.getTime() > Date.now() || fechaAnterior;
  const faltaObservaciones = resultado === "intento_fallido" && observaciones.trim().length < 10;
  const faltaEvidencia = resultado === "entrega_acreditada" && !archivos.length;
  const opcionesResultado = canal === "presencial" ? RESULTADOS_OPCIONES_PRESENCIAL : RESULTADOS_OPCIONES;
  const etiquetaDestino = canal === "correo_electronico" ? "Correo de destino"
    : canal === "presencial" ? "Lugar de entrega" : "Lugar o dirección de entrega";
  const etiquetaObservaciones = canal === "presencial" && resultado === "intento_fallido"
    ? "Motivo del intento fallido" : "Observaciones de la actuación";
  const ayudaObservaciones = resultado === "intento_fallido"
    ? "Explica qué ocurrió. Escribe al menos 10 caracteres."
    : "Puedes dejar una nota sobre esta actuación si lo necesitas.";
  const preparacion = [
    ["Datos del destinatario y destino", !destinatario.trim() || !destino.trim()],
    ["Fecha real válida", faltaFecha],
    ["Documentos de respuesta cargados", !documentos || Boolean(errorDocumentos)],
    ...(resultado === "entrega_acreditada" ? [["Constancia de recepción adjunta", faltaEvidencia], ["Confirmación del operador", !confirmacionEntrega]] : []),
    ...(resultado === "intento_fallido" ? [["Observaciones del intento", faltaObservaciones]] : []),
  ];
  const pendientes = preparacion.filter(([, falta]) => falta).map(([nombre]) => nombre);
  useEffect(() => { alVistaRegistro?.(registrando); }, [registrando, alVistaRegistro]);
  useEffect(() => { procesoRef.current(ocupado || consultandoIntento || (bloqueado && !modoNuevaClave)); },
    [ocupado, consultandoIntento, bloqueado, modoNuevaClave]);
  useEffect(() => {
    if (anularId) motivoInput.current?.focus();
    else if (registrando && abierto) canalInput.current?.focus();
    else if (vistaAnterior.current && abierto) registrarBoton.current?.focus();
    vistaAnterior.current = registrando;
  }, [registrando, anularId, abierto]);
  useEffect(() => {
    if (mensaje && !ocupado) cabeceraRef.current?.focus();
  }, [mensaje, ocupado]);
  useEffect(() => {
    if (errorArchivos) errorArchivosRef.current?.focus();
    else if (error) errorRef.current?.focus();
  }, [error, errorArchivos]);
  function volverAlHistorial() {
    if (enviando.current) return;
    if (bloqueado) {
      setRegistrando(false); setAnularId(null); setError(""); setRevision(n => n + 1);
      return;
    }
    setRegistrando(false); setAnularId(null);
    setError(""); setBloqueoConflicto(false);
    if (anularId && anularBoton.current?.isConnected) anularBoton.current.focus();
    else registrarBoton.current?.focus();
  }
  function consultarHistorial() {
    if (enviando.current || consultandoIntento) return;
    if (!bloqueado || !intento.current?.clave) {
      setRegistrando(false); setAnularId(null); setError(""); setRevision(n => n + 1);
      return;
    }
    const clave = intento.current.clave;
    setConsultandoIntento(true); setError("");
    solicitarApi(`${ruta}/intentos/${encodeURIComponent(clave)}`)
      .then(respuesta => respuesta.json())
      .then(datos => {
        if (datos.success !== true || typeof datos.registrado !== "boolean" ||
          typeof datos.entrega_final_vigente !== "boolean") throw new Error("No se pudo resolver el intento pendiente.");
        if (datos.entrega_final_vigente) {
          setError("La entrega final ya fue acreditada. Anula el registro vigente antes de registrar otra actuación.");
          setBloqueoConflicto(true); setModoNuevaClave(false); setRegistrando(false);
        } else {
          setModoNuevaClave(true); setMensaje(datos.registrado
            ? "El intento original ya está registrado. Cualquier corrección generará una nueva actuación."
            : "No se encontró el intento original. Puedes corregir los datos y generar una nueva actuación.");
          setRegistrando(false);
        }
        setRevision(n => n + 1);
      })
      .catch(fallo => {
        if (fallo.status === 409) {
          setModoNuevaClave(true); setRegistrando(false); setError(fallo.message);
          setRevision(n => n + 1);
        } else if (!alPerderAcceso(fallo)) setError(fallo.message);
      })
      .finally(() => setConsultandoIntento(false));
  }
  useEffect(() => () => {
    version.current++;
    urlsRef.current.forEach((url) => URL.revokeObjectURL(url));
    urlsRef.current.clear();
  }, []);
  useEffect(() => {
    if (!abierto) return;
    let vigente = true;
    setCargando(true); setErrorCarga("");
    (async () => {
      try {
        const respuesta = await solicitarApi(`${ruta}?pagina=${pagina}`);
        const datos = await respuesta.json();
        if (datos.success !== true || !Array.isArray(datos.registros) || datos.registros.length > 25 ||
          !datos.registros.every(registroValido) || !RESULTADOS[datos.resumen] ||
          !Number.isSafeInteger(datos.total) || datos.total < 0 || datos.pagina !== pagina ||
          datos.paginas !== Math.ceil(datos.total / 25) ||
          (datos.eventos_portal !== undefined && !Array.isArray(datos.eventos_portal))) throw new Error("Historial de entrega inválido.");
        if (vigente) {
          setHistorial(datos);
          if (pagina > Math.max(1, datos.paginas)) setPagina(Math.max(1, datos.paginas));
        }
      } catch (fallo) {
        if (vigente) {
          if (![503, 409].includes(fallo.status) && accesoRef.current(fallo)) return;
          setErrorCarga(fallo.message);
        }
      } finally { if (vigente) setCargando(false); }
    })();
    return () => { vigente = false; };
  }, [abierto, pagina, revision, ruta]);
  useEffect(() => {
    if (!registrando || documentos) return;
    let vigente = true;
    setErrorDocumentos("");
    (async () => {
      try {
        const datos = await solicitarConTiempo(`${ruta}/documentos-respuesta`, {}, TIEMPOS_SOLICITUD.documentos,
          "La consulta de los documentos de respuesta tardó demasiado. Verifica la conexión e inténtalo de nuevo.",
          respuesta => respuesta.json());
        if (datos.success !== true || !Array.isArray(datos.documentos) || datos.documentos.length > 5 ||
          datos.documentos.some(d => !idValido(d.id) || typeof d.nombre_archivo !== "string" ||
            !Number.isSafeInteger(d.tamano_bytes) || d.tamano_bytes < 5 || d.tamano_bytes > 10 * 1024 * 1024 ||
            !/^[a-f0-9]{64}$/.test(d.sha256)) ||
          new Set(datos.documentos.map(d => d.id)).size !== datos.documentos.length ||
          !Number.isFinite(datos.fecha_respuesta_epoch) || datos.fecha_respuesta_epoch <= 0) throw new Error("Catálogo de PDF de respuesta inválido.");
        if (vigente) {
          const anterior = catalogoAnterior.current;
          setDocumentos(datos.documentos);
          setFechaRespuesta(datos.fecha_respuesta_epoch);
          setSeleccionados(anterior ? datos.documentos.filter(d =>
            anterior.seleccionados.includes(d.id) && anterior.documentos.some(p => p.id === d.id && p.sha256 === d.sha256)
          ).map(d => d.id) : datos.documentos.map(d => d.id));
          if (anterior) {
            const cambios = datos.documentos.filter(d => !anterior.documentos.some(p => p.id === d.id && p.sha256 === d.sha256)).length;
            const retirados = anterior.documentos.filter(p => !datos.documentos.some(d => d.id === p.id)).length;
            setAvisoDocumentos(cambios || retirados
              ? `Lista actualizada: ${cambios} PDF nuevos o modificados sin seleccionar; ${retirados} retirados. Revisa cuáles incluir.`
              : "Lista actualizada sin cambios. Se conservaron tus selecciones.");
          }
          catalogoAnterior.current = null;
        }
      } catch (fallo) {
        if (vigente && !accesoRef.current(fallo)) setErrorDocumentos(fallo.message);
      }
    })();
    return () => { vigente = false; };
  }, [registrando, documentos, revisionDocumentos, ruta]);

  async function ejecutar(evento, anulacion = false) {
    evento.preventDefault();
    if (enviando.current || consultandoIntento || validandoArchivos || bloqueoConflicto) return;
    const usaIntentoExistente = Boolean(intento.current && !modoNuevaClave);
    if (!usaIntentoExistente && !anulacion && errorArchivos) return;
    if (!usaIntentoExistente && !anulacion && (!documentos || errorDocumentos || historial?.fecha_real_disponible !== true)) {
      setError("No se puede confirmar hasta cargar los documentos y activar la migración 029."); return;
    }
    if (!usaIntentoExistente && !anulacion && fechaAnterior) {
      setError("La fecha de actuación no puede ser anterior a la respuesta institucional.");
      requestAnimationFrame(() => fechaInput.current?.focus());
      return;
    }
    if (!usaIntentoExistente && !anulacion && faltaFecha) {
      setError("Indica una fecha real válida y no futura.");
      requestAnimationFrame(() => (fechaActuacionDia ? horaInput.current : fechaInput.current)?.focus());
      return;
    }
    if (!usaIntentoExistente && !anulacion && faltaObservaciones) {
      setError("Explica por qué no fue posible la entrega con al menos 10 caracteres.");
      requestAnimationFrame(() => observacionesInput.current?.focus());
      return;
    }
    if (!usaIntentoExistente && !anulacion && (
      archivos.length > 5 || archivos.some(a => a.size > 10 * 1024 * 1024 || !/\.pdf$/i.test(a.name)) ||
      (resultado === "entrega_acreditada" && !archivos.length))) {
      setError("Acreditar requiere evidencia adicional de recepción. Adjunta hasta 5 PDF de 10 MB cada uno."); return;
    }
    if (!usaIntentoExistente && !anulacion && resultado === "entrega_acreditada" && !confirmacionEntrega) {
      setError("Confirma que la entrega ocurrió y que la constancia adjunta acredita la recepción."); return;
    }
    if (!usaIntentoExistente) {
      if (anulacion) intento.current = { ruta: `${ruta}/${anularId}/anulacion`,
        opciones: { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ motivo: motivo.trim() }) } };
      else {
        const form = new FormData();
        const clave = crypto.randomUUID();
        Object.entries({ version: "3", clave, canal, resultado, destinatario: destinatario.trim(), destino: destino.trim(),
          fecha_actuacion: fechaActuacion, justificacion_fecha_anterior: "",
          documentos_respuesta: JSON.stringify(documentos.filter(d => seleccionados.includes(d.id))
            .map(d => ({ id: d.id, sha256: d.sha256 })).sort((a, b) => a.id - b.id)),
          observaciones: observaciones.trim() }).forEach(([k, v]) => form.append(k, v));
        archivos.forEach(a => form.append("archivos", a));
        intento.current = { clave, ruta, opciones: { method: "POST", body: form } };
        setModoNuevaClave(false);
      }
    }
    enviando.current = true; setOcupado(true); setError(""); setMensaje("");
    try {
      const confirmacion = await confirmar(intento.current.ruta, intento.current.opciones);
      alEntregaConfirmada?.(confirmacion.estado);
      setMensaje(anulacion
        ? confirmacion.estado === "Entregado"
          ? "Anulación confirmada. Permanece otra entrega final acreditada vigente."
          : "Anulación confirmada. La evidencia se conserva."
        : confirmacion.estado === "Entregado"
          ? "Entrega final acreditada. El radicado quedó en estado Entregado."
          : "Registro de envío/entrega confirmado.");
      intento.current = null; setBloqueado(false); setModoNuevaClave(false); setAnularId(null); setMotivo("");
      setRegistrando(false);
      setFechaActuacion(""); setFechaActuacionDia(""); setHoraActuacion("");
      setObservaciones(""); setErrorArchivos(""); setConfirmacionEntrega(false);
      setArchivos([]); if (archivosInput.current) archivosInput.current.value = "";
      setRevision(n => n + 1);
    } catch (fallo) {
      if (alPerderAcceso(fallo)) return;
      const entregaYaAcreditada = fallo.status === 409 &&
        /entrega (final )?acreditada|entrega acreditada vigente/i.test(fallo.message);
      setError(fallo.message);
      setBloqueado(Boolean(incierto(fallo)));
      if (incierto(fallo)) setModoNuevaClave(false);
      setBloqueoConflicto(entregaYaAcreditada);
      if (!incierto(fallo)) intento.current = null;
    } finally { enviando.current = false; setOcupado(false); }
  }
  async function descargar(registro, evidencia) {
    const actual = version.current;
    setError("");
    try {
      const respuesta = await solicitarApi(`${ruta}/${registro}/evidencias/${evidencia}`);
      const blob = await respuesta.blob();
      if (actual !== version.current) return;
      const url = URL.createObjectURL(blob);
      urlsRef.current.add(url);
      setUrls(prev => ({ ...prev, [evidencia]: url }));
    } catch (fallo) { if (actual === version.current && !alPerderAcceso(fallo)) setError(fallo.message); }
  }
  const cerrado = ocupado || consultandoIntento || (bloqueado && !modoNuevaClave) || bloqueoConflicto || validandoArchivos;
  async function validarArchivosSeleccionados(archivosSeleccionados, input = null) {
    const nuevos = Array.from(archivosSeleccionados || []);
    if (!nuevos.length) return;
    const archivoInvalido = nuevos.find(a => !/\.pdf$/i.test(a.name) ||
      (a.type && a.type !== "application/pdf"));
    const archivoVacio = nuevos.find(a => a.size === 0);
    const archivoGrande = nuevos.find(a => a.size > 10 * 1024 * 1024);
    let mensaje = nuevos.length > 5
      ? "Seleccionaste más de 5 archivos. El máximo permitido es 5 PDF."
      : archivoInvalido
        ? `El archivo "${archivoInvalido.name}" no es un PDF válido.`
        : archivoVacio
          ? `El archivo "${archivoVacio.name}" está vacío.`
          : archivoGrande
            ? `El archivo "${archivoGrande.name}" supera el máximo de 10 MB.`
            : "";
    if (mensaje) {
      setErrorArchivos(`${mensaje} Se conserva la selección válida anterior.`);
      if (input) input.value = "";
      return;
    }
    const solicitud = ++validacionArchivos.current;
    setValidandoArchivos(true); setErrorArchivos("");
    if (input) input.value = "";
    try {
      const form = new FormData();
      nuevos.forEach(archivo => form.append("archivos", archivo, archivo.name));
      const datos = await solicitarConTiempo(`${ruta}/validar-archivos`, { method: "POST", body: form }, TIEMPOS_SOLICITUD.archivos,
        "La validación de PDFs tardó demasiado. Verifica la conexión y vuelve a intentarlo.",
        respuesta => respuesta.json());
      if (solicitud !== validacionArchivos.current) return;
      if (datos.success !== true) throw new Error("No se pudieron validar los archivos PDF.");
      setArchivos(nuevos); setErrorArchivos("");
    } catch (fallo) {
      if (solicitud === validacionArchivos.current) {
        setErrorArchivos(`${fallo.message || "No se pudieron validar los archivos PDF."} Se conserva la selección válida anterior.`);
      }
    } finally {
      if (solicitud === validacionArchivos.current) setValidandoArchivos(false);
    }
  }
  function seleccionarArchivos(evento) {
    alSelectorArchivos?.(false);
    validarArchivosSeleccionados(evento.target.files, evento.target);
  }
  function soltarArchivos(evento) {
    evento.preventDefault();
    if (cerrado) return;
    setArrastreArchivos(false);
    alSelectorArchivos?.(false);
    validarArchivosSeleccionados(evento.dataTransfer?.files, archivosInput.current);
  }
  function invalidarFecha(evento) {
    const campo = evento.currentTarget;
    evento.preventDefault();
    setError(campo.validity.rangeOverflow
      ? "La fecha y hora de la actuación no puede ser futura. Selecciona una fecha y hora de Bogotá que ya hayan ocurrido."
      : "Indica la fecha y hora real de la actuación en hora de Bogotá.");
    requestAnimationFrame(() => campo.focus());
  }
  function actualizarFechaActuacion(dia, hora) {
    setFechaActuacionDia(dia);
    setHoraActuacion(hora);
    setFechaActuacion(combinarFechaActuacion(dia, hora));
    setError("");
  }
  function establecerFechaActuacion(valor) {
    const partes = separarFechaActuacion(valor);
    actualizarFechaActuacion(partes.dia, partes.hora);
  }
  function invalidarObservaciones(evento) {
    if (resultado !== "intento_fallido" || !faltaObservaciones) return;
    evento.preventDefault();
    setError("Explica por qué no fue posible la entrega con al menos 10 caracteres.");
    requestAnimationFrame(() => observacionesInput.current?.focus());
  }
  const accionRegistro = resultado === "entrega_acreditada" ? "Acreditar entrega"
    : resultado === "intento_fallido" ? "Registrar intento fallido"
      : canal === "presencial" ? "Registrar entrega" : "Registrar envío";
  function abrirRegistro() {
    const registroConfirmado = Boolean(mensaje) && !bloqueado && !modoNuevaClave;
    if (!fechaActuacionDia || !horaActuacion) establecerFechaActuacion(ahoraBogota());
    if (registroConfirmado) {
      setMensaje("");
      setResultado("enviado");
      setConfirmacionEntrega(false);
    }
    setRegistrando(true); setAnularId(null); setError(""); setBloqueoConflicto(false);
  }
  const eventosPortal = historial?.eventos_portal?.filter(evento => evento.tipo !== "respuesta_registrada") || [];
  function mostrarDatosRegistro(registro) {
    return <>
      <dl className="traslados-datos">
        {[["Canal", CANALES[registro.canal]], ["Destinatario", registro.destinatario], [registro.canal === "presencial" ? "Lugar de entrega" : "Destino", registro.destino],
          [registro.fecha_real_declarada ? "Fecha real de la actuación" : "Fecha de actuación histórica", fecha(registro.fecha_actuacion_utc)], ["Registrado en el sistema", fecha(registro.creado_en_utc)],
          ["Responsable", registro.actor_nombre], ["Observaciones", registro.observaciones || "Sin observaciones"]]
          .map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}
      </dl>
      {!registro.fecha_real_declarada && <p className="entregas-aviso">Registro histórico: la fecha conserva el significado de su formulario original; no se reconstruyó una fecha real.</p>}
      {registro.justificacion_fecha_anterior && <p className="entregas-aviso"><strong>Justificación de fecha anterior: </strong>{registro.justificacion_fecha_anterior}</p>}
      <ul className="detalle-archivos">{registro.evidencias.map(e => <li key={e.id}>
        <span>{e.origen === "documento_respuesta" ? "Documento de respuesta" :
          e.origen === "evidencia_adicional" ? "Evidencia adicional" : "Adjunto histórico"}</span>
        {urls[e.id] ? <a href={urls[e.id]} target="_blank" rel="noreferrer">{e.nombre_archivo}</a>
          : <button className="entregas-boton entregas-boton--secundario" type="button" disabled={ocupado} onClick={() => descargar(registro.id, e.id)}>Abrir evidencia: {e.nombre_archivo}</button>}
      </li>)}</ul>
    </>;
  }
  const accionesRegistro = <div className="entregas-acciones entregas-campo--ancho">
    <button className="entregas-boton" type="button" disabled={ocupado || consultandoIntento}
      onClick={bloqueado && !modoNuevaClave ? consultarHistorial : volverAlHistorial}>
      {bloqueado && !modoNuevaClave ? "Consultar historial" : "Volver al historial"}
    </button>
    <button className="entregas-boton entregas-boton--primario" type="submit" form="entrega-formulario"
      disabled={ocupado || consultandoIntento || bloqueoConflicto || validandoArchivos || cargando || Boolean(errorCarga) || Boolean(errorArchivos) ||
        ((!bloqueado || modoNuevaClave) && (!documentos || Boolean(errorDocumentos) || historial?.fecha_real_disponible !== true))}>
      {ocupado ? "Confirmando…" : bloqueado && !modoNuevaClave ? "Reintentar registro" : accionRegistro}
    </button>
  </div>;
  return <section className="detalle-seccion respuesta-grupo entregas-panel" aria-label="Seguimiento de envío y entrega">
    <div hidden={registrando}>
    <div className="entregas-cabecera">
      <div><span className="entregas-eyebrow">Seguimiento de la respuesta</span>
        <h3 ref={cabeceraRef} tabIndex={-1}>Envío y entrega de la respuesta</h3></div>
      {abierto && historial && <span className={`entregas-estado entregas-estado--${historial.resumen}`} role="status">
        Seguimiento: {RESULTADOS[historial.resumen]}</span>}
    </div>
    <p className="entregas-aviso entregas-aviso--legal">{radicado.estado === "Entregado"
      ? <><strong>Entrega final acreditada.</strong> Ventanilla registró una constancia vigente de entrega al destinatario.</>
      : <><strong>Respondido no significa entregado.</strong> Existe una respuesta institucional; no acredita su entrega.</>} Este registro es manual y no envía correos ni constituye por sí solo una notificación legal.</p>
    <div className="entregas-acciones">
      <button className="entregas-boton" type="button" onClick={() => setAbierto(v => !v)} disabled={cerrado}
        aria-expanded={abierto} aria-controls="entregas-contenido">
        {abierto ? "Ocultar seguimiento de entrega" : "Ver seguimiento de entrega"}
      </button>
      {abierto && <button className="entregas-boton entregas-boton--secundario" type="button"
        onClick={() => setRevision(n => n + 1)} disabled={ocupado || cargando || validandoArchivos}>Actualizar entregas</button>}
      {abierto && central && historial && <button ref={registrarBoton}
        className="entregas-boton entregas-boton--primario" type="button"
        disabled={cerrado || cargando || Boolean(errorCarga) || historial.resumen === "entrega_acreditada" || historial.fecha_real_disponible !== true}
        aria-expanded={registrando} aria-controls="entrega-formulario"
        onClick={abrirRegistro}>
        Registrar envío/entrega
      </button>}
      {abierto && central && historial && bloqueado && !registrando && <button
        className="entregas-boton entregas-boton--secundario" type="button" disabled={ocupado || cargando || consultandoIntento}
        onClick={() => setRegistrando(true)}>
        {modoNuevaClave ? "Editar nuevo intento" : "Reabrir intento pendiente"}
      </button>}
    </div>
    {abierto && central && historial?.resumen === "entrega_acreditada" && !anularId &&
      <p className="entregas-aviso">Existe entrega acreditada vigente. Para corregirla, primero anula el registro con motivo.</p>}
    </div>
    {abierto && <>
      <div id="entregas-contenido" className="entregas-contenido">
      {cargando && <p role="status" className="entregas-mensaje entregas-mensaje--carga">Cargando seguimiento de entrega…</p>}
      {errorCarga && <p role="alert" className="entregas-mensaje entregas-mensaje--error">{errorCarga}</p>}
      {central && historial?.automatico_disponible === false && <p role="status" className="entregas-aviso entregas-aviso--sistema">
        El registro automático requiere activar la migración 026. El historial y sus archivos siguen disponibles.
      </p>}
      {central && historial && historial.automatico_disponible !== false && historial.fecha_real_disponible !== true && <p role="status" className="entregas-aviso entregas-aviso--sistema">
        El registro con fecha real requiere aplicar y verificar la migración 029. El historial y sus archivos siguen disponibles.
      </p>}
      {mensaje && <p role="status" className="entregas-mensaje entregas-mensaje--exito">{mensaje}</p>}
      {error && <p ref={errorRef} tabIndex={-1} role="alert" className="entregas-mensaje entregas-mensaje--error">{error}</p>}
      {bloqueado && <p role="status" className="entregas-aviso entregas-aviso--pendiente">Confirmación pendiente: puedes reintentar la misma operación sin modificar datos ni PDF. Para corregirla, consulta el historial y luego edita el formulario para generar una nueva clave.</p>}
      {historial && <>
        <div hidden={registrando}>
        {!historial.registros.length && <div className="entregas-vacio">
          <strong>Aún no hay actuaciones registradas</strong>
          <p>No hay registros de envío o entrega.</p>
          <p>{central ? "Cuando realices el envío o la entrega, regístralo aquí y adjunta la evidencia correspondiente."
            : "Ventanilla registrará aquí las actuaciones y sus evidencias."}</p>
        </div>}
        {historial.registros.length > 0 && <div className="entregas-historial"><h4>Historial de actuaciones</h4>
        {historial.registros.map(registro => <article key={registro.id}
          className={`entregas-tarjeta${registro.anulado_en_utc ? " entregas-tarjeta--anulada" : ""}`}
          aria-label={`Registro de entrega ${registro.id}`}>
          <div className="entregas-tarjeta-cabecera">
            <h4>{RESULTADOS[registro.resultado]}{registro.anulado_en_utc ? " · Anulado" : ""}</h4>
            <span className="entregas-referencia">Registro #{registro.id}</span>
          </div>
          {registro.anulado_en_utc ? <>
            <p className="entregas-anulacion">Anulado por {registro.anulador_nombre}: {registro.motivo_anulacion} · {fecha(registro.anulado_en_utc)}</p>
            <details className="entregas-desplegable">
              <summary>Ver datos del registro {registro.id}</summary>
              <div>{mostrarDatosRegistro(registro)}</div>
            </details>
          </> : mostrarDatosRegistro(registro)}
          {central && !registro.anulado_en_utc && <button className="entregas-boton entregas-boton--peligro"
            type="button" disabled={cerrado}
            onClick={e => { anularBoton.current = e.currentTarget; setAnularId(registro.id); setRegistrando(false); setMotivo(""); setError(""); }}>Anular registro {registro.id}</button>}
        </article>)}</div>}
        {eventosPortal.length > 0 && <section className="entregas-historial entregas-historial--portal" aria-labelledby="entregas-portal-titulo">
          <div className="entregas-tarjeta-cabecera">
            <h4 id="entregas-portal-titulo">Trazabilidad del portal web</h4>
            <span className="entregas-referencia">Portal web</span>
          </div>
          <ol className="entregas-linea">
            {agruparAccesosPortal(eventosPortal).map(grupo => {
              const [evento] = grupo;
              const clave = `${evento.tipo}:${evento.ocurrido_en_utc}:${eventosPortal.indexOf(evento)}`;
              return <li key={clave} className={`entregas-linea-evento entregas-linea-evento--${evento.tipo}`}>
                {grupo.length > 1 ? <details className="entregas-desplegable">
                  <summary><span>{evento.titulo} · {grupo.length} veces</span> <span className="entregas-linea-fecha">Último: {fechaEventoPortal(evento)}</span></summary>
                  <ul>{grupo.map((acceso, indice) => <li key={`${acceso.ocurrido_en_utc}:${indice}`}>{fechaEventoPortal(acceso)}</li>)}</ul>
                </details> : <>
                  <h5>{evento.titulo}</h5>
                  <span className="entregas-linea-fecha">{fechaEventoPortal(evento)}</span>
                  {evento.actor_nombre && <p>{evento.actor_nombre}{evento.actor_rol ? ` · ${evento.actor_rol}` : ""}</p>}
                </>}
              </li>;
            })}
          </ol>
        </section>}
        {historial.paginas > 1 && <nav aria-label="Páginas de entregas">
          <button className="entregas-boton" type="button" disabled={cerrado || cargando || pagina === 1} onClick={() => setPagina(p => p - 1)}>Anterior</button>
          <span> Página {pagina} de {Math.max(1, historial.paginas)} </span>
          <button className="entregas-boton" type="button" disabled={cerrado || cargando || pagina >= historial.paginas} onClick={() => setPagina(p => p + 1)}>Siguiente</button>
        </nav>}
        </div>
        {central && (anularId ? <form className="auth-form entregas-formulario" aria-labelledby="entrega-anulacion-titulo" onSubmit={e => ejecutar(e, true)}>
          <h4 id="entrega-anulacion-titulo">Anular registro {anularId}</h4>
          <label htmlFor="entrega-anulacion">Motivo de anulación</label>
          <textarea ref={motivoInput} id="entrega-anulacion" required minLength={10} maxLength={2000} disabled={cerrado}
            value={motivo} onChange={e => setMotivo(e.target.value)} />
          <div className="entregas-acciones">
            <button className="entregas-boton" type="button" disabled={cerrado} onClick={volverAlHistorial}>Cancelar anulación</button>
            <button className="entregas-boton entregas-boton--peligro" disabled={ocupado}>{bloqueado ? "Reintentar anulación" : "Confirmar anulación"}</button>
          </div>
        </form> : (historial.resumen !== "entrega_acreditada" || bloqueado) && registrando ? <form id="entrega-formulario"
          className="auth-form entregas-formulario entregas-formulario--grid" aria-labelledby="entrega-formulario-titulo" aria-describedby="entrega-formulario-ayuda" onSubmit={e => ejecutar(e)}>
          <h4 id="entrega-formulario-titulo">{accionRegistro}</h4>
          <p id="entrega-formulario-ayuda" className={`entregas-aviso entregas-aviso--legal entregas-campo--ancho entregas-aviso--resultado entregas-aviso--resultado-${resultado}`}>
            Registro manual: no envía correos ni determina la validez legal de una notificación.
            {" "}{resultado === "entrega_acreditada" ? "Adjunta una constancia de recepción distinta del oficio."
              : resultado === "intento_fallido" ? "Describe por qué no fue posible la entrega. No acredita recepción."
              : canal === "presencial" ? "Deja constancia de la gestión presencial. No acredita recepción."
                : "Deja constancia del envío realizado. Enviado no significa recibido."}
          </p>
          {historial?.resumen === "enviado" && resultado === "enviado" && <p className="entregas-aviso entregas-aviso--pendiente entregas-campo--ancho">
            Este radicado ya tiene un envío registrado. Para acreditar que el ciudadano recibió la respuesta, selecciona “Entrega acreditada” y adjunta una constancia adicional.
          </p>}
          <section className={`entregas-preparacion entregas-campo--ancho${pendientes.length ? " entregas-preparacion--pendiente" : " entregas-preparacion--lista"}`}
            aria-labelledby="entrega-preparacion-titulo" aria-live="polite">
            <div>
              <strong id="entrega-preparacion-titulo">{pendientes.length ? "Requisitos para continuar" : "Todo listo para registrar"}</strong>
              <span>{pendientes.length ? `Falta${pendientes.length === 1 ? "" : "n"} ${pendientes.length} requisito${pendientes.length === 1 ? "" : "s"}.` : "El backend realizará la validación final al registrar la actuación."}</span>
            </div>
            <ul>
              {preparacion.map(([nombre, falta]) => <li key={nombre} className={falta ? "entregas-preparacion__falta" : "entregas-preparacion__ok"}>
                <span aria-hidden="true">{falta ? "!" : "✓"}</span>{nombre}{falta ? " pendiente" : " listo"}
              </li>)}
            </ul>
          </section>
          <h5 className="entregas-campo--ancho">1. Datos de la actuación</h5>
          <div className="auth-field"><label htmlFor="entrega-canal">Canal</label>
            <select ref={canalInput} id="entrega-canal" value={canal} disabled={cerrado} onChange={e => { setDestinos(prev => ({ ...prev, [canal]: destino })); setCanal(e.target.value); setError(""); }}>
              {Object.entries(CANALES).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></div>
          <fieldset className="entregas-campo--ancho entregas-resultado" disabled={cerrado} aria-describedby="entrega-resultado-ayuda">
            <legend>¿Qué deseas registrar?</legend>
            <p id="entrega-resultado-ayuda" className="entregas-campo-ayuda-texto">Elige la situación que corresponde a esta actuación.</p>
            <div className="entregas-resultado__opciones">
              {opcionesResultado.map(opcion => <label key={opcion.valor}
                className={`entregas-resultado__opcion${resultado === opcion.valor ? " entregas-resultado__opcion--seleccionada" : ""}`}>
                <input type="radio" name="resultado" value={opcion.valor} checked={resultado === opcion.valor}
                  onChange={e => { setResultado(e.target.value); setConfirmacionEntrega(false); setError(""); }} />
                <span><strong>{opcion.titulo}</strong><small>{opcion.descripcion}</small></span>
              </label>)}
            </div>
          </fieldset>
          <div className="auth-field"><label htmlFor="entrega-destinatario">Destinatario</label>
            <input id="entrega-destinatario" required maxLength={150} value={destinatario} disabled={cerrado} onChange={e => setDestinatario(e.target.value)} /></div>
          <div className="auth-field"><label htmlFor="entrega-destino">{etiquetaDestino}</label>
            <input id="entrega-destino" type={canal === "correo_electronico" ? "email" : "text"} required maxLength={500} value={destino} disabled={cerrado} onChange={e => setDestinos(prev => ({ ...prev, [canal]: e.target.value }))} /></div>
          <h5 className="entregas-campo--ancho">2. Fecha real de la actuación</h5>
          <div className="entregas-campo--ancho entregas-fecha-hora">
            <div className="auth-field">
              <label htmlFor="entrega-fecha">Fecha de actuación (Bogotá)</label>
              <input id="entrega-fecha" ref={fechaInput} type="date" required value={fechaActuacionDia}
                max={hoyBogota} disabled={cerrado} aria-describedby="ayuda-entrega-fecha"
                onInvalid={invalidarFecha} onChange={e => actualizarFechaActuacion(e.target.value, horaActuacion)} />
            </div>
            <div className="auth-field">
              <label htmlFor="entrega-hora">Hora de actuación (Bogotá)</label>
              <input id="entrega-hora" ref={horaInput} type="time" step="1" required value={horaActuacion}
                max={horaMaxima} disabled={cerrado} aria-describedby="ayuda-entrega-fecha"
                onInvalid={invalidarFecha} onChange={e => actualizarFechaActuacion(fechaActuacionDia, e.target.value)} />
            </div>
            <div className="entregas-campo-ayuda entregas-fecha-hora__ayuda">
              <small id="ayuda-entrega-fecha">Selecciona la fecha y hora real de la actuación en hora de Bogotá (UTC-5). No se permiten fechas anteriores a la respuesta institucional ni fechas futuras.</small>
              <small>Formato: día/mes/año, hora, minutos y segundos.</small>
              <button type="button" className="entregas-boton entregas-boton--secundario" disabled={cerrado}
                onClick={() => establecerFechaActuacion(ahoraBogota())}>Usar ahora</button>
            </div>
          </div>
          <p className="entregas-aviso entregas-campo--ancho">Indica la fecha real de la actuación. La fecha de registro se asignará automáticamente (hora Bogotá). Reintentar una operación confirmada no la duplica ni modifica sus fechas.</p>
          <fieldset className="entregas-campo--ancho entregas-documentos" disabled={cerrado}>
            <legend>3. Documentos de la respuesta institucional</legend>
            <p>Se incluyen por defecto. Puedes desmarcarlos; no sustituyen la constancia de recepción.</p>
            {!documentos && !errorDocumentos && <p role="status">Cargando PDF de respuesta…</p>}
            {errorDocumentos && <><p role="alert">{errorDocumentos}</p>
              <button type="button" className="entregas-boton" onClick={() => setRevisionDocumentos(n => n + 1)}>Reintentar documentos de respuesta</button></>}
            {documentos?.length === 0 && <p>La respuesta institucional no tiene PDF adjuntos.</p>}
            {documentos?.map(d => <label key={d.id} className="entregas-documento">
              <input id={`entrega-documento-${d.id}`} type="checkbox" checked={seleccionados.includes(d.id)} onChange={e => setSeleccionados(prev =>
                e.target.checked ? [...prev, d.id] : prev.filter(id => id !== d.id))} />
              <span>{d.nombre_archivo} · {(d.tamano_bytes / (1024 * 1024)).toFixed(1)} MB</span>
            </label>)}
            {documentos && <><small>{seleccionados.length} de {documentos.length} PDF incluidos. Hasta 5 documentos de respuesta.</small>
              <button type="button" className="entregas-boton entregas-boton--secundario"
                onClick={() => { catalogoAnterior.current = { documentos, seleccionados }; setDocumentos(null); setErrorDocumentos(""); setAvisoDocumentos(""); }}>
                Recargar lista de PDF
              </button><small>Solo consulta la lista; no modifica los originales. Conserva selecciones de PDF sin cambios.</small></>}
            {avisoDocumentos && <p role="status">{avisoDocumentos}</p>}
          </fieldset>
          <h5 className="entregas-campo--ancho">4. Detalles de la actuación</h5>
          <div className={`auth-field entregas-campo--ancho${resultado === "intento_fallido" ? " entregas-campo--destacado" : ""}`}><label htmlFor="entrega-observaciones">{etiquetaObservaciones} {resultado === "intento_fallido" ? "(obligatorias)" : "(opcionales)"}</label>
            <textarea id="entrega-observaciones" required={resultado === "intento_fallido"} minLength={resultado === "intento_fallido" ? 10 : undefined} maxLength={2000}
              ref={observacionesInput} aria-describedby="ayuda-entrega-observaciones" value={observaciones} disabled={cerrado}
              onInvalid={invalidarObservaciones} onChange={e => { setObservaciones(e.target.value); setError(""); }} />
            <div id="ayuda-entrega-observaciones" className="entregas-campo-ayuda">
              <small>{ayudaObservaciones}</small>
              {resultado === "intento_fallido" && <small role="status" aria-live="polite">{observaciones.trim().length}/10 caracteres mínimos</small>}
            </div>
          </div>
          <div
            className={`entregas-campo--ancho respuesta-adjuntos-selector${errorArchivos ? " respuesta-adjuntos-selector--error" : ""}${archivos.length ? " respuesta-adjuntos-selector--con-archivos" : ""}${arrastreArchivos ? " respuesta-adjuntos-selector--arrastrando" : ""}`}
            onDragEnter={evento => { evento.preventDefault(); if (!cerrado) setArrastreArchivos(true); }}
            onDragOver={evento => { evento.preventDefault(); evento.dataTransfer.dropEffect = "copy"; }}
            onDragLeave={evento => { if (evento.currentTarget === evento.target) setArrastreArchivos(false); }}
            onDrop={soltarArchivos}
          >
            <div className="respuesta-adjuntos-selector__surface">
              <span className="respuesta-adjuntos-selector__icono" aria-hidden="true">PDF</span>
              <p className="respuesta-adjuntos-selector__titulo">
                Constancia de recepción adicional {resultado === "entrega_acreditada" ? "(obligatoria)" : "(opcional)"}
              </p>
              <p id="ayuda-entrega-archivos" className="respuesta-adjuntos-selector__ayuda">
                {resultado === "entrega_acreditada" ? "Adjunta una constancia distinta del oficio de respuesta. " : "Puedes adjuntar un soporte si lo necesitas. "}Hasta 5 archivos PDF · Máximo 10 MB por archivo · Sin contraseña
              </p>
              <div className="respuesta-adjuntos-selector__acciones">
                <button type="button" className="respuesta-adjuntos-selector__boton"
                  ref={botonArchivos} disabled={cerrado}
                  onClick={() => {
                    if (!archivosInput.current) return;
                    alSelectorArchivos?.(true, botonArchivos.current);
                    archivosInput.current.click();
                  }}>
                  Seleccionar archivos PDF
                </button>
                <span>o arrástralos aquí</span>
              </div>
              <label className="respuesta-adjuntos-selector__etiqueta-oculta" htmlFor="entrega-pdf">
                Constancia de recepción adicional
              </label>
              <input ref={archivosInput} id="entrega-pdf" type="file" accept=".pdf,application/pdf" multiple
                disabled={cerrado} tabIndex={-1}
                className="respuesta-adjuntos-selector__input"
                aria-label={`Evidencias PDF ${resultado === "entrega_acreditada" ? "(obligatorias)" : "(opcionales)"}`}
                aria-required={resultado === "entrega_acreditada"}
                aria-invalid={Boolean(errorArchivos)}
                aria-describedby={["ayuda-entrega-archivos", errorArchivos ? "error-entrega-archivos" : ""].filter(Boolean).join(" ")}
                onChange={seleccionarArchivos}
              />
              {archivos.length > 0 && <p className="respuesta-adjuntos-selector__contador" role="status" aria-live="polite">
                {archivos.length} de 5 archivos seleccionados
              </p>}
              {validandoArchivos && <p role="status" className="respuesta-adjuntos-selector__estado">Validando PDFs seleccionados…</p>}
              {errorArchivos && <div id="error-entrega-archivos" ref={errorArchivosRef} tabIndex={-1}
                role="alert" className="respuesta-adjuntos-error">
                <strong>No se pudo adjuntar la constancia</strong>
                <p>{errorArchivos}</p>
                <span className="respuesta-adjuntos-error__ayuda">
                  Selecciona una constancia PDF distinta al oficio de respuesta.
                </span>
              </div>}
              {archivos.length > 0 && <ul className="detalle-archivos">
                {archivos.map((archivo, i) => <li key={`${i}:${archivo.name}`}>
                  <span className="detalle-archivo-icono" aria-hidden="true">PDF</span>
                  <span className="detalle-archivo-nombre">{archivo.name}</span>
                  <span className="detalle-archivo-tamano">{(archivo.size / (1024 * 1024)).toFixed(1)} MB</span>
                  <button className="entregas-boton" type="button" aria-label="Quitar PDF seleccionados" disabled={cerrado}
                    onClick={() => {
                      setArchivos([]);
                      setErrorArchivos("");
                      if (archivosInput.current) archivosInput.current.value = "";
                    }}>
                    Quitar
                  </button>
                </li>)}
              </ul>}
            </div>
          </div>
          {resultado === "entrega_acreditada" && <label className="entregas-confirmacion entregas-campo--ancho">
            <input id="entrega-confirmacion" type="checkbox" checked={confirmacionEntrega} disabled={cerrado}
              onChange={e => setConfirmacionEntrega(e.target.checked)} />
            <span>Confirmo que la entrega ocurrió al destinatario indicado y que la constancia adjunta corresponde a la recepción.</span>
          </label>}
          {contenedorAcciones ? createPortal(accionesRegistro, contenedorAcciones) : accionesRegistro}
        </form> : null)}
      </>}
      </div>
    </>}
  </section>;
}
