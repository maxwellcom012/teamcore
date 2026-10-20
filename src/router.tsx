import { QueryClient } from "@tanstack/react-query";
import { createRouter } from "@tanstack/react-router";
import { routeTree } from "./routeTree.gen";

export const getRouter = () => {
  const queryClient = new QueryClient({
    defaultOptions: {
      queries: {
        gcTime: 7 * 24 * 60 * 60 * 1000,
        refetchOnReconnect: true,
        retry: 1,
        staleTime: 30_000,
        refetchOnWindowFocus: false,
      },
    },
  });

  // Whole-season analysis datasets are heavy; reuse them across Team Profile
  // tabs instead of refetching on every tab switch.
  for (const key of [["team-statistics", "dataset"], ["team-sequences-dataset"], ["team-profile", "dataset"]]) {
    queryClient.setQueryDefaults(key, { staleTime: 5 * 60 * 1000 });
  }

  const router = createRouter({
    routeTree,
    context: { queryClient },
    scrollRestoration: true,
    defaultPreload: "intent",
    defaultPreloadStaleTime: 0,
  });

  return router;
};
