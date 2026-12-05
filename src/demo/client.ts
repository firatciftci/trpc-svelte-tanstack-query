import {
  createTRPCClient,
  httpBatchLink,
  httpSubscriptionLink,
  routerType,
  splitLink,
} from "@trpc/client";
import superjson from "superjson";
import type { AppRouter } from "./router.js";

export function createDemoClient(fetch?: typeof globalThis.fetch) {
  return createTRPCClient({
    router: routerType<AppRouter>(),
    links: [
      splitLink({
        condition: (op) => op.type === "subscription",
        true: httpSubscriptionLink({
          url: "/api/trpc",
          transformer: superjson,
        }),
        false: httpBatchLink({
          url: "/api/trpc",
          transformer: superjson,
          fetch,
        }),
      }),
    ],
  });
}
