import test from "node:test";
import assert from "node:assert/strict";

import { classifyText } from "../src/checkers/icpSpainChecker.js";

const checker = {
  blockedMatchers: ["captcha", "acceso denegado"],
  closedMatchers: ["en este momento no hay citas disponibles para la reserva sin cl@ve"],
  openMatchers: ["seleccione el día", "seleccione la hora", "elija una cita"]
};

test("classifies the no-Cl@ve result as closed even when Cl@ve appointments are mentioned", () => {
  const result = classifyText(
    "En este momento no hay citas disponibles para la reserva sin cl@ve. " +
      "Sí tienen a su disposición mediante el uso de Cl@ve, citas disponibles para su reserva.",
    checker
  );

  assert.equal(result.status, "closed");
});

test("classifies an appointment selection page as open", () => {
  const result = classifyText("Seleccione el día y después seleccione la hora.", checker);
  assert.equal(result.status, "open");
});

test("classifies an anti-bot page as blocked", () => {
  const result = classifyText("Complete el CAPTCHA para continuar.", checker);
  assert.equal(result.status, "blocked");
});

test("does not treat an unexpected error page as an open appointment", () => {
  const result = classifyText("El servicio no está disponible temporalmente.", checker);
  assert.equal(result.status, "unknown");
});
