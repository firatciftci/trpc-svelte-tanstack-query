import type { QueryClient } from "@tanstack/svelte-query";
import type { RouterType, TRPCClient } from "@trpc/client";
import type { AnyTRPCRouter } from "@trpc/server";
import { useQueryClient } from "@tanstack/svelte-query";
import { getContext, hasContext, setContext } from "svelte";
import type { TRPCOptionsProxy } from "#lib/internals/create-options-proxy.js";
import type {
  DefaultFeatureFlags,
  FeatureFlags,
  KeyPrefixOptions,
} from "#lib/internals/types.js";
import { createOptionsProxy } from "#lib/internals/create-options-proxy.js";

type AnyTRPCClient = TRPCClient<AnyTRPCRouter, object>;

type TRPCContextSource =
  | AnyTRPCRouter
  | AnyTRPCClient
  | ((...args: Array<never>) => AnyTRPCClient);

type inferSourceClient<TSource> = TSource extends AnyTRPCRouter
  ? TRPCClient<TSource>
  : TSource extends (...args: Array<never>) => infer $Client
    ? $Client
    : TSource;

type inferSourceRouter<TSource extends TRPCContextSource> =
  TSource extends AnyTRPCRouter
    ? TSource
    : inferSourceClient<TSource> extends TRPCClient<
          infer $Router extends AnyTRPCRouter,
          object
        >
      ? $Router
      : never;

type inferSourceLinkContext<TSource extends TRPCContextSource> =
  TSource extends AnyTRPCRouter
    ? Record<string, unknown>
    : inferSourceClient<TSource> extends TRPCClient<
          AnyTRPCRouter,
          infer $Context extends object
        >
      ? $Context
      : Record<string, unknown>;

/**
Options for `setTRPCContext`.
*/
export type SetTRPCContextOptions<
  TRouter extends AnyTRPCRouter,
  TFeatureFlags extends FeatureFlags = DefaultFeatureFlags,
  TClient = TRPCClient<TRouter>,
> = {
  /**
  The tRPC client to call procedures with.
  */
  trpcClient: TClient;
  /**
  The `QueryClient` to use. Defaults to the one from `QueryClientProvider` above the calling component.
  */
  queryClient?: QueryClient;
} & KeyPrefixOptions<TFeatureFlags>;

/**
What `createTRPCContext` returns.
*/
export interface CreateTRPCContextResult<
  TRouter extends AnyTRPCRouter,
  TFeatureFlags extends FeatureFlags = DefaultFeatureFlags,
  TLinkContext extends object = Record<string, unknown>,
  TClient = TRPCClient<TRouter>,
> {
  /**
  Makes the tRPC client and options proxy available to `useTRPC` and `useTRPCClient` in the calling component and
  its descendants. Call it during component initialization, usually in the root `+layout.svelte`. Returns the
  options proxy.
  */
  setTRPCContext: (
    opts: SetTRPCContextOptions<TRouter, TFeatureFlags, TClient>,
  ) => TRPCOptionsProxy<TRouter, TFeatureFlags, TLinkContext>;
  /**
  Returns the options proxy for your router. Call it during component initialization.
  */
  useTRPC: () => TRPCOptionsProxy<TRouter, TFeatureFlags, TLinkContext>;
  /**
  Returns the tRPC client, for calling procedures directly. Call it during component initialization.
  */
  useTRPCClient: () => TClient;
}

/**
Options for `createTRPCContext`: the router's type as `router: routerType<AppRouter>()`, or the client (or the function
that creates it) as `client`, so `trpc.context` is typed from its links. Only their types are used.
*/
export type CreateTRPCContextOptions<
  TSource extends TRPCContextSource,
  TKeyPrefix extends boolean,
> = (
  | {
      /**
      The router's type, from `routerType<AppRouter>()`. It's a type only: nothing about the router is bundled.
      */
      router: RouterType<TSource & AnyTRPCRouter>;
      client?: never;
    }
  | {
      /**
      The client, or the function that creates it. Only its type is used: it isn't called, and `setTRPCContext`
      still takes the client.
      */
      client: TSource;
      router?: never;
    }
) & {
  /**
  `true` prefixes query and mutation keys; `setTRPCContext` then takes the prefix as `keyPrefix`.
  */
  keyPrefix?: TKeyPrefix;
};

/**
Creates the `setTRPCContext`, `useTRPC`, and `useTRPCClient` functions. Pass the router's type with `routerType`, or
the client (or the function that creates it) to type `trpc.context` from its links.

@example
```ts
export const { setTRPCContext, useTRPC, useTRPCClient } = createTRPCContext({
  router: routerType<AppRouter>(),
});
// or, with `trpc.context` typed from the links
export const { setTRPCContext, useTRPC } = createTRPCContext({
  client: createClient,
});
```
*/
export function createTRPCContext<
  TSource extends TRPCContextSource,
  const TKeyPrefix extends boolean = false,
>(
  opts: CreateTRPCContextOptions<TSource, TKeyPrefix>,
): CreateTRPCContextResult<
  inferSourceRouter<TSource>,
  { keyPrefix: TKeyPrefix },
  inferSourceLinkContext<TSource>,
  inferSourceClient<TSource>
>;
/**
Creates the `setTRPCContext`, `useTRPC`, and `useTRPCClient` functions for your router.

@example
```ts
export const { setTRPCContext, useTRPC, useTRPCClient } = createTRPCContext<AppRouter>();
```
*/
export function createTRPCContext<
  TRouter extends AnyTRPCRouter,
  TFeatureFlags extends FeatureFlags = DefaultFeatureFlags,
>(): CreateTRPCContextResult<TRouter, TFeatureFlags>;
export function createTRPCContext<
  TRouter extends AnyTRPCRouter,
  TFeatureFlags extends FeatureFlags,
  TLinkContext extends object,
  TClient extends TRPCClient<TRouter, TLinkContext>,
>(): CreateTRPCContextResult<TRouter, TFeatureFlags, TLinkContext, TClient> {
  type Context = {
    client: TClient;
    proxy: TRPCOptionsProxy<TRouter, TFeatureFlags, TLinkContext>;
  };

  const key = Symbol("trpc-svelte-tanstack-query");

  function read(caller: string): Context {
    if (!hasContext(key)) {
      throw new Error(
        `${caller} can only be called in a component whose ancestor, or itself, called setTRPCContext() from the same createTRPCContext()`,
      );
    }
    return getContext<Context>(key);
  }

  function setTRPCContext(
    opts: SetTRPCContextOptions<TRouter, TFeatureFlags, TClient>,
  ): TRPCOptionsProxy<TRouter, TFeatureFlags, TLinkContext> {
    const keyPrefix: string | undefined = opts.keyPrefix;
    const proxy = createOptionsProxy<TRouter, TLinkContext>({
      client: opts.trpcClient,
      queryClient: opts.queryClient ?? useQueryClient(),
      keyPrefix,
    }) as TRPCOptionsProxy<TRouter, TFeatureFlags, TLinkContext>;
    setContext<Context>(key, { client: opts.trpcClient, proxy });
    return proxy;
  }

  return {
    setTRPCContext,
    useTRPC: () => read("useTRPC()").proxy,
    useTRPCClient: () => read("useTRPCClient()").client,
  };
}
