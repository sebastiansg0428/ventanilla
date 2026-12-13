import { useEffect, useMemo, useRef, useState } from "react";
import { solicitarApi } from "../servicios/api";
import { convertirFechaBogota, formatearFechaHoraLocalBogota } from "../servicios/fechas.js";

function crearClaveIdempotencia() {
  if (globalThis.crypto?.randomUUID) return globalThis.crypto.randomUUID();
  const valores = globalThis.crypto?.getRandomValues?.(new Uint8Array(16)) || Uint8Array.from({ length: 16 }, () => Math.floor(Math.random() * 256));
  valores[6] = (valores[6] & 0x0f) | 0x40;
  valores[8] = (valores[8] & 0x3f) | 0x80;
  const hexadecimal = Array.from(valores, valor => valor.toString(16).padStart(2, "0")).join("");
  return `${hexadecimal.slice(0, 8)}-${hexadecimal.slice(8, 12)}-${hexadecimal.slice(12, 16)}-${hexadecimal.slice(16, 20)}-${hexadecimal.slice(20)}`;
}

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

export function PortalCiudadano() {
  const numeroInicial = useMemo(() => normalizarRadicado(new URLSearchParams(window.location.search).get("radicado") || ""), []);
  const [numero, setNumero] = useState(numeroInicial);
  const [pin, setPin] = useState("");
  const [mostrarPin, setMostrarPin] = useState(false);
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
  const radicadoInput = useRef(null);
  const pinInput = useRef(null);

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

  function limpiarPortal() {
    setMostrarPin(false);
    setToken("");
    setExpira("");
    setEstado(null);
    setMensaje("");
    revelarResultado.current = false;
    claveAcuse.current = null;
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
      if (fallo.status === 401) limpiarPortal();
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
      if (fallo.status === 401) limpiarPortal();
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
        claveAcuse.current = null;
        limpiarPortal();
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

  return <>
    <main className="portal-ciudadano pagina-contenido">
    <header className="portal-ciudadano-cabecera">
      <div className="portal-ciudadano-identidad">
        <div className="portal-ciudadano-marca">
          <span className="portal-ciudadano-marca-sello" aria-hidden="true">VU</span>
          <div>
            <p className="portal-ciudadano-institucion">Alcaldía Municipal</p>
            <p className="portal-ciudadano-servicio">Ventanilla Única de Atención Ciudadana</p>
          </div>
        </div>
        <span className="portal-ciudadano-insignia"><span aria-hidden="true">●</span> Consulta segura</span>
      </div>
      <div className="portal-ciudadano-hero">
        <div className="portal-ciudadano-hero-copy">
          <p className="portal-ciudadano-antetitulo">GESTIÓN DOCUMENTAL · VENTANILLA ÚNICA</p>
          <h1>Consulta ciudadana</h1>
          <p className="portal-ciudadano-hero-resumen">Sigue el recorrido de tu solicitud, revisa sus hitos públicos y descarga la respuesta cuando esté disponible.</p>
        </div>
        <aside className="portal-ciudadano-ruta" aria-labelledby="portal-ruta-titulo">
          <p id="portal-ruta-titulo" className="portal-ciudadano-ruta-titulo">Ruta de consulta</p>
          <ol>
            <li><span>01</span><div><strong>Ingresa</strong><small>Radicado y PIN del comprobante</small></div></li>
            <li><span>02</span><div><strong>Revisa</strong><small>Hitos y estado del trámite</small></div></li>
            <li><span>03</span><div><strong>Descarga</strong><small>La respuesta cuando esté publicada</small></div></li>
          </ol>
        </aside>
      </div>
    </header>
    <section className="portal-ciudadano-acceso" aria-labelledby="portal-acceso-titulo">
      <div className="portal-ciudadano-acceso-cabecera">
        <p className="portal-ciudadano-antetitulo">ACCESO AL EXPEDIENTE</p>
        <h2 id="portal-acceso-titulo">Ingresa tus datos de consulta</h2>
        <p>Usa el número del radicado y el PIN que aparecen en tu comprobante. La sesión pública dura 15 minutos y no muestra notas internas.</p>
      </div>
      <div className="portal-ciudadano-acceso-cuerpo">
        <form onSubmit={consultar} className="portal-ciudadano-form" noValidate>
          <label htmlFor="portal-radicado">Número de radicado</label>
          <input ref={radicadoInput} id="portal-radicado" value={numero} onChange={evento => setNumero(normalizarRadicado(evento.target.value))} required pattern="RAD-[0-9]{8}-[0-9]{4}" autoCapitalize="characters" spellCheck="false" placeholder="RAD-YYYYMMDD-NNNN" aria-describedby="portal-radicado-ayuda" />
          <small id="portal-radicado-ayuda" className="portal-ciudadano-ayuda-radicado">
            Revisa con cuidado la fecha y los últimos cuatro números del radicado.
          </small>
          <label htmlFor="portal-pin">PIN de consulta</label>
          <div className="portal-ciudadano-pin-control">
            <input ref={pinInput} id="portal-pin" type={mostrarPin ? "text" : "password"} value={pin} onChange={evento => setPin(evento.target.value.replace(/\D/g, "").slice(0, 8))} inputMode="numeric" maxLength={8} pattern="[0-9]{8}" required placeholder="8 dígitos" />
            <button type="button" className="entregas-boton entregas-boton--secundario portal-ciudadano-pin-toggle" aria-controls="portal-pin" aria-pressed={mostrarPin} onClick={() => setMostrarPin(valor => !valor)}>
              {mostrarPin ? "Ocultar PIN" : "Mostrar PIN"}
            </button>
          </div>
          <button className="entregas-boton entregas-boton--primario" type="submit" disabled={cargando}>{cargando ? "Consultando…" : "Consultar estado"}</button>
        </form>
        <aside className="portal-ciudadano-acceso-nota" aria-labelledby="portal-seguridad-titulo">
          <p className="portal-ciudadano-acceso-nota-etiqueta">Protección de tu consulta</p>
          <h3 id="portal-seguridad-titulo">Solo tú puedes ver el seguimiento.</h3>
          <p>El PIN protege la información pública de tu radicado. No compartas este código y conserva el comprobante para futuras consultas.</p>
        </aside>
      </div>
      {error && <div className="portal-ciudadano-error" role="alert">{error}</div>}
      {mensaje && <div className="portal-ciudadano-exito" role="status">{mensaje}</div>}
    </section>
    {estado && <section ref={resultadoRef} className="portal-ciudadano-resultado" aria-labelledby="portal-resultado-titulo">
      <div className="portal-ciudadano-resultado-cabecera">
        <div><p className="portal-ciudadano-antetitulo">Radicado consultado</p><h2 ref={resultadoTituloRef} id="portal-resultado-titulo" tabIndex="-1">{estado.numero_radicado}</h2></div>
        <span className="portal-ciudadano-estado">{estado.estado}</span>
      </div>
      {expira && <p className="portal-ciudadano-sesion" role="status"><strong>Consulta pública activa hasta {formatearFechaHoraLocalBogota(expira)}.</strong> Luego deberás ingresar el PIN nuevamente; tu trámite no vence.</p>}
      <ol className="portal-ciudadano-hitos" aria-label="Trazabilidad pública del radicado">
        {estado.hitos.map(hito => {
          const fechaHito = hito.codigo === "entregado" ? fechaEntregaUtc(hito.fecha) : hito.fecha;
          const muestraFecha = fechaHito && !(hito.codigo === "en_tramite" && esMismaFecha(hito.fecha, fechaRecepcion));
          return <li key={hito.codigo} className={`portal-ciudadano-hito portal-ciudadano-hito--${hito.estado}`}>
            <span className="portal-ciudadano-hito-marca" aria-hidden="true" />
            <div>
              <h3>{hito.titulo}</h3>
              {hito.dependencia && <p>Dependencia: {hito.dependencia}</p>}
              {muestraFecha && <time dateTime={fechaHito}>{formatearFechaHoraLocalBogota(fechaHito)}</time>}
            </div>
          </li>;
        })}
      </ol>
      {estado.respuesta_pendiente_publicacion && <p className="portal-ciudadano-sesion" role="status">
        La respuesta aún no está publicada oficialmente en el portal. Podrás consultarla aquí cuando Ventanilla o Administración la publique.
      </p>}
      {estado.requiere_respuesta === false && <p className="portal-ciudadano-sesion" role="status">
        Este radicado es informativo. Aquí puedes consultar su seguimiento; no tiene respuesta institucional ni acuse digital.
      </p>}
      {puedeAcusar && documentos.length > 0 && <section className="portal-ciudadano-acuse" aria-labelledby="portal-acuse-titulo">
        <h3 id="portal-acuse-titulo">Entrega por portal web</h3>
        <p>Al descargarse correctamente al menos un PDF, el portal registra la descarga y confirma automáticamente la recepción. No necesitas descargar todos los documentos.</p>
        {documentos.some(documento => documento.descargado) && <p className="portal-ciudadano-acuse-ayuda" role="status">
          Ya descargaste al menos un PDF. {cargandoAcuse ? "Registrando la recepción…" : "Si la confirmación no se completó, puedes reintentarla sin volver a descargar."}
        </p>}
        {documentos.some(documento => documento.descargado) && !cargandoAcuse && <button className="entregas-boton entregas-boton--primario" type="button" onClick={() => registrarAcuse()}>
          Reintentar confirmación de recepción
        </button>}
      </section>}
      {estado.respuesta_disponible && <section className="portal-ciudadano-documentos" aria-labelledby="portal-documentos-titulo">
        <h3 id="portal-documentos-titulo">Respuesta disponible</h3>
        {documentos.length ? <ul>{documentos.map(documento => <li key={documento.id}><span className="portal-ciudadano-documento-nombre">{documento.nombre_archivo}{documento.descargado && <small className="portal-ciudadano-documento-descargado">Descargado</small>}</span><button className="entregas-boton entregas-boton--primario" type="button" onClick={() => confirmarYDescargar(documento)} disabled={cargandoAcuse || descargandoId === documento.id}>{descargandoId === documento.id ? "Descargando…" : puedeAcusar ? "Descargar y confirmar recepción" : "Descargar PDF de respuesta"}</button></li>)}</ul> : <p>La respuesta está disponible, pero no tiene documentos adjuntos. La confirmación digital no está disponible; coordina la entrega por un canal formal.</p>}
      </section>}
      {entregado && <div className="portal-ciudadano-exito" role="status">Este radicado figura como Entregado. La trazabilidad pública conserva la fecha del cierre.</div>}
      <div className="portal-ciudadano-acciones" aria-label="Acciones de la consulta">
        <button type="button" className="entregas-boton entregas-boton--primario" disabled={cargando} onClick={actualizarEstado}>{cargando ? "Actualizando…" : "Actualizar estado"}</button>
        <button type="button" className="entregas-boton entregas-boton--secundario" onClick={limpiarPortal}>Consultar otro radicado</button>
      </div>
    </section>}
    </main>
    <footer className="portal-ciudadano-pie">
      <p><strong>Ventanilla Única de Atención Ciudadana</strong> · Alcaldía Municipal</p>
      <p>Conserva tu número de radicado. La sesión dura 15 minutos y para ingresar nuevamente necesitarás tu PIN.</p>
    </footer>
  </>;
}
