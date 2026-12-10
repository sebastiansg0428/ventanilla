import { cargarJsPdf } from './cargar-jspdf.js';

const ANCHO_ETIQUETA = 100;
const ALTO_ETIQUETA = 150;
const MARGEN_HORIZONTAL = 6;
const ANCHO_UTIL = ANCHO_ETIQUETA - (MARGEN_HORIZONTAL * 2);
const TAMANO_QR = 18;
const MARGEN_QR = 4;
const ANCHO_ESCUDO = 9;
const TAMANO_TITULO = 7.5;
const TAMANO_SUBTITULO = 4.8;
const Y_LINEA_CABECERA = 18;
const LIMITE_CONTENIDO = 137;
const ALTURA_LINEA = 4.4;

// QR byte-mode version 5-L: alcanza para la URL pública del radicado y evita
// depender de un CDN o de una librería externa al generar el comprobante.
// Esta versión usa un único bloque de datos de 108 codewords y 26 codewords
// de corrección; respetar esa tabla es necesario para que el QR sea legible.
const QR_VERSION = 5;
const QR_TAMANO = 17 + (QR_VERSION * 4);
const QR_DATOS_POR_BLOQUE = 108;
const QR_ECC_POR_BLOQUE = 26;
const QR_EXP = new Uint8Array(512);
const QR_LOG = new Uint8Array(256);
let qrValor = 1;
for (let indice = 0; indice < 255; indice += 1) {
  QR_EXP[indice] = qrValor;
  QR_LOG[qrValor] = indice;
  qrValor <<= 1;
  if (qrValor & 0x100) qrValor ^= 0x11d;
}
for (let indice = 255; indice < QR_EXP.length; indice += 1) QR_EXP[indice] = QR_EXP[indice - 255];

function qrMultiplicar(a, b) {
  return a === 0 || b === 0 ? 0 : QR_EXP[QR_LOG[a] + QR_LOG[b]];
}

function qrGenerador(ecc) {
  let polinomio = [1];
  for (let indice = 0; indice < ecc; indice += 1) {
    const siguiente = Array(polinomio.length + 1).fill(0);
    polinomio.forEach((valor, posicion) => {
      siguiente[posicion] ^= valor;
      siguiente[posicion + 1] ^= qrMultiplicar(valor, QR_EXP[indice]);
    });
    polinomio = siguiente;
  }
  return polinomio;
}

function qrCorreccion(datos, ecc) {
  const generador = qrGenerador(ecc);
  const resto = Array(ecc).fill(0);
  for (const byte of datos) {
    const factor = byte ^ resto[0];
    resto.shift();
    resto.push(0);
    for (let indice = 0; indice < ecc; indice += 1) {
      resto[indice] ^= qrMultiplicar(generador[indice + 1], factor);
    }
  }
  return resto;
}

function qrBch(valor, polinomio) {
  let resultado = valor;
  const grado = (numero) => numero.toString(2).length - 1;
  while (grado(resultado) >= grado(polinomio)) {
    resultado ^= polinomio << (grado(resultado) - grado(polinomio));
  }
  return resultado;
}

