import { type DynamicModule, Module } from "@nestjs/common";
import { APP_FILTER, APP_GUARD, NestFactory } from "@nestjs/core";
import type { NestExpressApplication } from "@nestjs/platform-express";
import { ThrottlerModule } from "@nestjs/throttler";
import { migrate, readMigrations } from "@dosinex/recall/migrate";
import { AdminController } from "./admin/admin.controller.js";
import { AdminService } from "./admin/admin.service.js";
import { AuthController } from "./auth/auth.controller.js";
import { AuthService, DoorGuard, OPEN, RateGuard } from "./auth/auth.js";
import { DesktopDoor } from "./auth/desktop-door.js";
import { PasswordDoor } from "./auth/password-door.js";
import { BRAIN, type Brain } from "./brain/brain.js";
import { ClaudeBrain } from "./brain/claude-brain.js";
import { RulesBrain } from "./brain/rules-brain.js";
import { ENV, type Env, loadEnv } from "./config/config.js";
import { CallsController } from "./calls/calls.controller.js";
import { CallsService } from "./calls/calls.service.js";
import { AiAppsController } from "./connect/ai-apps.controller.js";
import { CareerTools } from "./connect/career-tools.js";
import { ConnectController } from "./connect/connect.controller.js";
import { ConnectService } from "./connect/connect.service.js";
import { CuesController } from "./cues/cues.controller.js";
import { CuesService } from "./cues/cues.service.js";
import { CvsController } from "./cv-list/cvs.controller.js";
import { CvsService } from "./cv-list/cvs.service.js";
import { Database } from "./database/database.js";
import { DemoService } from "./demo/demo.service.js";
import { DOSINEX, type DosinexPort, HttpDosinex } from "./dosinex/dosinex.port.js";
import { SharesController } from "./dosinex/shares.controller.js";
import { SharesService } from "./dosinex/shares.service.js";
import { HomeController } from "./home/home.controller.js";
import { HoursController } from "./hours/hours.controller.js";
import { HoursService } from "./hours/hours.service.js";
import { LettersService } from "./letters/letters.service.js";
import { MemoryController, ScriptsController } from "./memory/memory.controller.js";
import { MemoryService } from "./memory/memory.service.js";
import { SortWorker } from "./memory/sort-worker.js";
import { PassesController } from "./passes/passes.controller.js";
import { PassesService } from "./passes/passes.service.js";
import { PracticeController } from "./practice/practice.controller.js";
import { PracticeService } from "./practice/practice.service.js";
import { ProblemFilter } from "./problem.js";
import { Providers } from "./providers.js";
import { SettingsService } from "./settings.js";
import { R2Store, VIDEO_STORE, type VideoStore } from "./videos/store.js";
import { VideosController } from "./videos/videos.controller.js";
import { VideosService } from "./videos/videos.service.js";
import { VoiceController } from "./voice/voice.controller.js";
import { ElevenLabsVoice, VOICE, type Voice } from "./voice/voice.port.js";
import { VoiceService } from "./voice/voice.service.js";

type Overrides = {
  brain?: Brain | undefined;
  dosinex?: DosinexPort | undefined;
  voice?: Voice | undefined;
  videos?: VideoStore | undefined;
};

@Module({})
class AppModule {
  static with(env: Env, db: Database, over: Overrides): DynamicModule {
    const brain =
      over.brain ??
      (env.ANTHROPIC_API_KEY ? ClaudeBrain.withKey(env.ANTHROPIC_API_KEY, env.ANTHROPIC_MODEL) : new RulesBrain());
    return {
      module: AppModule,
      imports: [
        ThrottlerModule.forRoot([
          {
            ttl: 60_000,
            // The endpoints open before sign-in get a sixth of it, by visitor address.
            limit: (ctx) =>
              Reflect.hasMetadata(OPEN, ctx.getHandler()) && Reflect.getMetadata(OPEN, ctx.getHandler()) !== "app"
                ? Math.ceil(env.RATE_LIMIT / 6)
                : // One page asks for several things, and the main pages are fetched ahead.
                  env.RATE_LIMIT * 3,
          },
        ]),
      ],
      controllers: [
        AuthController,
        HomeController,
        MemoryController,
        CvsController,
        ScriptsController,
        SharesController,
        PracticeController,
        CallsController,
        VoiceController,
        VideosController,
        CuesController,
        PassesController,
        HoursController,
        AdminController,
        ConnectController,
        AiAppsController,
      ],
      providers: [
        { provide: ENV, useValue: env },
        { provide: Database, useValue: db },
        { provide: BRAIN, useValue: brain },
        {
          provide: VOICE,
          useValue:
            over.voice ??
            (env.ELEVENLABS_API_KEY
              ? new ElevenLabsVoice(env.ELEVENLABS_API_KEY, env.ELEVENLABS_VOICE_ID, env.ELEVENLABS_API_URL)
              : null),
        },
        { provide: VIDEO_STORE, useValue: over.videos ?? R2Store.from(env) },
        { provide: DOSINEX, useValue: over.dosinex ?? new HttpDosinex(env.DOSINEX_API_URL, env.DOSINEX_SHARED_SECRET) },
        { provide: APP_FILTER, useClass: ProblemFilter },
        { provide: APP_GUARD, useClass: RateGuard },
        { provide: APP_GUARD, useClass: DoorGuard },
        SettingsService,
        LettersService,
        AdminService,
        Providers,
        AuthService,
        PasswordDoor,
        DesktopDoor,
        ConnectService,
        CareerTools,
        SortWorker,
        MemoryService,
        CvsService,
        SharesService,
        CuesService,
        PracticeService,
        CallsService,
        VoiceService,
        VideosService,
        PassesService,
        HoursService,
        DemoService,
      ],
    };
  }
}

export async function createApp(
  source: Record<string, string | undefined>,
  over: Overrides = {},
): Promise<NestExpressApplication> {
  const env = loadEnv(source);
  const db = new Database(env.DATABASE_URL);
  // On a real Postgres the migrations run before the server starts (dist/database/migrate-cli.js).
  if (env.DATABASE_URL.startsWith("pglite:")) await migrate(db.engine, readMigrations());
  const app = await NestFactory.create<NestExpressApplication>(AppModule.with(env, db, over), {
    logger: env.NODE_ENV === "test" ? false : ["error", "warn", "log"],
    bodyParser: false,
  });
  app.useBodyParser("json", { limit: "6mb" });
  app.disable("x-powered-by");
  app.enableShutdownHooks();
  return app;
}
