const API_LOCAL = 'http://localhost:3000';
const API_TUNNEL = 'https://6fldsq9w-3000.use2.devtunnels.ms';
const HOST_FRONTEND_TUNNEL = '6fldsq9w-5173.use2.devtunnels.ms';
const CLAVE_SESION = 'ventanilla.sesion';

export function resolverBaseApi(apiConfigurada = import.meta.env.VITE_API_URL,
  hostname = globalThis.location?.hostname) {
  const configurada = typeof apiConfigurada === 'string' ? apiConfigurada.trim() : '';
  if (configurada) return configurada.replace(/\/+$/, '');
  if (hostname === 'localhost' || hostname === '127.0.0.1') return API_LOCAL;
  if (hostname === HOST_FRONTEND_TUNNEL ||
      /^[^.]+-5173\.use2\.devtunnels\.ms$/.test(hostname || '')) {
    return hostname === HOST_FRONTEND_TUNNEL
      ? API_TUNNEL
      : `https://${hostname.replace(/-5173(?=\.use2\.devtunnels\.ms$)/, '-3000')}`;
  }
  return API_LOCAL;
}

const URL_BASE_API = resolverBaseApi();

export function obtenerSesion() {
  try {
    const valorGuardado = sessionStorage.getItem(CLAVE_SESION);
    if (!valorGuardado) return null;
    const sesion = JSON.parse(valorGuardado);
    return sesion?.token && sesion?.usuario ? sesion : null;
  } catch {
    sessionStorage.removeItem(CLAVE_SESION);
    return null;
  }
}

export function guardarSesion(token, usuario) {
  if (!token || !usuario || typeof usuario !== 'object') {
    throw new Error('El servidor no devolvió una sesión válida.');
  }
  sessionStorage.setItem(CLAVE_SESION, JSON.stringify({ token, usuario }));
}

export function limpiarSesion() {
  sessionStorage.removeItem(CLAVE_SESION);
}

// Centralizar las peticiones mantiene un solo lugar para adjuntar el token y tratar errores.
export async function solicitarApi(ruta, opciones = {}) {
  const { requiereSesion = true, ...opcionesSolicitud } = opciones;
  const direccionSolicitud = new URL(ruta, URL_BASE_API);
  if (direccionSolicitud.origin !== URL_BASE_API) throw new Error('La solicitud no pertenece al servidor de la aplicación.');

  const encabezados = new Headers(opcionesSolicitud.headers);
  if (requiereSesion) {
    const sesion = obtenerSesion();
    if (!sesion) {
      window.location.replace('login.html');
      throw new Error('Inicia sesión para continuar.');
    }
    encabezados.set('Authorization', `Bearer ${sesion.token}`);
  }

  let respuesta;
  try {
    respuesta = await fetch(direccionSolicitud, { ...opcionesSolicitud, headers: encabezados });
  } catch (error) {
    const fallo = new Error(`No se pudo conectar con el servidor. ${error.message}`);
    fallo.resultadoIncierto = true;
    throw fallo;
  }

  if (respuesta.status === 401 && requiereSesion) {
    limpiarSesion();
    window.location.replace('login.html');
  }
  const tipoContenido = respuesta.headers.get('content-type') || '';
  let resultado;
  try {
    resultado = tipoContenido.includes('application/json') ? await respuesta.clone().json() : null;
  } catch (error) {
    const fallo = new Error(`No se pudo interpretar la confirmación del servidor. ${error.message}`);
    fallo.resultadoIncierto = true;
    throw fallo;
  }
  if (!respuesta.ok || resultado?.success === false) {
    const error = new Error(resultado?.message || `El servidor rechazó la solicitud (HTTP ${respuesta.status}).`);
    error.status = respuesta.status;
    throw error;
  }
  return respuesta;
}

export async function confirmarSesion() {
  const respuesta = await solicitarApi('/api/auth/me');
  const resultado = await respuesta.json();
  const sesionActual = obtenerSesion();
  guardarSesion(sesionActual.token, resultado.usuario);
  return resultado.usuario;
}