export function crearMatrizQr(texto) {
  const bytes = new TextEncoder().encode(texto);
  if (bytes.length > 96) throw new Error('La URL pública es demasiado larga para el QR del comprobante.');
  const bits = [0, 1, 0, 0];
  for (let indice = 7; indice >= 0; indice -= 1) bits.push((bytes.length >> indice) & 1);
  bytes.forEach((byte) => {
    for (let indice = 7; indice >= 0; indice -= 1) bits.push((byte >> indice) & 1);
  });
  for (let indice = 0; indice < 4 && bits.length < QR_DATOS_POR_BLOQUE * 16; indice += 1) bits.push(0);
  while (bits.length % 8) bits.push(0);
  const datos = [];
  for (let indice = 0; indice < bits.length; indice += 8) {
    datos.push(bits.slice(indice, indice + 8).reduce((total, bit) => (total << 1) | bit, 0));
  }
  const rellenos = [0xec, 0x11];
  let relleno = 0;
  while (datos.length < QR_DATOS_POR_BLOQUE) datos.push(rellenos[relleno++ % 2]);
  const bloques = [datos];
  const codewords = [];
  for (let indice = 0; indice < QR_DATOS_POR_BLOQUE; indice += 1) blocksPush(codewords, bloques, indice);
  const correcciones = bloques.map((bloque) => qrCorreccion(bloque, QR_ECC_POR_BLOQUE));
  for (let indice = 0; indice < QR_ECC_POR_BLOQUE; indice += 1) blocksPush(codewords, correcciones, indice);

  const matriz = Array.from({ length: QR_TAMANO }, () => Array(QR_TAMANO).fill(null));
  const poner = (fila, columna, valor) => {
    if (fila >= 0 && fila < QR_TAMANO && columna >= 0 && columna < QR_TAMANO) matriz[fila][columna] = Boolean(valor);
  };
  const finder = (fila, columna) => {
    for (let y = -1; y <= 7; y += 1) for (let x = -1; x <= 7; x += 1) {
      const dentro = y >= 0 && y <= 6 && x >= 0 && x <= 6;
      const oscuro = dentro && (y === 0 || y === 6 || x === 0 || x === 6 || (y >= 2 && y <= 4 && x >= 2 && x <= 4));
      poner(fila + y, columna + x, oscuro);
    }
  };
  finder(0, 0); finder(QR_TAMANO - 7, 0); finder(0, QR_TAMANO - 7);
  for (let indice = 8; indice < QR_TAMANO - 8; indice += 1) {
    if (matriz[6][indice] === null) poner(6, indice, indice % 2 === 0);
    if (matriz[indice][6] === null) poner(indice, 6, indice % 2 === 0);
  }
  const centro = 30;
  for (let y = centro - 2; y <= centro + 2; y += 1) for (let x = centro - 2; x <= centro + 2; x += 1) {
    if (matriz[y][x] === null) poner(y, x, Math.max(Math.abs(y - centro), Math.abs(x - centro)) !== 1);
  }
  // Nivel L y máscara 0. El formato se escribe en las dos copias exigidas
  // por el estándar para que el lector pueda recuperar la configuración aun
  // si una zona del código queda parcialmente deteriorada.
  const formatoDatos = (1 << 3) | 0;
  const formatoCompleto = ((formatoDatos << 10) | qrBch(formatoDatos << 10, 0x537)) ^ 0x5412;
  for (let indice = 0; indice < 15; indice += 1) {
    const oscuro = ((formatoCompleto >> indice) & 1) === 1;
    if (indice < 6) poner(indice, 8, oscuro);
    else if (indice < 8) poner(indice + 1, 8, oscuro);
    else poner(QR_TAMANO - 15 + indice, 8, oscuro);
    if (indice < 8) poner(8, QR_TAMANO - indice - 1, oscuro);
    else if (indice < 9) poner(8, 15 - indice, oscuro);
    else poner(8, 15 - indice - 1, oscuro);
  }
  poner(QR_TAMANO - 8, 8, true);
  let bit = 0;
  let fila = QR_TAMANO - 1;
  let direccion = -1;
  for (let columna = QR_TAMANO - 1; columna > 0; columna -= 2) {
    if (columna === 6) columna -= 1;
    while (fila >= 0 && fila < QR_TAMANO) {
      for (let desplazamiento = 0; desplazamiento < 2; desplazamiento += 1) {
        const actual = columna - desplazamiento;
        if (matriz[fila][actual] === null) {
          const valor = bit < codewords.length * 8 ? ((codewords[Math.floor(bit / 8)] >> (7 - (bit % 8))) & 1) === 1 : false;
          matriz[fila][actual] = ((fila + actual) % 2 === 0) ? !valor : valor;
          bit += 1;
        }
      }
      fila += direccion;
    }
    fila -= direccion;
    direccion = -direccion;
  }
  // La versión 5 puede conservar algunos bits de relleno al final del área
  // de datos. Esos módulos forman parte del QR y deben quedar explícitamente
  // claros, no permanecer como valores indefinidos.
  matriz.forEach((fila) => fila.forEach((modulo, columna) => {
    if (modulo === null) fila[columna] = false;
  }));
  const modulosOscuros = matriz.reduce(
    (total, fila) => total + fila.filter(Boolean).length,
    0,
  );
  if (modulosOscuros / (QR_TAMANO * QR_TAMANO) < 0.25) {
    throw new Error('La matriz QR quedó incompleta y no es segura para escanear.');
  }
  return matriz;
}

