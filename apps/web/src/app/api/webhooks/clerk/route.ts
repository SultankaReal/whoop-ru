import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@whoop-ru/db";
import { headers } from "next/headers";
import { Webhook } from "svix";

/**
 * Clerk Webhook — syncs Clerk user events to our DB.
 * Events: user.created, user.updated, user.deleted
 *
 * Configure in Clerk Dashboard → Webhooks with endpoint:
 * https://yourdomain.com/api/webhooks/clerk
 */
export async function POST(req: NextRequest) {
  const WEBHOOK_SECRET = process.env.CLERK_WEBHOOK_SECRET;
  if (!WEBHOOK_SECRET) {
    return NextResponse.json({ error: "Webhook secret not configured" }, { status: 500 });
  }

  const headersList = headers();
  const svixId = headersList.get("svix-id");
  const svixTimestamp = headersList.get("svix-timestamp");
  const svixSignature = headersList.get("svix-signature");

  if (!svixId || !svixTimestamp || !svixSignature) {
    return NextResponse.json({ error: "Missing svix headers" }, { status: 400 });
  }

  const body = await req.text();
  const wh = new Webhook(WEBHOOK_SECRET);

  let event: { type: string; data: ClerkUser };
  try {
    event = wh.verify(body, {
      "svix-id": svixId,
      "svix-timestamp": svixTimestamp,
      "svix-signature": svixSignature,
    }) as typeof event;
  } catch (err) {
    console.error("[clerk-webhook] Signature verification failed:", err);
    return NextResponse.json({ error: "Invalid signature" }, { status: 400 });
  }

  const { type, data } = event;
  const clerkId = data.id;
  const email = data.email_addresses?.[0]?.email_address;

  switch (type) {
    case "user.created": {
      if (!email) break;
      await prisma.user.upsert({
        where: { clerkId },
        update: { email },
        create: {
          email,
          clerkId,
          // Apple Sign In external ID
          appleUserId: data.external_accounts?.find((a) => a.provider === "apple")?.external_id,
          profile: { create: { timezone: "Europe/Moscow" } },
          subscriptions: { create: { tier: "free", platform: "ios" } },
        },
      });
      break;
    }

    case "user.updated": {
      if (!email) break;
      await prisma.user.updateMany({
        where: { clerkId },
        data: { email },
      });
      break;
    }

    case "user.deleted": {
      await prisma.user.deleteMany({ where: { clerkId } });
      break;
    }
  }

  return NextResponse.json({ ok: true });
}

interface ClerkUser {
  id: string;
  email_addresses?: { email_address: string }[];
  external_accounts?: { provider: string; external_id: string }[];
}
