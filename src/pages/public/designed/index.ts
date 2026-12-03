import { lazy, type ComponentType, type LazyExoticComponent } from 'react';

// The plan's DESIGNED public pages (public-page-design): generated with every build, never
// written by a lane. A slug listed here is drawn from its hook and its design — it comes
// before the bespoke registry (`./registry`) in the route (`@/pages/PublicPage`).
export const DESIGNED_PAGES: Record<string, LazyExoticComponent<ComponentType>> = {};
