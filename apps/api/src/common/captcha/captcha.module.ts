import { Module } from "@nestjs/common";

import { TurnstileService } from "./turnstile.service.js";

/** La comprobación de que quien llama es una persona (Cloudflare Turnstile). */
@Module({
  providers: [TurnstileService],
  exports: [TurnstileService],
})
export class CaptchaModule {}
