import { noop } from "@tanstack/svelte-query";
import { dehydrateUnsent } from "#lib/index.js";
import type { PageServerLoad } from "./$types";

export const load: PageServerLoad = async ({
  locals: { queryClient, trpc },
  parent,
}) => {
  await parent();
  void queryClient.query(trpc.slow.queryOptions()).catch(noop);
  await Promise.allSettled([
    queryClient.query(trpc.layoutInfo.queryOptions()),
    queryClient.query(trpc.greeting.queryOptions({ name: "server" })),
  ]);
  return { pageState: dehydrateUnsent(queryClient) };
};