function blocksPush(destino, bloques, indice) {
  for (const bloque of bloques) destino.push(bloque[indice]);
}

function dibujarQrVectorial(documentoPdf, texto, x, y, tamano) {
  const matriz = crearMatrizQr(texto);
  const unidades = QR_TAMANO + MARGEN_QR * 2;
  const tamanoModulo = tamano / unidades;

  // Se dibuja un fondo blanco y una zona silenciosa para facilitar el escaneo.
  documentoPdf.setFillColor(255, 255, 255);
  documentoPdf.rect(x, y, tamano, tamano, 'F');
  documentoPdf.setFillColor(0, 0, 0);
  // Dibujar tramos horizontales continuos evita líneas visuales entre
  // módulos contiguos cuando el PDF se rasteriza en el visor.
  matriz.forEach((fila, filaIndice) => {
    let inicioTramo = null;
    fila.forEach((oscuro, columnaIndice) => {
      if (oscuro && inicioTramo === null) inicioTramo = columnaIndice;
      const esFinTramo = inicioTramo !== null && (!oscuro || columnaIndice === fila.length - 1);
      if (!esFinTramo) return;
      const finTramo = oscuro && columnaIndice === fila.length - 1 ? columnaIndice + 1 : columnaIndice;
      documentoPdf.rect(
        x + ((inicioTramo + MARGEN_QR) * tamanoModulo),
        y + ((filaIndice + MARGEN_QR) * tamanoModulo),
        (finTramo - inicioTramo) * tamanoModulo,
        tamanoModulo,
        'F',
      );
      inicioTramo = null;
    });
  });
}

