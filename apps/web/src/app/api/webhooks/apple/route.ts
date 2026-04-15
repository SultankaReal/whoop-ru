import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@whoop-ru/db";

/**
 * Apple App Store Server Notifications (StoreKit 2).
 * Handles subscription lifecycle events: purchase, renewal, cancellation.
 *
 * Apple sends a signed JWT (JWS) — for MVP we parse the payload without
 * full signature verification (add apple-receipt-verify in Phase 2).
 *
 * Docs: https://developer.apple.com/documentation/appstoreservernotifications
 */
export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const { signedPayload } = body as { signedPayload?: string };

    if (!signedPayload) {
      return NextResponse.json({ error: "Missing signedPayload" }, { status: 400 });
    }

    // Decode JWS payload (base64url, middle part)
    const [, payloadB64] = signedPayload.split(".");
    if (!payloadB64) {
      return NextResponse.json({ error: "Invalid JWS" }, { status: 400 });
    }

    const payload = JSON.parse(
      Buffer.from(payloadB64, "base64url").toString("utf8")
    ) as AppleNotificationPayload;

    const { notificationType, data } = payload;
    const txInfo = data?.signedTransactionInfo
      ? parseJwsPayload(data.signedTransactionInfo)
      : null;

    if (!txInfo) {
      return NextResponse.json({ ok: true }); // ACK but no action
    }

    const {
      appAccountToken, // Clerk user ID we pass as appAccountToken on purchase
      transactionId,
      productId,
      expiresDate,
    } = txInfo as AppleTransactionInfo;

    if (!appAccountToken) {
      console.warn("[apple-webhook] No appAccountToken in transaction");
      return NextResponse.json({ ok: true });
    }

    // Find user by Clerk ID (appAccountToken = clerkUserId set at purchase time)
    const user = await prisma.user.findUnique({
      where: { clerkId: appAccountToken },
    });

    if (!user) {
      console.warn("[apple-webhook] User not found for appAccountToken:", appAccountToken);
      return NextResponse.json({ ok: true });
    }

    switch (notificationType) {
      case "SUBSCRIBED":
      case "DID_RENEW":
        await prisma.subscription.upsert({
          where: { storeTxId: transactionId },
          update: {
            status: "active",
            tier: "pro",
            expiresAt: expiresDate ? new Date(expiresDate) : null,
          },
          create: {
            userId: user.id,
            tier: "pro",
            platform: "ios",
            storeProductId: productId,
            storeTxId: transactionId,
            status: "active",
            expiresAt: expiresDate ? new Date(expiresDate) : null,
          },
        });
        break;

      case "DID_FAIL_TO_RENEW":
        await prisma.subscription.updateMany({
          where: { userId: user.id, platform: "ios" },
          data: { status: "grace_period" },
        });
        break;

      case "EXPIRED":
      case "REVOKE":
        await prisma.subscription.updateMany({
          where: { userId: user.id, platform: "ios" },
          data: { status: "expired", cancelledAt: new Date() },
        });
        break;

      case "CANCEL":
        await prisma.subscription.updateMany({
          where: { userId: user.id, platform: "ios" },
          data: { status: "cancelled", cancelledAt: new Date() },
        });
        break;

      default:
        console.log("[apple-webhook] Unhandled notification type:", notificationType);
    }

    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error("[apple-webhook] Error:", err);
    return NextResponse.json({ error: "Internal error" }, { status: 500 });
  }
}

function parseJwsPayload(jws: string) {
  try {
    const [, payloadB64] = jws.split(".");
    if (!payloadB64) return null;
    return JSON.parse(Buffer.from(payloadB64, "base64url").toString("utf8"));
  } catch {
    return null;
  }
}

// Type stubs for Apple notification shapes
interface AppleNotificationPayload {
  notificationType: string;
  data?: {
    signedTransactionInfo?: string;
  };
}

interface AppleTransactionInfo {
  appAccountToken?: string;
  transactionId: string;
  productId: string;
  expiresDate?: number; // ms since epoch
}
