import { describe, expect, it } from "vitest";
import { crearClaveIdempotencia } from "../../src/servicios/idempotencia";

describe("claves de idempotencia del frontend", () => {
  it("no recicla una clave entre operaciones", () => {
    const primera = crearClaveIdempotencia();
    const segunda = crearClaveIdempotencia();

    expect(primera).toMatch(/^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/i);
    expect(segunda).toMatch(/^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/i);
    expect(segunda).not.toBe(primera);
  });
});
