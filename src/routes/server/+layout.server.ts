import { dehydrateUnsent } from "#lib/index.js";
import type { LayoutServerLoad } from "./$types";

export const load: LayoutServerLoad = async ({
  locals: { queryClient, trpc },
}) => {
  try {
    await queryClient.query(trpc.layoutInfo.queryOptions());
  } catch {}
  return { layoutState: dehydrateUnsent(queryClient) };
};
