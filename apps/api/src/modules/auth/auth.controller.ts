import { CurrentUser, Public, SignInService } from "@nestjs/authentication";
import { Body, Controller, Get, Headers, HttpCode, Ip, Post } from "@nestjs/common";

import { LimitarSolicitudes } from "../../common/decorators/limitar-solicitudes.decorator.js";
import { recortar } from "./accesos.service.js";
import type { AdministradorActual } from "./administrador-actual.js";
import {
  type CambioContrasena,
  esquemaCambioContrasena,
  esquemaInicioSesion,
  type InicioSesion,
} from "./auth.schemas.js";
import { AuthService } from "./auth.service.js";

/**
 * Sesión del administrador (CU-10, CU-11, CU-12). Todas las rutas exigen sesión
 * (REQ-AUT-1) salvo el inicio de sesión, que es la que la crea.
 */
@Controller("auth")
export class AuthController {
  constructor(
    private readonly auth: AuthService,
    private readonly inicioSesion: SignInService,
  ) {}

  /**
   * Crea la sesión y la deja en una cookie `HttpOnly`: el front nunca ve el token. Primero
   * comprueba que quien llama es una persona, así un bot no gasta intentos de la cuenta, y deja
   * constancia del intento (ver `AuthService.iniciarSesion`).
   */
  @Public()
  @Post("login")
  @LimitarSolicitudes(10, 15)
  @HttpCode(200)
  async iniciarSesion(
    @Body({ schema: esquemaInicioSesion }) datos: InicioSesion,
    @Ip() ip: string,
    @Headers("user-agent") dispositivo: string | undefined,
  ) {
    const administrador = await this.auth.iniciarSesion(datos, {
      ip: recortar(ip, 45) ?? undefined,
      dispositivo: recortar(dispositivo, 200) ?? undefined,
    });
    return { administrador };
  }

  @Post("logout")
  @HttpCode(204)
  async cerrarSesion() {
    await this.inicioSesion.signOut();
  }

  /** Quién tiene la sesión: el front lo usa para saber si debe mandar al inicio de sesión. */
  @Get("yo")
  yo(@CurrentUser() administrador: AdministradorActual) {
    return { administrador };
  }

  /** Los últimos intentos de inicio de sesión sobre esta cuenta, para que vea si alguien probó entrar. */
  @Get("accesos")
  async accesos(@CurrentUser() administrador: AdministradorActual) {
    const accesos = await this.auth.accesosRecientes(administrador.id);
    return {
      accesos: accesos.map(({ id, resultado, ip, dispositivo, fecha }) => ({
        id,
        resultado,
        ip,
        dispositivo,
        fecha,
      })),
    };
  }

  @Post("cambiar-contrasena")
  @HttpCode(204)
  async cambiarContrasena(
    @CurrentUser() administrador: AdministradorActual,
    @Body({ schema: esquemaCambioContrasena }) datos: CambioContrasena,
  ) {
    await this.auth.cambiarContrasena(administrador, datos.contrasenaActual, datos.contrasenaNueva);
  }
}
