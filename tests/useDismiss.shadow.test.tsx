import { useRef } from "react";
import { createPortal } from "react-dom";
import { render } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import { useDismiss } from "../src/index.js";

it.each(["ref", "portal", "ignore"] as const)(
  "treats interactions within an open shadow %s as inside",
  (kind) => {
    const host = document.createElement("div");
    document.body.append(host);
    const shadow = host.attachShadow({ mode: "open" });
    const onDismiss = vi.fn();

    function Popover() {
      const anchor = useRef<HTMLDivElement>(null);
      const panel = useRef<HTMLDivElement>(null);
      useDismiss(kind === "ref" ? panel : anchor, onDismiss, {
        portal: kind === "portal" ? panel : undefined,
        ignore: kind === "ignore" ? panel : undefined,
      });
      return (
        <div ref={anchor}>
          {createPortal(
            <>
              <div ref={panel}>
                <button>Inside</button>
              </div>
              <button>Outside</button>
            </>,
            shadow,
          )}
        </div>
      );
    }

    const app = render(<Popover />);
    function press(target: Element) {
      target.dispatchEvent(new Event("pointerdown", { bubbles: true, composed: true }));
    }
    try {
      const [inside, sibling] = shadow.querySelectorAll("button");
      press(inside);
      expect(onDismiss).not.toHaveBeenCalled();
      press(sibling);
      expect(onDismiss).toHaveBeenCalledTimes(1);
      press(host);
      expect(onDismiss).toHaveBeenCalledTimes(2);
      press(document.body);
      expect(onDismiss).toHaveBeenCalledTimes(3);
    } finally {
      app.unmount();
      host.remove();
    }
  },
);
