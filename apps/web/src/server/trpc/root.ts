import { createTRPCRouter } from "./trpc";
import { authRouter } from "./routers/auth";
import { healthRouter } from "./routers/health";
import { scoresRouter } from "./routers/scores";
import { coachingRouter } from "./routers/coaching";

export const appRouter = createTRPCRouter({
  auth: authRouter,
  health: healthRouter,
  scores: scoresRouter,
  coaching: coachingRouter,
});

export type AppRouter = typeof appRouter;
