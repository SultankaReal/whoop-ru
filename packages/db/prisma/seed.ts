import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();

async function main() {
  console.log("🌱 Seeding database...");

  // Create a demo user for local development
  const user = await prisma.user.upsert({
    where: { email: "demo@whoopru.dev" },
    update: {},
    create: {
      email: "demo@whoopru.dev",
      clerkId: "demo_clerk_id",
      profile: {
        create: {
          age: 32,
          sex: "male",
          sportType: "runner",
          timezone: "Europe/Moscow",
          maxHr: 185,
        },
      },
      subscriptions: {
        create: {
          tier: "pro",
          platform: "ios",
          storeProductId: "com.whoopru.pro.monthly",
          status: "active",
        },
      },
    },
    include: { profile: true, subscriptions: true },
  });

  console.log(`✅ Created demo user: ${user.email}`);

  // Seed 35 days of sample HRV/RHR data for baseline computation
  const now = new Date();
  const samples = [];

  for (let i = 34; i >= 0; i--) {
    const date = new Date(now);
    date.setDate(date.getDate() - i);
    date.setHours(6, 30, 0, 0);

    // Simulate realistic HRV variation (45–65 ms range)
    const hrv = 50 + Math.sin(i * 0.3) * 8 + (Math.random() - 0.5) * 6;
    // Simulate RHR variation (58–70 bpm range)
    const rhr = 63 + Math.cos(i * 0.2) * 4 + (Math.random() - 0.5) * 3;

    samples.push(
      { userId: user.id, type: "hrv", value: Math.round(hrv * 10) / 10, unit: "ms", source: "apple_watch", recordedAt: date },
      { userId: user.id, type: "rhr", value: Math.round(rhr), unit: "bpm", source: "apple_watch", recordedAt: date }
    );
  }

  await prisma.healthSample.createMany({ data: samples, skipDuplicates: true });
  console.log(`✅ Created ${samples.length} sample health records`);

  // Seed baselines
  await prisma.userBaseline.upsert({
    where: { userId_metricType: { userId: user.id, metricType: "hrv" } },
    update: {},
    create: { userId: user.id, metricType: "hrv", p25: 44, p50: 52, p75: 60, sampleCount: 35 },
  });

  await prisma.userBaseline.upsert({
    where: { userId_metricType: { userId: user.id, metricType: "rhr" } },
    update: {},
    create: { userId: user.id, metricType: "rhr", p25: 59, p50: 63, p75: 67, sampleCount: 35 },
  });

  console.log("✅ Seeded baselines");
  console.log("🎉 Seed complete");
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
