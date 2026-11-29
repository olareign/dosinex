import "reflect-metadata";
import { NestFactory } from "@nestjs/core";
import type { Express } from "express";
import { AppModule } from "./app.module.js";
import { AppConfig } from "./config/app-config.js";

async function bootstrap() {
  const app = await NestFactory.create(AppModule, { rawBody: true });
  const { env } = app.get(AppConfig);

  const http = app.getHttpAdapter().getInstance() as Express;
  http.disable("x-powered-by");
  // Behind Render's proxy: trust its one hop so rate limits see the caller's address.
  if (env.NODE_ENV === "production") http.set("trust proxy", 1);
  // The web app, with and without "www": the browser talks to the API directly only to send and play media.
  const www = new URL(env.WEB_ORIGIN);
  const origins = [
    www.origin,
    `${www.protocol}//${www.hostname.startsWith("www.") ? www.hostname.slice(4) : `www.${www.hostname}`}${www.port ? `:${www.port}` : ""}`,
  ];
  app.enableCors({ origin: origins, credentials: true, exposedHeaders: ["Content-Range", "Accept-Ranges"] });

  app.enableShutdownHooks();
  await app.listen(env.PORT, "0.0.0.0");
}
await bootstrap();