export async function crearPdfComprobante(datos) {
  const JsPdf = await cargarJsPdf();

  const documentoPdf = new JsPdf({
    unit: 'mm',
    format: [ANCHO_ETIQUETA, ALTO_ETIQUETA],
    orientation: 'portrait',
    compress: true,
  });
  const respuestaEscudo = await fetch(`${import.meta.env.BASE_URL}img/escudo-miranda.png`);
  if (!respuestaEscudo.ok) throw new Error(`No se pudo cargar el escudo institucional (HTTP ${respuestaEscudo.status}).`);
  const escudo = new Uint8Array(await respuestaEscudo.arrayBuffer());
  const dimensiones = documentoPdf.getImageProperties(escudo);

  const dibujarCabecera = (continuacion = false) => {
    const altoEscudo = ANCHO_ESCUDO * dimensiones.height / dimensiones.width;
    documentoPdf.addImage(escudo, 'PNG', MARGEN_HORIZONTAL, 5, ANCHO_ESCUDO, altoEscudo, 'escudo-miranda');
    documentoPdf.setTextColor(0, 0, 0);
    documentoPdf.setFont('helvetica', 'bold');
    documentoPdf.setFontSize(TAMANO_TITULO);
    documentoPdf.text('ALCALDÍA MUNICIPAL', 18, 10);
    documentoPdf.setFont('helvetica', 'normal');
    documentoPdf.setFontSize(TAMANO_SUBTITULO);
    documentoPdf.text('Sistema de Ventanilla Única', 18, 13.2);
    documentoPdf.line(MARGEN_HORIZONTAL, Y_LINEA_CABECERA, ANCHO_ETIQUETA - MARGEN_HORIZONTAL, Y_LINEA_CABECERA);
    if (continuacion) {
      documentoPdf.setFontSize(6.2);
      documentoPdf.text(`Comprobante ${datos.numero_radicado || ''} - continuación`, MARGEN_HORIZONTAL, 23);
    }
  };

  dibujarCabecera();
  const portalDisponible = datos.tipo_comunicacion === 'Externa' && datos.portal_url && datos.portal_pin;
  const tieneRespuesta = Boolean(datos.numero_radicado_respuesta);
  const altoFichaRadicado = portalDisponible
    ? (tieneRespuesta ? 44 : 36)
    : (tieneRespuesta ? 36 : 24);
  documentoPdf.setFillColor(245, 245, 245);
  documentoPdf.rect(MARGEN_HORIZONTAL, 24, ANCHO_UTIL, altoFichaRadicado, 'F');
  documentoPdf.setTextColor(0, 0, 0);
  documentoPdf.setFont('helvetica', 'bold');
  documentoPdf.setFontSize(6.6);
  documentoPdf.text('NÚMERO DE RADICADO', MARGEN_HORIZONTAL + 2, 30);
  documentoPdf.setFontSize(9.5);
  documentoPdf.text(String(datos.numero_radicado || ''), MARGEN_HORIZONTAL + 2, 38);
  documentoPdf.setFont('helvetica', 'normal');
  let coordenadaFicha = 45;
  if (tieneRespuesta) {
    documentoPdf.setFont('helvetica', 'bold');
    documentoPdf.setFontSize(5.8);
    documentoPdf.text('RADICADO DE RESPUESTA', MARGEN_HORIZONTAL + 2, coordenadaFicha);
    documentoPdf.setFont('helvetica', 'normal');
    documentoPdf.setFontSize(7);
    documentoPdf.text(String(datos.numero_radicado_respuesta), MARGEN_HORIZONTAL + 2, coordenadaFicha + 5);
    coordenadaFicha += 11;
  }
  documentoPdf.setFontSize(5.8);
  documentoPdf.text(`Fecha y hora: ${datos.fecha_hora || ''}`, MARGEN_HORIZONTAL + 2, coordenadaFicha);

  let coordenadaY = portalDisponible ? (tieneRespuesta ? 72 : 64) : (tieneRespuesta ? 66 : 55);
  if (portalDisponible) {
    const qrX = 70;
    const qrCentroX = qrX + (TAMANO_QR / 2);
    dibujarQrVectorial(documentoPdf, datos.portal_url, qrX, 28, TAMANO_QR);
    documentoPdf.setFont('helvetica', 'normal');
    documentoPdf.setFontSize(5.2);
    documentoPdf.text('Consulta ciudadana', qrCentroX, 50, { align: 'center' });
    documentoPdf.setFont('helvetica', 'bold');
    documentoPdf.setFontSize(5.8);
    documentoPdf.text(`PIN de consulta: ${datos.portal_pin}`, qrCentroX, 55, { align: 'center' });
    coordenadaY = tieneRespuesta ? 72 : 64;
  }
  const iniciarPagina = () => {
    documentoPdf.addPage([ANCHO_ETIQUETA, ALTO_ETIQUETA], 'portrait');
    dibujarCabecera(true);
    coordenadaY = 31;
  };
  const asegurarEspacio = (altoNecesario = ALTURA_LINEA) => {
    if (coordenadaY + altoNecesario > LIMITE_CONTENIDO) iniciarPagina();
  };
  const escribir = (texto, opciones = {}) => {
    const { x = MARGEN_HORIZONTAL, ancho = ANCHO_UTIL, tamano = 6.8, interlineado = ALTURA_LINEA } = opciones;
    documentoPdf.setFontSize(tamano);
    for (const linea of documentoPdf.splitTextToSize(String(texto), ancho)) {
      asegurarEspacio(interlineado);
      documentoPdf.text(linea, x, coordenadaY);
      coordenadaY += interlineado;
    }
  };

  const escribirCampo = (etiqueta, valor, opciones = {}) => {
    const {
      x = MARGEN_HORIZONTAL,
      ancho = ANCHO_UTIL,
      tamano = 6.8,
      interlineado = ALTURA_LINEA,
      valorDebajo = false,
    } = opciones;
    const textoEtiqueta = `${etiqueta}:`;
    const textoValor = String(valor ?? '');
    documentoPdf.setFontSize(tamano);
    documentoPdf.setFont('helvetica', 'bold');

    if (valorDebajo) {
      asegurarEspacio(interlineado);
      documentoPdf.text(textoEtiqueta, x, coordenadaY);
      coordenadaY += interlineado;
      documentoPdf.setFont('helvetica', 'normal');
      for (const linea of documentoPdf.splitTextToSize(textoValor, ancho)) {
        asegurarEspacio(interlineado);
        documentoPdf.text(linea, x, coordenadaY);
        coordenadaY += interlineado;
      }
      return;
    }

    const anchoEtiqueta = documentoPdf.getTextWidth(textoEtiqueta);
    const separacion = 1.2;
    const anchoPrimeraLinea = Math.max(20, ancho - anchoEtiqueta - separacion);
    const lineasValor = documentoPdf.splitTextToSize(textoValor, anchoPrimeraLinea);
    asegurarEspacio(interlineado);
    documentoPdf.text(textoEtiqueta, x, coordenadaY);
    documentoPdf.setFont('helvetica', 'normal');
    documentoPdf.text(lineasValor.shift() || '', x + anchoEtiqueta + separacion, coordenadaY);
    coordenadaY += interlineado;
    const xContinuacion = x + anchoEtiqueta + separacion;
    for (const linea of lineasValor) {
      asegurarEspacio(interlineado);
      documentoPdf.text(linea, xContinuacion, coordenadaY);
      coordenadaY += interlineado;
    }
  };

  documentoPdf.setFont('helvetica', 'bold');
  documentoPdf.setFontSize(8);
  documentoPdf.text('DETALLES DEL TRÁMITE', MARGEN_HORIZONTAL, coordenadaY);
  coordenadaY += 6;
  documentoPdf.setFont('helvetica', 'normal');

  if (datos.requiere_respuesta === false || datos.requiere_respuesta === 0) {
    documentoPdf.setFont('helvetica', 'bold');
    escribir('No requiere respuesta');
    documentoPdf.setFont('helvetica', 'normal');
  }

  const camposDetalle = [
    ['Tipo de comunicación', datos.tipo_comunicacion || 'No especificado'],
    ...(datos.tipo_comunicacion === 'Interna'
      ? [['Dependencia remitente', datos.dependencia_remitente || 'No registrada']]
      : datos.tipo_comunicacion === 'Externa' ? [
        ['Tipo de persona', datos.remitente_tipo_persona === 'juridica' ? 'Jurídica' : datos.remitente_tipo_persona === 'natural' ? 'Natural' : 'No registrado'],
        ['Entidad / razón social', datos.remitente_entidad || 'No registrada'],
        ['NIT', datos.remitente_nit || 'No registrado'],
        ['Correo', datos.remitente_email || 'No registrado'],
      ] : []),
    ['Tipo de trámite', datos.tipo_tramite || 'No registrado'],
    ['Número de folios', datos.numero_folios || '1'],
    ['Dependencia destino', datos.dependencia_destino || 'No registrada'],
    ['Funcionario / quién recibe', datos.usuario_recibe || 'No registrado'],
    ['Remitente', `${datos.remitente_nombre || 'No registrado'} (${datos.remitente_documento || 'N/A'})`],
  ];
  const interlineadoDetalle = ALTURA_LINEA;
  camposDetalle.forEach(([etiqueta, valor]) => escribirCampo(etiqueta, valor, {
    interlineado: interlineadoDetalle,
  }));
  coordenadaY += 2;
  escribirCampo('Asunto del trámite', datos.asunto_documento || 'Sin asunto registrado', {
    tamano: 7.2,
    interlineado: interlineadoDetalle,
    valorDebajo: true,
  });

  for (let numeroPagina = 1; numeroPagina <= documentoPdf.getNumberOfPages(); numeroPagina += 1) {
    documentoPdf.setPage(numeroPagina);
    documentoPdf.setFont('helvetica', 'normal');
    documentoPdf.setFontSize(5.2);
    documentoPdf.setTextColor(55, 55, 55);
    documentoPdf.line(MARGEN_HORIZONTAL, 141, ANCHO_ETIQUETA - MARGEN_HORIZONTAL, 141);
    documentoPdf.text('Conserve este número de radicado para seguimiento.', ANCHO_ETIQUETA / 2, 146, { align: 'center' });
  }
  return documentoPdf;
}
