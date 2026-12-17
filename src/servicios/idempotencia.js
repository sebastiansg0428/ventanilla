const clavesEmitidas = new Set();

function generarUuidV4() {
  if (globalThis.crypto?.randomUUID) return globalThis.crypto.randomUUID();
  if (!globalThis.crypto?.getRandomValues) {
    throw new Error("El navegador no dispone de un generador seguro para la clave de idempotencia.");
  }
  const valores = globalThis.crypto.getRandomValues(new Uint8Array(16));
  valores[6] = (valores[6] & 0x0f) | 0x40;
  valores[8] = (valores[8] & 0x3f) | 0x80;
  const hexadecimal = Array.from(valores, valor => valor.toString(16).padStart(2, "0")).join("");
  return `${hexadecimal.slice(0, 8)}-${hexadecimal.slice(8, 12)}-${hexadecimal.slice(12, 16)}-${hexadecimal.slice(16, 20)}-${hexadecimal.slice(20)}`;
}

export function crearClaveIdempotencia() {
  let clave;
  do {
    clave = generarUuidV4();
  } while (clavesEmitidas.has(clave));
  clavesEmitidas.add(clave);
  return clave;
}
