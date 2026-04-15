import { createTRPCRouter, protectedProcedure } from "../trpc";
import { z } from "zod";
import Anthropic from "@anthropic-ai/sdk";

const anthropic = new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY });

export const coachingRouter = createTRPCRouter({
  /**
   * Get today's AI coaching message.
   * Generates via Claude API if not yet created for today.
   * Returns cached message on subsequent calls (1 per user per day).
   */
  today: protectedProcedure.query(async ({ ctx }) => {
    const today = new Date();
    today.setHours(0, 0, 0, 0);

    const existing = await ctx.prisma.coachingMessage.findUnique({
      where: { userId_date: { userId: ctx.user.id, date: today } },
    });

    if (existing) return existing;

    // Get today's scores for context
    const score = await ctx.prisma.dailyScore.findUnique({
      where: { userId_date: { userId: ctx.user.id, date: today } },
    });

    const message = await generateCoachingMessage({
      recovery: score?.recovery ?? null,
      strain: score?.strain ?? null,
      sleep: score?.sleep ?? null,
    });

    const saved = await ctx.prisma.coachingMessage.create({
      data: {
        userId: ctx.user.id,
        date: today,
        message,
        scoreSnapshot: {
          recovery: score?.recovery,
          strain: score?.strain,
          sleep: score?.sleep,
        },
      },
    });

    return saved;
  }),
});

async function generateCoachingMessage(scores: {
  recovery: number | null;
  strain: number | null;
  sleep: number | null;
}): Promise<string> {
  const { recovery, strain, sleep } = scores;

  const prompt = buildCoachingPrompt(recovery, strain, sleep);

  const response = await anthropic.messages.create({
    model: "claude-haiku-4-5-20251001", // Haiku for cost efficiency on high-volume messages
    max_tokens: 120,
    messages: [{ role: "user", content: prompt }],
  });

  const text = response.content[0];
  if (text.type !== "text") return getDefaultMessage(recovery);

  return text.text.trim();
}

function buildCoachingPrompt(
  recovery: number | null,
  strain: number | null,
  sleep: number | null
): string {
  const parts: string[] = [
    "Ты персональный тренер по здоровью. Напиши 1-2 предложения совета на русском языке.",
    "Советы должны быть конкретными, ободряющими и научно обоснованными.",
    "Не используй шаблонные фразы. Не повторяй данные обратно.",
    "",
  ];

  if (recovery !== null) parts.push(`Recovery Score: ${Math.round(recovery)}/100`);
  if (sleep !== null) parts.push(`Sleep Score: ${Math.round(sleep)}/100`);
  if (strain !== null) parts.push(`Strain Score: ${strain.toFixed(1)}/21`);

  if (recovery === null && sleep === null) {
    parts.push("Данных пока нет. Дай совет по восстановлению IT-специалистам.");
  }

  return parts.join("\n");
}

function getDefaultMessage(recovery: number | null): string {
  if (!recovery) return "Синхронизируйте Apple Health, чтобы получить персональные рекомендации.";
  if (recovery >= 67) return "Отличное восстановление! Хороший день для интенсивной тренировки.";
  if (recovery >= 34) return "Умеренное восстановление. Рассмотрите лёгкую нагрузку сегодня.";
  return "Организм устал. Приоритет — качественный сон и активный отдых.";
}
