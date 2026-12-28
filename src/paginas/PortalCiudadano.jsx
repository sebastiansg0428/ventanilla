import { useEffect, useMemo, useRef, useState } from "react";
import { PaisajeInstitucional } from "../componentes/Compartidos";
import { solicitarApi } from "../servicios/api";
import { convertirFechaBogota, formatearFechaHoraLocalBogota } from "../servicios/fechas.js";
import { crearClaveIdempotencia } from "../servicios/idempotencia";

function encabezadosPublicos(token, extras = {}) {
  return { Authorization: `Bearer ${token}`, ...extras };
}

function esMismaFecha(valorA, valorB) {
  if (!valorA || !valorB) return false;
  const fechaA = convertirFechaBogota(valorA);
  const fechaB = convertirFechaBogota(valorB);
  return Boolean(fechaA && fechaB && fechaA.getTime() === fechaB.getTime());
}

function fechaEntregaUtc(valor) {
  if (!valor) return valor;
  const texto = String(valor).trim();
  return /[zZ]|[+-]\d{2}:?\d{2}$/.test(texto)
    ? texto
    : `${texto.replace(" ", "T")}Z`;
}

const FORMATO_RADICADO = /^RAD-[0-9]{8}-[0-9]{4}$/;

function normalizarRadicado(valor) {
  return String(valor ?? "")
    .replace(/\s+/g, "")
    .replace(/[^a-zA-Z0-9-]/g, "")
    .toUpperCase()
    .slice(0, 17);
}

const ETIQUETAS_HITO = { completado: "Completado", actual: "En curso", pendiente: "Pendiente" };

// Resume solo lo que el servidor ya hizo público. Una respuesta sin publicar cae
// en el último caso para no revelarla.
function describirSituacion(estado) {
  if (estado.requiere_respuesta === false) return {
    titulo: "Recibimos tu comunicación",
    detalle: "Este radicado es informativo. Aquí puedes consultar su seguimiento; no tiene respuesta institucional ni acuse digital.",
  };
  if (estado.estado === "Entregado") return {
    titulo: "Tu respuesta fue entregada",
    detalle: "El trámite terminó. Abajo encuentras la fecha de cada paso.",
  };
  if (estado.respuesta_disponible && estado.documentos?.length) return {
    titulo: "Tu respuesta está lista",
    detalle: "Al descargar un PDF confirmamos automáticamente que recibiste la respuesta. No necesitas descargarlos todos.",
  };
  if (estado.respuesta_disponible) return {
    titulo: "Tu respuesta fue emitida",
    detalle: "No tiene documentos adjuntos. La confirmación digital no está disponible; coordina la entrega por un canal formal.",
  };
  return {
    titulo: "Tu solicitud está en trámite",
    detalle: "Todavía no hay una respuesta para descargar. Vuelve a consultar cuando quieras con tu radicado y tu PIN.",
  };
}

