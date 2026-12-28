import { useEffect, useRef, useState } from "react";
import { solicitarApi, limpiarSesion, confirmarSesion } from "../servicios/api";

// Este hook concentra la comprobación de sesión para todas las pantallas protegidas.
export function usarSesion({ soloRadicacion = false } = {}) {
  const [estadoSesion, setEstadoSesion] = useState({
    verificando: true,
    usuario: null,
    mensajeError: "",
  });

  useEffect(() => {
    let vigente = true;
    confirmarSesion()
      .then((usuario) => {
        if (!vigente) return;
        if (soloRadicacion && usuario.rol === "funcionario") {
          window.location.replace("consultar.html");
          return;
        }
        setEstadoSesion({ verificando: false, usuario, mensajeError: "" });
      })
      .catch((error) => {
        if (!vigente) return;
        setEstadoSesion({
          verificando: false,
          usuario: null,
          mensajeError: error.message,
        });
      });
    return () => {
      vigente = false;
    };
  }, [soloRadicacion]);

  return estadoSesion;
}

export function ProteccionSesion({
  children,
  soloRadicacion = false,
  soloAdministrador = false,
  mensajeAccesoRestringido = "Solo un administrador puede acceder a esta sección.",
}) {
  const { verificando, usuario, mensajeError } = usarSesion({ soloRadicacion });
  if (verificando)
    return (
      <main id="sesion-estado" role="status">
        Verificando sesión…
      </main>
    );
  if (!usuario)
    return (
      <main className="auth-shell">
        <p className="auth-message" data-state="error">
          {mensajeError || "Debes iniciar sesión."}
        </p>
      </main>
    );
  if (soloAdministrador && usuario.rol !== "administrador") {
    return (
      <main className="auth-shell">
        <section className="auth-card">
          <h1>Acceso restringido</h1>
          <p>{mensajeAccesoRestringido}</p>
          <a href="index.html">Volver al sistema</a>
        </section>
      </main>
    );
  }
  return children(usuario);
}

export function EncabezadoAplicacion({ usuario, pantallaActual = "radicar" }) {
  const [menuAbierto, setMenuAbierto] = useState(false);
  const botonMenu = useRef(null);

  useEffect(() => {
    const media = window.matchMedia?.("(max-width: 767px)");
    if (!media) return;
    const cerrarAlCambiarAncho = () => setMenuAbierto(false);
    media.addEventListener("change", cerrarAlCambiarAncho);
    return () => media.removeEventListener("change", cerrarAlCambiarAncho);
  }, []);

  async function cerrarSesion() {
    try {
      await solicitarApi("/api/auth/logout", { method: "POST" });
    } catch (error) {
      // Aunque falle la notificación de cierre, borrar la sesión local impide seguir operando.
      console.error("No se pudo notificar el cierre de sesión:", error);
    } finally {
      limpiarSesion();
      window.location.replace("login.html");
    }
  }

  return (
    <>
      <a className="skip-link" href="#contenido-principal">
        Saltar al contenido principal
      </a>
      <header className="app-header">
        <div className="app-shell-container app-header__inner">
          <div className="app-header__identidad">
            <img
              className="app-header__escudo"
              src={`${import.meta.env.BASE_URL}img/escudo-miranda.png`}
              alt="Escudo del municipio de Miranda"
              width="350"
              height="355"
            />
            <div className="app-header__texto">
              <h1>Alcaldía Municipal</h1>
              <p>Sistema de Gestión Documental y Ventanilla Única</p>
            </div>
          </div>
          <span className="app-session" aria-label={`Sesión activa de ${usuario.nombre}`}>
            Sesión: <strong>{usuario.nombre}</strong>
          </span>
        </div>
      </header>
      <nav
        className="app-nav"
        aria-label="Navegación principal"
        onKeyDown={(evento) => {
          if (evento.key === "Escape" && menuAbierto) {
            evento.preventDefault();
            setMenuAbierto(false);
            botonMenu.current?.focus();
          }
        }}
      >
        <div className="app-shell-container app-nav__inner">
          <button
            ref={botonMenu}
            type="button"
            className="app-nav-toggle"
            aria-expanded={menuAbierto}
            aria-controls="navegacion-enlaces"
            onClick={() => setMenuAbierto((abierto) => !abierto)}
          >
            {menuAbierto ? "Cerrar menú" : "Abrir menú"}
          </button>
          <div
            id="navegacion-enlaces"
            className="app-nav-links"
            data-abierto={menuAbierto}
          >
          {usuario.rol !== "funcionario" && (
            <a
              aria-current={pantallaActual === "radicar" ? "page" : undefined}
              href="index.html"
            >
              Radicar documento
            </a>
          )}
          <a
            aria-current={pantallaActual === "consultar" ? "page" : undefined}
            href="consultar.html"
          >
            Consultar radicados
          </a>
          {usuario.rol === "administrador" && (
            <>
              <a
                aria-current={pantallaActual === "dashboard" ? "page" : undefined}
                href="dashboard.html"
              >
                Dashboard
              </a>
              <a
                aria-current={pantallaActual === "usuarios" ? "page" : undefined}
                href="registro_usuario.html"
              >
                Gestión de usuarios
              </a>
              <a
                aria-current={pantallaActual === "catalogos" ? "page" : undefined}
                href="catalogos.html"
              >
                Gestión de catálogos
              </a>
            </>
          )}
          <button type="button" onClick={cerrarSesion}>
            Cerrar sesión
          </button>
          </div>
        </div>
      </nav>
    </>
  );
}

