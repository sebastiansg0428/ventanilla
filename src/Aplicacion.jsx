import {
  PaginaInicioSesion,
  PaginaRegistroUsuarios,
} from "./paginas/PaginasAutenticacion";
import { PaginaConsultaRadicados } from "./paginas/ConsultaRadicados";
import { PaginaRadicacion } from "./paginas/Radicacion";
import { PaginaGestionCatalogos } from "./paginas/GestionCatalogos";
import { PortalCiudadano } from "./paginas/PortalCiudadano";
import { PaginaDashboardIndicadores } from "./paginas/DashboardIndicadores";

// Se conservan las cuatro URL que ya usa la aplicación y sus enlaces internos.
export default function Aplicacion() {
  const nombreArchivoPagina = window.location.pathname.split("/").pop();
  if (nombreArchivoPagina === "login.html") return <PaginaInicioSesion />;
  if (nombreArchivoPagina === "registro_usuario.html")
    return <PaginaRegistroUsuarios />;
  if (nombreArchivoPagina === "catalogos.html")
    return <PaginaGestionCatalogos />;
  if (nombreArchivoPagina === "dashboard.html")
    return <PaginaDashboardIndicadores />;
  // Basta con que exista el parámetro: `?radicado` abre el portal sin número.
  if (nombreArchivoPagina === "consultar.html" && new URLSearchParams(window.location.search).has("radicado"))
    return <PortalCiudadano />;
  if (nombreArchivoPagina === "consultar.html")
    return <PaginaConsultaRadicados />;
  return <PaginaRadicacion />;
}
