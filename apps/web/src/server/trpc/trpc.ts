import { initTRPC, TRPCError } from "@trpc/server";
import { auth } from "@clerk/nextjs/server";
import superjson from "superjson";
import { ZodError } from "zod";
import { prisma } from "@whoop-ru/db";

/**
 * tRPC context — passed to every procedure.
 * Provides user auth info and DB client.
 */
export async function createTRPCContext(opts: { headers: Headers }) {
  const { userId } = auth();

  return {
    userId,
    prisma,
    headers: opts.headers,
  };
}

export type TRPCContext = Awaited<ReturnType<typeof createTRPCContext>>;

const t = initTRPC.context<TRPCContext>().create({
  transformer: superjson,
  errorFormatter({ shape, error }) {
    return {
      ...shape,
      data: {
        ...shape.data,
        zodError:
          error.cause instanceof ZodError ? error.cause.flatten() : null,
      },
    };
  },
});

export const createTRPCRouter = t.router;
export const publicProcedure = t.procedure;

/**
 * Protected procedure — requires authenticated Clerk user.
 * Maps Clerk user ID to our DB user, creating if not exists.
 */
export const protectedProcedure = t.procedure.use(async ({ ctx, next }) => {
  if (!ctx.userId) {
    throw new TRPCError({ code: "UNAUTHORIZED" });
  }

  // Get or create user record in our DB
  let user = await ctx.prisma.user.findUnique({
    where: { clerkId: ctx.userId },
  });

  if (!user) {
    // Clerk webhook should create the user, but this is a safety fallback
    throw new TRPCError({
      code: "NOT_FOUND",
      message: "User not found. Please complete registration.",
    });
  }

  return next({ ctx: { ...ctx, user } });
});
