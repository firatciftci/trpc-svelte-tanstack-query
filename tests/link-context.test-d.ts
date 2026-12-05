import { QueryClient } from "@tanstack/svelte-query";
import {
  createTRPCClient,
  httpBatchLink,
  retryLink,
  routerType,
} from "@trpc/client";
import { initTRPC } from "@trpc/server";
import { describe, expectTypeOf, test } from "vitest";
import { z } from "zod";
import type { TRPCOptionsProxy } from "#lib/index.js";
import { createTRPCOptionsProxy } from "#lib/index.js";

const t = initTRPC.create();
const _appRouter = t.router({
  post: t.router({
    byId: t.procedure
      .input(z.object({ id: z.string() }))
      .query(() => "__result" as const),
    list: t.procedure
      .input(z.object({ cursor: z.number().nullish() }))
      .query(() => ({ items: [] as Array<string>, next: 1 })),
    create: t.procedure
      .input(z.object({ title: z.string() }))
      .mutation(() => "__created" as const),
  }),
});
type AppRouter = typeof _appRouter;

function createRetryClient() {
  return createTRPCClient({
    router: routerType<AppRouter>(),
    links: [
      retryLink({ retry: (opts) => opts.attempts <= 3 }),
      httpBatchLink({ url: "http://localhost:3000" }),
    ],
  });
}

function createPlainClient() {
  return createTRPCClient({
    router: routerType<AppRouter>(),
    links: [httpBatchLink({ url: "http://localhost:3000" })],
  });
}

describe("trpc.context from the client's links", () => {
  const trpc = createTRPCOptionsProxy({
    client: createRetryClient(),
    queryClient: new QueryClient(),
  });

  test("createTRPCOptionsProxy infers the router from the client", () => {
    expectTypeOf(trpc.post.byId.queryKey).toEqualTypeOf<
      TRPCOptionsProxy<AppRouter>["post"]["byId"]["queryKey"]
    >();
  });

  test("queries, infinite queries, and mutations take the links' context", () => {
    trpc.post.byId.queryOptions(
      { id: "1" },
      { trpc: { context: { retry: () => false } } },
    );
    trpc.post.byId.queryOptions(
      { id: "1" },
      // @ts-expect-error retryLink reads a function
      { trpc: { context: { retry: 5 } } },
    );
    trpc.post.list.infiniteQueryOptions(
      {},
      {
        getNextPageParam: (page) => page.next,
        // @ts-expect-error retryLink reads a function
        trpc: { context: { retry: 5 } },
      },
    );
    trpc.post.create.mutationOptions({
      // @ts-expect-error retryLink reads a function
      trpc: { context: { retry: 5 } },
    });
  });

  test("a client whose links read no context takes none", () => {
    const plain = createTRPCOptionsProxy({
      client: createPlainClient(),
      queryClient: new QueryClient(),
    });
    plain.post.byId.queryOptions(
      { id: "1" },
      // @ts-expect-error no link reads `batch`
      { trpc: { context: { batch: false } } },
    );
  });

  test("a router-based proxy takes any context", () => {
    const routerProxy = createTRPCOptionsProxy({
      router: _appRouter,
      ctx: {},
      queryClient: new QueryClient(),
    });
    routerProxy.post.byId.queryOptions(
      { id: "1" },
      { trpc: { context: { anything: true } } },
    );
  });
});
