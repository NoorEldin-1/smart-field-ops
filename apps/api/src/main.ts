import "reflect-metadata";
import { NestFactory } from "@nestjs/core";
import type { NestExpressApplication } from "@nestjs/platform-express";
import { AppModule } from "./app.module";
import { UPLOAD_DIR } from "./common/uploads";
import { RedactingLogger } from "./common/logger";

async function bootstrap() {
  const app = await NestFactory.create<NestExpressApplication>(AppModule, { logger: new RedactingLogger() });
  app.enableCors({ origin: (process.env.WEB_ORIGIN ?? "http://localhost:3000").split(",") });
  app.set("trust proxy", 1);
  app.useStaticAssets(UPLOAD_DIR, { prefix: "/uploads/", maxAge: "7d" });
  app.enableShutdownHooks();
  const port = Number(process.env.PORT ?? 4000);
  await app.listen(port);
  console.log(`api on :${port}`);
}
bootstrap();
