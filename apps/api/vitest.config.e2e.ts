import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    globals: true,
    root: "./",
    include: ["test/**/*.e2e-spec.ts"],
    env: {
      NODE_ENV: "test",
      ALMACENAMIENTO_RUTA: "./.tmp/almacenamiento-pruebas",
      LIMITE_SOLICITUDES: "apagado",
      // Las pruebas no usan las claves reales de tu .env: ni el captcha ni el correo.
      TURNSTILE_SECRET: "",
      SMTP_URL: "",
      CORREO_PEDIDOS: "",
      CORREO_REMITENTE: "",
      DATABASE_URL: "postgres://omshato:omshato@localhost:5432/omshato_test",
    },
  },
});
