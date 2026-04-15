import { createTRPCReact } from "@trpc/react-query";
import { httpBatchLink } from "@trpc/client";
import superjson from "superjson";
import type { AppRouter } from "../../web/src/server/trpc/root";
import { ENV } from "./env";

export const trpc = createTRPCReact<AppRouter>();

export function createTRPCClient(getToken: () => Promise<string | null>) {
  return trpc.createClient({
    transformer: superjson,
    links: [
      httpBatchLink({
        url: `${ENV.API_URL}/api/trpc`,
        async headers() {
          const token = await getToken();
          return token ? { Authorization: `Bearer ${token}` } : {};
        },
      }),
    ],
  });
}
