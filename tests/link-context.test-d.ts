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
import { createTRPCContext, createTRPCOptionsProxy } from "#lib/index.js";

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
type RetryClient = ReturnType<typeof createRetryClient>;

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

describe("createTRPCContext options", () => {
  test("router: routerType<AppRouter>() matches the type argument form", () => {
    const fromRouter = createTRPCContext({ router: routerType<AppRouter>() });
    const _fromTypeArgument = createTRPCContext<AppRouter>();
    expectTypeOf(fromRouter.useTRPC).returns.toEqualTypeOf<
      ReturnType<typeof _fromTypeArgument.useTRPC>
    >();
    expectTypeOf(fromRouter.useTRPCClient).returns.toEqualTypeOf<
      ReturnType<typeof _fromTypeArgument.useTRPCClient>
    >();
  });

  test("client types useTRPCClient and trpc.context from the links", () => {
    const { setTRPCContext, useTRPC, useTRPCClient } = createTRPCContext({
      client: createRetryClient,
    });
    expectTypeOf(useTRPCClient).returns.toEqualTypeOf<RetryClient>();
    expectTypeOf(setTRPCContext)
      .parameter(0)
      .toHaveProperty("trpcClient")
      .toEqualTypeOf<RetryClient>();
    useTRPC().post.byId.queryOptions(
      { id: "1" },
      { trpc: { context: { retry: () => false } } },
    );
    useTRPC().post.byId.queryOptions(
      { id: "1" },
      // @ts-expect-error retryLink reads a function
      { trpc: { context: { retry: 5 } } },
    );
  });

  test("a client instance works like the function that creates it", () => {
    const fromInstance = createTRPCContext({ client: createRetryClient() });
    expectTypeOf(
      fromInstance.useTRPCClient,
    ).returns.toEqualTypeOf<RetryClient>();
  });

  test("keyPrefix: true makes setTRPCContext take the prefix", () => {
    const prefixed = createTRPCContext({
      router: routerType<AppRouter>(),
      keyPrefix: true,
    });
    expectTypeOf(prefixed.useTRPC).returns.toEqualTypeOf<
      TRPCOptionsProxy<AppRouter, { keyPrefix: true }>
    >();
    expectTypeOf<{
      trpcClient: ReturnType<typeof createPlainClient>;
    }>().not.toExtend<Parameters<typeof prefixed.setTRPCContext>[0]>();
  });

  test("router and client are exclusive", () => {
    createTRPCContext({
      // @ts-expect-error pass one or the other
      router: routerType<AppRouter>(),
      client: createRetryClient,
    });
  });
});
