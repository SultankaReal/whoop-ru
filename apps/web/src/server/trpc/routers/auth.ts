import { createTRPCRouter, protectedProcedure } from "../trpc";
import { z } from "zod";

export const authRouter = createTRPCRouter({
  /**
   * Get current user profile — called on app startup to verify auth state
   * and hydrate the user profile.
   */
  me: protectedProcedure.query(async ({ ctx }) => {
    const user = await ctx.prisma.user.findUnique({
      where: { id: ctx.user.id },
      include: { profile: true, subscriptions: { where: { status: "active" } } },
    });

    if (!user) return null;

    const activeSub = user.subscriptions[0];
    return {
      id: user.id,
      email: user.email,
      profile: user.profile,
      tier: activeSub?.tier ?? "free",
      subscriptionExpiresAt: activeSub?.expiresAt,
    };
  }),

  /**
   * Update user profile (age, sex, sport type, timezone).
   * Called from onboarding screen.
   */
  updateProfile: protectedProcedure
    .input(
      z.object({
        age: z.number().int().min(13).max(100).optional(),
        sex: z.enum(["male", "female", "other"]).optional(),
        sportType: z.enum(["runner", "cyclist", "strength", "general"]).optional(),
        timezone: z.string().optional(),
        maxHr: z.number().int().min(100).max(250).optional(),
      })
    )
    .mutation(async ({ ctx, input }) => {
      return ctx.prisma.userProfile.upsert({
        where: { userId: ctx.user.id },
        update: input,
        create: {
          userId: ctx.user.id,
          ...input,
        },
      });
    }),
});
