import { useEffect, useRef } from "react";
import type { UseDismissOptions } from "./types.js";
import { registerDismiss } from "./useDismissAll.js";

export function useDismiss<T extends HTMLElement>(
  ref:
    | React.RefObject<T | null>
    | React.RefObject<T | null>[],
  onDismiss: () => void,
  options: UseDismissOptions = {},
): void {
  const {
    enabled = true,
    outside = true,
    escape = true,
    event = "pointerdown",
    ignore,
    portal,
  } = options;

  const syncDocuments = useRef<(() => void) | undefined>(undefined);
  const onDismissRef = useRef(onDismiss);
  useEffect(() => {
    onDismissRef.current = onDismiss;
  }, [onDismiss]);

  useEffect(() => {
    if (!enabled) return;
    if (!outside && !escape) return;

    // SSR guard: document is unavailable on server. Effect only runs on client,
    // but guard keeps logic safe if environment is non-DOM.
    if (typeof document === "undefined") return;

    // Normalized inside the effect so the dep array stays honest: callers
    // passing an inline array literal re-bind listeners on re-render, which
    // is correct; stable useRef objects do not.
    const refs = Array.isArray(ref) ? ref : [ref];
    const ignoreRefs =
      ignore === undefined
        ? []
        : Array.isArray(ignore)
          ? ignore
          : [ignore];
    const portalRefs =
      portal === undefined
        ? []
        : Array.isArray(portal)
          ? portal
          : [portal];

    const handleOutside = (e: Event) => {
      const target = e.target;
      const doc = e.currentTarget as Document;
      if (!(target instanceof (doc.defaultView?.Node ?? Node))) return;
      const path = e.composedPath?.() ?? [];
      const isInside = (el: HTMLElement) => el.contains(target) || path.includes(el);
      let mounted = false;
      for (const { current } of refs) {
        if (!current) continue;
        mounted = true;
        if (isInside(current)) return;
      }
      if (!mounted) return;
      for (const { current } of portalRefs) {
        if (current && isInside(current)) return;
      }
      for (const { current } of ignoreRefs) {
        if (current && isInside(current)) return;
      }
      onDismissRef.current();
    };

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        onDismissRef.current();
      }
    };

    const subscribed = new Set<Document>();
    const unsubscribe = (doc: Document) => {
      if (outside) doc.removeEventListener(event, handleOutside);
      if (escape) doc.removeEventListener("keydown", handleKeyDown);
      subscribed.delete(doc);
    };
    syncDocuments.current = () => {
      // Retain page-level dismissal when content moves into a frame.
      const documents = new Set([document]);
      for (const group of [refs, portalRefs, ignoreRefs]) {
        for (const { current } of group) {
          if (current) documents.add(current.ownerDocument);
        }
      }
      for (const doc of subscribed) {
        if (!documents.has(doc)) unsubscribe(doc);
      }
      for (const doc of documents) {
        if (subscribed.has(doc)) continue;
        if (outside) doc.addEventListener(event, handleOutside);
        if (escape) doc.addEventListener("keydown", handleKeyDown);
        subscribed.add(doc);
      }
    };
    return () => {
      syncDocuments.current = undefined;
      subscribed.forEach(unsubscribe);
    };
  }, [ref, ignore, portal, enabled, outside, escape, event]);

  // A stable ref can move between documents on a later commit.
  useEffect(() => {
    syncDocuments.current?.();
  });

  useEffect(() => {
    if (!enabled) return;
    return registerDismiss(() => {
      onDismissRef.current();
    });
  }, [enabled]);
}
