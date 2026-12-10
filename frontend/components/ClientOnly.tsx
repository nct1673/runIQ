"use client";

import { type ReactNode, useSyncExternalStore } from "react";

const subscribe = () => () => {};

// Pages format "now" in the viewer's timezone and locale, which the server can't know.
export default function ClientOnly({ children }: { children: ReactNode }) {
  const onClient = useSyncExternalStore(subscribe, () => true, () => false);
  return onClient ? children : null;
}
