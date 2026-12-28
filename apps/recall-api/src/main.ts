import "reflect-metadata";
import { createApp } from "./create-app.js";
import { measure } from "./brain/measure.js";
import { loadEnv } from "./config/config.js";

const app = await createApp(process.env);
const env = loadEnv();
await app.listen(env.PORT, "0.0.0.0");
if (env.MEASURE_AI && env.ANTHROPIC_API_KEY) await measure(env.ANTHROPIC_API_KEY);
