import { createRouter } from "@tanstack/react-router";
import { routeTree } from "./routeTree.gen";
import { RouterErrorFallback } from "./components/RouterErrorFallback";
import { restoresScroll } from "./lib/scroll-restoration";

export const getRouter = () => {
  const router = createRouter({
    routeTree,
    context: {},
    // Off only for the request-service flow, whose steps scroll to the top themselves.
    scrollRestoration: restoresScroll,
    defaultPreloadStaleTime: 0,
    defaultErrorComponent: RouterErrorFallback,
  });

  return router;
};
