import "reflect-metadata";
import { createApp } from "./create-app.js";
import { loadEnv } from "./config/config.js";

const app = await createApp(process.env);
await app.listen(loadEnv().PORT, "0.0.0.0");