export function PortalCiudadano() {
  const numeroInicial = useMemo(() => normalizarRadicado(new URLSearchParams(window.location.search).get("radicado") || ""), []);
  const [numero, setNumero] = useState(numeroInicial);
  const [pin, setPin] = useState("");
  const [token, setToken] = useState("");
  const [expira, setExpira] = useState("");
  const [estado, setEstado] = useState(null);
  const [cargando, setCargando] = useState(false);
  const [cargandoAcuse, setCargandoAcuse] = useState(false);
  const [descargandoId, setDescargandoId] = useState(null);
  const [error, setError] = useState("");
  const [mensaje, setMensaje] = useState("");
  const claveAcuse = useRef(null);
  const resultadoRef = useRef(null);
  const resultadoTituloRef = useRef(null);
  const revelarResultado = useRef(false);
  const campoPorEnfocar = useRef(null);
  const radicadoInput = useRef(null);
  const pinInput = useRef(null);

  // El número del QR se usa una sola vez: al recargar, el formulario aparece vacío.
  useEffect(() => {
    window.history.replaceState(window.history.state, "", `${window.location.pathname}?radicado`);
  }, []);

  useEffect(() => {
    if (!estado || !revelarResultado.current) return undefined;
    revelarResultado.current = false;
    const resultado = resultadoRef.current;
    const titulo = resultadoTituloRef.current;
    if (!resultado) return undefined;
    const reducirMovimiento = globalThis.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches;
    resultado.scrollIntoView?.({ behavior: reducirMovimiento ? "auto" : "smooth", block: "start" });
    const enfocarTitulo = () => titulo?.focus({ preventScroll: true });
    if (globalThis.requestAnimationFrame) {
      const frame = globalThis.requestAnimationFrame(enfocarTitulo);
      return () => globalThis.cancelAnimationFrame?.(frame);
    }
    enfocarTitulo();
    return undefined;
  }, [estado]);

  // Al cerrar el resultado, el formulario vuelve a existir y recibe el foco.
  useEffect(() => {
    if (estado || !campoPorEnfocar.current) return;
    const campo = campoPorEnfocar.current === "pin" ? pinInput.current : radicadoInput.current;
    campoPorEnfocar.current = null;
    campo?.focus();
  }, [estado]);

  function limpiarPortal() {
    setToken("");
    setExpira("");
    setEstado(null);
    setMensaje("");
    revelarResultado.current = false;
    claveAcuse.current = null;
  }

  function consultarOtro() {
    campoPorEnfocar.current = "radicado";
    limpiarPortal();
    setError("");
    setNumero("");
    setPin("");
  }

  function volverPorExpiracion() {
    campoPorEnfocar.current = "pin";
    limpiarPortal();
    setPin("");
  }

  async function consultar(evento) {
    evento.preventDefault();
    const numeroNormalizado = normalizarRadicado(numero);
    const pinNormalizado = pin.trim();
    limpiarPortal();
    setError("");
    setMensaje("");
    if (!FORMATO_RADICADO.test(numeroNormalizado)) {
      setError("Ingresa un número de radicado válido con el formato RAD-YYYYMMDD-NNNN (17 caracteres).");
      radicadoInput.current?.focus();
      return;
    }
    if (!/^\d{8}$/.test(pinNormalizado)) {
      setError("Ingresa un PIN de consulta válido de 8 dígitos.");
      pinInput.current?.focus();
      return;
    }
    setNumero(numeroNormalizado);
    setCargando(true);
    try {
      const respuesta = await solicitarApi("/api/public/portal/acceso", {
        method: "POST",
        requiereSesion: false,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ numero_radicado: numeroNormalizado, pin: pinNormalizado }),
      });
      const datos = await respuesta.json();
      if (datos.success !== true || !datos.token || !datos.estado) throw new Error("El servidor no devolvió un estado público válido.");
      setToken(datos.token);
      setExpira(datos.expira_en || "");
      revelarResultado.current = true;
      setEstado(datos.estado);
      setPin("");
    } catch (fallo) {
      setError(fallo.message);
    } finally {
      setCargando(false);
    }
  }

  async function actualizarEstado({ conservarError = false } = {}) {
    if (!token) return;
    setCargando(true);
    if (!conservarError) setError("");
    try {
      const respuesta = await solicitarApi("/api/public/portal/estado", {
        requiereSesion: false,
        headers: encabezadosPublicos(token),
      });
      const datos = await respuesta.json();
      if (datos.success !== true || !datos.estado) throw new Error("El servidor no devolvió un estado público válido.");
      claveAcuse.current = null;
      setEstado(datos.estado);
    } catch (fallo) {
      setError(fallo.status === 401 ? "La consulta expiró. Ingresa de nuevo el PIN." : fallo.message);
      if (fallo.status === 401) volverPorExpiracion();
    } finally {
      setCargando(false);
    }
  }

  async function descargar(documento) {
    claveAcuse.current = null;
    setDescargandoId(documento.id);
    setError("");
    try {
      const respuesta = await solicitarApi(`/api/public/portal/respuesta/${encodeURIComponent(documento.id)}`, {
        requiereSesion: false,
        headers: encabezadosPublicos(token),
      });
      const blob = await respuesta.blob();
      const url = URL.createObjectURL(blob);
      const enlace = document.createElement("a");
      enlace.href = url;
      enlace.download = documento.nombre_archivo || "respuesta.pdf";
      enlace.click();
      window.setTimeout(() => URL.revokeObjectURL(url), 0);
      setEstado(actual => actual ? {
        ...actual,
        documentos: actual.documentos.map(archivo => archivo.id === documento.id
          ? { ...archivo, descargado: true } : archivo),
      } : actual);
      return true;
    } catch (fallo) {
      setError(fallo.status === 401 ? "La consulta expiró. Ingresa de nuevo el PIN." : fallo.message);
      if (fallo.status === 401) volverPorExpiracion();
      return false;
    } finally {
      setDescargandoId(null);
    }
  }

  function errorIncierto(fallo) {
    return !fallo.status || fallo.status >= 500;
  }

  async function registrarAcuse() {
    if (!token) return false;
    if (!claveAcuse.current) claveAcuse.current = crearClaveIdempotencia();
    setCargandoAcuse(true);
    setError("");
    setMensaje("");
    try {
      const respuesta = await solicitarApi("/api/public/portal/acuse", {
        method: "POST",
        requiereSesion: false,
        headers: encabezadosPublicos(token, {
          "Content-Type": "application/json",
          "Idempotency-Key": claveAcuse.current,
        }),
        body: JSON.stringify({ actor_tipo: "ciudadano", confirmado: true }),
      });
      const datos = await respuesta.json();
      if (datos.success !== true || !datos.estado) throw new Error("El servidor no confirmó el acuse.");
      setEstado(datos.estado);
      setMensaje("Acuse digital registrado. El radicado quedó entregado.");
      claveAcuse.current = null;
      return true;
    } catch (fallo) {
      setError(fallo.status === 401 ? "La consulta expiró. Ingresa de nuevo el PIN." : fallo.message);
      if (fallo.status === 401) {
        volverPorExpiracion();
      } else if (!errorIncierto(fallo)) {
        claveAcuse.current = null;
      }
      if (fallo.status === 409) {
        await actualizarEstado({ conservarError: true });
      }
      return false;
    } finally {
      setCargandoAcuse(false);
    }
  }

  async function confirmarYDescargar(documento) {
    if (entregado) {
      await descargar(documento);
      return;
    }
    const descargaCompletada = await descargar(documento);
    if (descargaCompletada) await registrarAcuse();
  }

  const entregado = estado?.estado === "Entregado";
  const puedeAcusar = Boolean(estado?.respuesta_disponible) && !entregado;
  const documentos = estado?.documentos || [];
  const fechaRecepcion = estado?.hitos?.find(hito => hito.codigo === "radicado_recibido")?.fecha;

  const situacion = estado ? describirSituacion(estado) : null;
  const algunoDescargado = documentos.some(documento => documento.descargado);
  const avisoError = error && <div className="portal-ciudadano-error" role="alert">{error}</div>;

  return <div className="portal-ciudadano-pagina">
    <header className="portal-ciudadano-cabecera">
      <div className="portal-ciudadano-identidad">
        <img
          className="portal-ciudadano-escudo"
          src={`${import.meta.env.BASE_URL}img/escudo-miranda.png`}
          alt="Escudo del municipio de Miranda"
          width="350"
          height="355"
        />
        <div>
          <p className="portal-ciudadano-institucion">Alcaldía Municipal</p>
          <p className="portal-ciudadano-servicio">Ventanilla Única de Atención Ciudadana</p>
        </div>
      </div>
      <PaisajeInstitucional />
    </header>
    <main className={`portal-ciudadano pagina-contenido${estado ? " portal-ciudadano--resultado" : ""}`}>
      <h1>Consulta tu radicado</h1>
      {!estado && <section className="portal-ciudadano-acceso" aria-label="Datos de consulta">
        <p className="portal-ciudadano-acceso-ayuda">Escribe los datos que aparecen en tu comprobante.</p>
        <form onSubmit={consultar} className="portal-ciudadano-form" noValidate>
          <div className="portal-ciudadano-campo">
            <label htmlFor="portal-radicado">Número de radicado</label>
            <input ref={radicadoInput} id="portal-radicado" value={numero} onChange={evento => setNumero(normalizarRadicado(evento.target.value))} required pattern="RAD-[0-9]{8}-[0-9]{4}" autoCapitalize="characters" autoComplete="off" spellCheck="false" placeholder="RAD-YYYYMMDD-NNNN" aria-describedby="portal-radicado-ayuda" />
            <small id="portal-radicado-ayuda" className="portal-ciudadano-ayuda-radicado">
              Revisa con cuidado la fecha y los últimos cuatro números.
            </small>
          </div>
          <div className="portal-ciudadano-campo">
            <label htmlFor="portal-pin">PIN de consulta</label>
            {/* one-time-code: el PIN no es una contraseña y el navegador no debe rellenarlo con una guardada. */}
            <input ref={pinInput} id="portal-pin" type="password" value={pin} onChange={evento => setPin(evento.target.value.replace(/\D/g, "").slice(0, 8))} autoComplete="one-time-code" inputMode="numeric" maxLength={8} pattern="[0-9]{8}" required placeholder="8 dígitos" aria-describedby="portal-pin-ayuda" />
          </div>
          {avisoError}
          <button className="entregas-boton entregas-boton--primario" type="submit" disabled={cargando}>{cargando ? "Consultando…" : "Consultar estado"}</button>
        </form>
        <div className="portal-ciudadano-ayuda">
          <p id="portal-pin-ayuda">No compartas tu PIN. La sesión dura 15 minutos; después deberás ingresarlo otra vez.</p>
          <p><strong>¿Perdiste el comprobante o el PIN?</strong> Acércate a la Ventanilla Única de la Alcaldía.</p>
        </div>
      </section>}
      {estado && <section ref={resultadoRef} className="portal-ciudadano-resultado" aria-labelledby="portal-resultado-titulo">
        <div className="portal-ciudadano-resultado-cabecera">
          <h2 ref={resultadoTituloRef} id="portal-resultado-titulo" tabIndex="-1">{estado.numero_radicado}</h2>
          <span className="portal-ciudadano-estado"><span className="portal-ciudadano-estado-etiqueta">Estado: </span><strong>{estado.estado}</strong></span>
        </div>
        <div className="portal-ciudadano-situacion">
          <h3>{situacion.titulo}</h3>
          <p>{situacion.detalle}</p>
        </div>
        {documentos.length > 0 && estado.respuesta_disponible && <section className="portal-ciudadano-documentos" aria-labelledby="portal-documentos-titulo">
          <h4 id="portal-documentos-titulo">{documentos.length === 1 ? "Documento de la respuesta" : "Documentos de la respuesta"}</h4>
          <ul>{documentos.map(documento => <li key={documento.id}>
            <span className="portal-ciudadano-documento-nombre">{documento.nombre_archivo}{documento.descargado && <small className="portal-ciudadano-documento-descargado">Descargado</small>}</span>
            <button className="entregas-boton entregas-boton--primario" type="button" onClick={() => confirmarYDescargar(documento)} disabled={cargandoAcuse || descargandoId === documento.id}>{descargandoId === documento.id ? "Descargando…" : puedeAcusar ? "Descargar y confirmar recepción" : "Descargar PDF de respuesta"}</button>
          </li>)}</ul>
        </section>}
        {avisoError}
        {mensaje && <div className="portal-ciudadano-exito" role="status">{mensaje}</div>}
        {puedeAcusar && algunoDescargado && <div className="portal-ciudadano-acuse">
          <p className="portal-ciudadano-acuse-ayuda" role="status">
            Ya descargaste al menos un PDF. {cargandoAcuse ? "Registrando la recepción…" : "Si la confirmación no se completó, puedes reintentarla sin volver a descargar."}
          </p>
          {!cargandoAcuse && <button className="entregas-boton entregas-boton--primario" type="button" onClick={() => registrarAcuse()}>
            Reintentar confirmación de recepción
          </button>}
        </div>}
        <ol className="portal-ciudadano-hitos" aria-label="Trazabilidad pública del radicado">
          {estado.hitos.map(hito => {
            const fechaHito = hito.codigo === "entregado" ? fechaEntregaUtc(hito.fecha) : hito.fecha;
            const muestraFecha = fechaHito && !(hito.codigo === "en_tramite" && esMismaFecha(hito.fecha, fechaRecepcion));
            return <li key={hito.codigo} className={`portal-ciudadano-hito portal-ciudadano-hito--${hito.estado}`}>
              <span className="portal-ciudadano-hito-marca" aria-hidden="true" />
              <div>
                <h4>{hito.titulo}</h4>
                {hito.dependencia && <p>Dependencia: {hito.dependencia}</p>}
                {muestraFecha
                  ? <time dateTime={fechaHito}>{formatearFechaHoraLocalBogota(fechaHito)}</time>
                  : <p>{ETIQUETAS_HITO[hito.estado]}</p>}
              </div>
            </li>;
          })}
        </ol>
        <div className="portal-ciudadano-acciones" role="group" aria-label="Acciones de la consulta">
          <button type="button" className="entregas-boton entregas-boton--primario" disabled={cargando} onClick={() => actualizarEstado()}>{cargando ? "Actualizando…" : "Actualizar estado"}</button>
          <button type="button" className="entregas-boton entregas-boton--secundario" disabled={cargando || cargandoAcuse || descargandoId !== null} onClick={consultarOtro}>Consultar otro radicado</button>
        </div>
        {expira && <p className="portal-ciudadano-sesion" role="status">Consulta pública activa hasta {formatearFechaHoraLocalBogota(expira)}; luego deberás ingresar el PIN nuevamente. Tu trámite no vence.</p>}
      </section>}
    </main>
    <footer className="portal-ciudadano-pie">
      <p>Ventanilla Única de Atención Ciudadana, Alcaldía Municipal</p>
    </footer>
  </div>;
}