export function CeldaAdaptable({ etiqueta, children }) {
  return (
    <td role="cell">
      <span className="tarjeta-etiqueta" aria-hidden="true">{etiqueta}</span>
      <div className="tarjeta-valor">
        {children}
      </div>
    </td>
  );
}

export function PiePagina() {
  return (
    <footer className="app-footer">
      Sistema de Ventanilla Única | Alcaldía Municipal
    </footer>
  );
}

export function MensajeEstado({ children, tono = "" }) {
  return (
    <p
      className="auth-message"
      role="status"
      aria-live="polite"
      data-state={tono || undefined}
    >
      {children}
    </p>
  );
}

export function MarcaInstitucional() {
  return (
    <a className="auth-brand" href="login.html" aria-label="Ventanilla Única">
      <span className="auth-brand__mark" aria-hidden="true">
        <img
          src={`${import.meta.env.BASE_URL}img/escudo-miranda.png`}
          alt=""
          width="350"
          height="355"
        />
      </span>
      <span>Ventanilla Única</span>
    </a>
  );
}

// Cordillera y dos ríos del escudo municipal. Es decorativo: no aporta datos.
export function PaisajeInstitucional() {
  return (
    <svg
      className="login-paisaje"
      viewBox="0 0 800 480"
      preserveAspectRatio="none"
      aria-hidden="true"
      focusable="false"
    >
      <g className="login-paisaje__lejos">
        <path d="M0 236L58 196L96 212L168 138L206 160L246 128L322 190L364 164L448 62L492 98L520 84L604 168L648 136L700 92L742 120L800 84V490H0Z" />
        <path
          className="login-paisaje__ladera"
          d="M448 62L492 98L520 84L604 168L560 178L520 152L496 172L462 120ZM246 128L322 190L364 164L330 236L286 196L262 200Z"
        />
      </g>
      <g className="login-paisaje__medio">
        <path d="M0 318L52 276L88 290L164 218L204 246L238 232L326 300L372 268L420 276L500 196L544 226L578 212L672 284L716 250L752 262L800 226V490H0Z" />
        <path
          className="login-paisaje__ladera"
          d="M164 218L204 246L238 232L326 300L268 304L226 272L204 290L180 256ZM500 196L544 226L578 212L672 284L612 292L566 252L542 274L516 238Z"
        />
      </g>
      <path
        className="login-paisaje__cerca"
        d="M0 384C120 346 220 340 340 358C470 378 600 338 800 354V490H0Z"
      />
      <path
        className="login-paisaje__rio"
        d="M322 300C304 324 362 336 330 362C280 400 200 406 166 490H254C264 416 344 400 364 366C384 336 322 324 330 300Z"
      />
      <path
        className="login-paisaje__rio"
        d="M668 284C690 314 634 328 662 358C700 396 622 416 640 490H728C692 418 746 390 692 356C658 330 706 312 676 284Z"
      />
    </svg>
  );
}
