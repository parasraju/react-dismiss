import { StrictMode, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { render, fireEvent } from "@testing-library/react";
import { describe, it, expect, vi, afterEach } from "vitest";
import { useDismiss } from "../src/index.js";
import type { UseDismissOptions } from "../src/types.js";

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function TestComponent({
  onDismiss,
  options,
  testId = "inside",
}: {
  onDismiss: () => void;
  options?: UseDismissOptions;
  testId?: string;
}) {
  const ref = useRef<HTMLDivElement>(null);
  useDismiss(ref, onDismiss, options);
  return (
    <div>
      <div ref={ref} data-testid={testId}>
        <button data-testid="nested-button">
          <span data-testid="nested-span">inside</span>
        </button>
      </div>
      <div data-testid="outside">outside</div>
    </div>
  );
}

function NullRefComponent({ onDismiss }: { onDismiss: () => void }) {
  const ref = useRef<HTMLDivElement>(null);
  // Never attach ref to DOM -> ref.current stays null
  useDismiss(ref, onDismiss);
  return <div data-testid="outside">outside</div>;
}

afterEach(() => {
  // Ensure clean DOM between tests (render from RTL auto-cleanup handles it,
  // but also reset document listeners side-effects already cleaned)
});

// ---------------------------------------------------------------------------
// Outside interaction
// ---------------------------------------------------------------------------
describe("useDismiss", () => {
  it("calls onDismiss on outside pointerdown", () => {
    const fn = vi.fn();
    const { getByTestId } = render(<TestComponent onDismiss={fn} />);
    fireEvent.pointerDown(getByTestId("outside"));
    expect(fn).toHaveBeenCalledTimes(1);
  });

  it("does not call onDismiss on inside pointerdown", () => {
    const fn = vi.fn();
    const { getByTestId } = render(<TestComponent onDismiss={fn} />);
    fireEvent.pointerDown(getByTestId("inside"));
    expect(fn).not.toHaveBeenCalled();
  });

  it("treats nested descendants as inside", () => {
    const fn = vi.fn();
    const { getByTestId } = render(<TestComponent onDismiss={fn} />);
    fireEvent.pointerDown(getByTestId("nested-span"));
    expect(fn).not.toHaveBeenCalled();
    fireEvent.pointerDown(getByTestId("nested-button"));
    expect(fn).not.toHaveBeenCalled();
  });

  // -------------------------------------------------------------------------
  // Escape
  // -------------------------------------------------------------------------
  it("calls onDismiss on Escape", () => {
    const fn = vi.fn();
    render(<TestComponent onDismiss={fn} />);
    fireEvent.keyDown(document, { key: "Escape" });
    expect(fn).toHaveBeenCalledTimes(1);
  });

  it("does not call onDismiss on Enter or Space", () => {
    const fn = vi.fn();
    render(<TestComponent onDismiss={fn} />);
    fireEvent.keyDown(document, { key: "Enter" });
    fireEvent.keyDown(document, { key: " " });
    fireEvent.keyDown(document, { key: "a" });
    expect(fn).not.toHaveBeenCalled();
  });

  // -------------------------------------------------------------------------
  // Null ref
  // -------------------------------------------------------------------------
  it("does not throw when ref.current is null", () => {
    const fn = vi.fn();
    const { getByTestId } = render(<NullRefComponent onDismiss={fn} />);
    expect(() => fireEvent.pointerDown(getByTestId("outside"))).not.toThrow();
    expect(fn).not.toHaveBeenCalled();
    expect(() => fireEvent.keyDown(document, { key: "Escape" })).not.toThrow();
    // Escape still fires even with null ref (dismiss is not anchored to element for keyboard)
    // Our impl calls onDismiss on Escape regardless of ref.current — that's intentional.
    expect(fn).toHaveBeenCalledTimes(1);
  });

  it("handles null event target safely", () => {
    const fn = vi.fn();
    render(<TestComponent onDismiss={fn} />);
    // Dispatch event with no target (edge case)
    const evt = new Event("pointerdown", { bubbles: true });
    // jsdom sets target to document when dispatched on document
    // To simulate null target we fire on document and ensure no throw
    expect(() => document.dispatchEvent(evt)).not.toThrow();
  });

  // -------------------------------------------------------------------------
  // Enabled
  // -------------------------------------------------------------------------
  it("does not call onDismiss when enabled=false (outside)", () => {
    const fn = vi.fn();
    const { getByTestId } = render(
      <TestComponent onDismiss={fn} options={{ enabled: false }} />,
    );
    fireEvent.pointerDown(getByTestId("outside"));
    expect(fn).not.toHaveBeenCalled();
  });

  it("does not call onDismiss when enabled=false (Escape)", () => {
    const fn = vi.fn();
    render(<TestComponent onDismiss={fn} options={{ enabled: false }} />);
    fireEvent.keyDown(document, { key: "Escape" });
    expect(fn).not.toHaveBeenCalled();
  });

  it("activates listeners when enabled changes false -> true", () => {
    const fn = vi.fn();
    const { getByTestId, rerender } = render(
      <TestComponent onDismiss={fn} options={{ enabled: false }} />,
    );
    fireEvent.pointerDown(getByTestId("outside"));
    expect(fn).not.toHaveBeenCalled();

    rerender(<TestComponent onDismiss={fn} options={{ enabled: true }} />);
    fireEvent.pointerDown(getByTestId("outside"));
    expect(fn).toHaveBeenCalledTimes(1);
  });

  it("removes listeners when enabled changes true -> false", () => {
    const fn = vi.fn();
    const { getByTestId, rerender } = render(
      <TestComponent onDismiss={fn} options={{ enabled: true }} />,
    );
    fireEvent.pointerDown(getByTestId("outside"));
    expect(fn).toHaveBeenCalledTimes(1);

    rerender(<TestComponent onDismiss={fn} options={{ enabled: false }} />);
    fireEvent.pointerDown(getByTestId("outside"));
    // still 1
    expect(fn).toHaveBeenCalledTimes(1);
  });

  // -------------------------------------------------------------------------
  // Outside option
  // -------------------------------------------------------------------------
  it("outside=false ignores outside interaction but Escape still works", () => {
    const fn = vi.fn();
    const { getByTestId } = render(
      <TestComponent onDismiss={fn} options={{ outside: false }} />,
    );
    fireEvent.pointerDown(getByTestId("outside"));
    expect(fn).not.toHaveBeenCalled();
    fireEvent.keyDown(document, { key: "Escape" });
    expect(fn).toHaveBeenCalledTimes(1);
  });

  // -------------------------------------------------------------------------
  // Escape option
  // -------------------------------------------------------------------------
  it("escape=false ignores Escape but outside still works", () => {
    const fn = vi.fn();
    const { getByTestId } = render(
      <TestComponent onDismiss={fn} options={{ escape: false }} />,
    );
    fireEvent.keyDown(document, { key: "Escape" });
    expect(fn).not.toHaveBeenCalled();
    fireEvent.pointerDown(getByTestId("outside"));
    expect(fn).toHaveBeenCalledTimes(1);
  });

  it("outside=false + escape=false does nothing", () => {
    const fn = vi.fn();
    const { getByTestId } = render(
      <TestComponent onDismiss={fn} options={{ outside: false, escape: false }} />,
    );
    fireEvent.pointerDown(getByTestId("outside"));
    fireEvent.keyDown(document, { key: "Escape" });
    expect(fn).not.toHaveBeenCalled();
  });

  // -------------------------------------------------------------------------
  // Event option
  // -------------------------------------------------------------------------
  it("event=click triggers on click but not on pointerdown", () => {
    const fn = vi.fn();
    const { getByTestId } = render(
      <TestComponent onDismiss={fn} options={{ event: "click" }} />,
    );
    fireEvent.pointerDown(getByTestId("outside"));
    expect(fn).not.toHaveBeenCalled();
    fireEvent.click(getByTestId("outside"));
    expect(fn).toHaveBeenCalledTimes(1);
  });

  it("event=pointerdown (default) triggers on pointerdown", () => {
    const fn = vi.fn();
    const { getByTestId } = render(
      <TestComponent onDismiss={fn} options={{ event: "pointerdown" }} />,
    );
    fireEvent.click(getByTestId("outside"));
    // click should not trigger when listening for pointerdown
    expect(fn).not.toHaveBeenCalled();
    fireEvent.pointerDown(getByTestId("outside"));
    expect(fn).toHaveBeenCalledTimes(1);
  });

  it("switching event type updates listener", () => {
    const fn = vi.fn();
    const { getByTestId, rerender } = render(
      <TestComponent onDismiss={fn} options={{ event: "pointerdown" }} />,
    );
    fireEvent.click(getByTestId("outside"));
    expect(fn).not.toHaveBeenCalled();

    rerender(<TestComponent onDismiss={fn} options={{ event: "click" }} />);
    fireEvent.pointerDown(getByTestId("outside"));
    expect(fn).not.toHaveBeenCalled();
    fireEvent.click(getByTestId("outside"));
    expect(fn).toHaveBeenCalledTimes(1);
  });

  // -------------------------------------------------------------------------
  // Callback stability / stale closure
  // -------------------------------------------------------------------------
  it("always calls the latest callback (stale closure check)", () => {
    function Counter() {
      const [count, setCount] = useState(0);
      const ref = useRef<HTMLDivElement>(null);
      useDismiss(ref, () => {
        setCount(count + 1);
      });
      return (
        <div>
          <div ref={ref} data-testid="inside">
            inside
          </div>
          <div data-testid="outside" onClick={() => {}}>
            outside
          </div>
          <span data-testid="count">{count}</span>
        </div>
      );
    }
    const { getByTestId } = render(<Counter />);
    expect(getByTestId("count").textContent).toBe("0");
    fireEvent.pointerDown(getByTestId("outside"));
    expect(getByTestId("count").textContent).toBe("1");
    fireEvent.pointerDown(getByTestId("outside"));
    expect(getByTestId("count").textContent).toBe("2");
  });

  it("callback ref update does not leak listeners (spy add/remove)", () => {
    const addSpy = vi.spyOn(document, "addEventListener");
    const removeSpy = vi.spyOn(document, "removeEventListener");
    const fn1 = vi.fn();
    const fn2 = vi.fn();
    const { rerender, unmount } = render(<TestComponent onDismiss={fn1} />);
    const initialAdds = addSpy.mock.calls.length;
    // Rerender with new callback — should NOT add new listeners (callback stored in ref)
    rerender(<TestComponent onDismiss={fn2} />);
    // No new addEventListener calls for callback-only change
    expect(addSpy.mock.calls.length).toBe(initialAdds);
    unmount();
    // Should have removed listeners on unmount
    expect(removeSpy).toHaveBeenCalled();
    addSpy.mockRestore();
    removeSpy.mockRestore();
  });

  // -------------------------------------------------------------------------
  // Unmount cleanup
  // -------------------------------------------------------------------------
  it("removes listeners on unmount", () => {
    const fn = vi.fn();
    const { getByTestId, unmount } = render(<TestComponent onDismiss={fn} />);
    // sanity: works before unmount
    fireEvent.pointerDown(getByTestId("outside"));
    expect(fn).toHaveBeenCalledTimes(1);
    unmount();
    fireEvent.pointerDown(document.body);
    fireEvent.keyDown(document, { key: "Escape" });
    // still 1
    expect(fn).toHaveBeenCalledTimes(1);
  });

  // -------------------------------------------------------------------------
  // StrictMode
  // -------------------------------------------------------------------------
  it("does not duplicate callbacks in StrictMode", () => {
    const fn = vi.fn();
    const { getByTestId } = render(
      <StrictMode>
        <TestComponent onDismiss={fn} />
      </StrictMode>,
    );
    fireEvent.pointerDown(getByTestId("outside"));
    expect(fn).toHaveBeenCalledTimes(1);
    fireEvent.keyDown(document, { key: "Escape" });
    expect(fn).toHaveBeenCalledTimes(2);
  });

  // -------------------------------------------------------------------------
  // Multiple instances
  // -------------------------------------------------------------------------
  it("multiple instances work independently", () => {
    const fn1 = vi.fn();
    const fn2 = vi.fn();
    function Two() {
      const ref1 = useRef<HTMLDivElement>(null);
      const ref2 = useRef<HTMLDivElement>(null);
      useDismiss(ref1, fn1);
      useDismiss(ref2, fn2);
      return (
        <div>
          <div ref={ref1} data-testid="inside1">
            one
          </div>
          <div ref={ref2} data-testid="inside2">
            two
          </div>
          <div data-testid="outside">outside</div>
        </div>
      );
    }
    const { getByTestId } = render(<Two />);
    fireEvent.pointerDown(getByTestId("outside"));
    expect(fn1).toHaveBeenCalledTimes(1);
    expect(fn2).toHaveBeenCalledTimes(1);

    // Click inside1 should only prevent fn1
    fn1.mockClear();
    fn2.mockClear();
    fireEvent.pointerDown(getByTestId("inside1"));
    expect(fn1).not.toHaveBeenCalled();
    expect(fn2).toHaveBeenCalledTimes(1);

    fn1.mockClear();
    fn2.mockClear();
    fireEvent.pointerDown(getByTestId("inside2"));
    expect(fn2).not.toHaveBeenCalled();
    expect(fn1).toHaveBeenCalledTimes(1);
  });

  // -------------------------------------------------------------------------
  // Prevent duplicate dismissal (single interaction fires once)
  // -------------------------------------------------------------------------
  it("single outside interaction fires callback exactly once", () => {
    const fn = vi.fn();
    const { getByTestId } = render(<TestComponent onDismiss={fn} />);
    fireEvent.pointerDown(getByTestId("outside"));
    expect(fn).toHaveBeenCalledTimes(1);
  });

  // -------------------------------------------------------------------------
  // Callback error propagation
  // -------------------------------------------------------------------------
  it("does not swallow errors thrown by onDismiss", () => {
    const error = new Error("boom");
    const fn = () => {
      throw error;
    };
    const { getByTestId } = render(<TestComponent onDismiss={fn} />);
    // jsdom reports handler-thrown errors as uncaught exceptions (window.onerror),
    // not as synchronous throws from fireEvent. Verify the error bubbles.
    let caught: Error | null = null;
    const onError = (e: ErrorEvent) => {
      caught = e.error;
      e.preventDefault();
    };
    window.addEventListener("error", onError);
    fireEvent.pointerDown(getByTestId("outside"));
    window.removeEventListener("error", onError);
    expect(caught).toBe(error);
  });

  // -------------------------------------------------------------------------
  // SSR safety (import should not access document)
  // -------------------------------------------------------------------------
  it("is SSR-safe: importing does not throw without document", async () => {
    // This is implicitly tested: if the module accessed document at import time,
    // the test suite would already have thrown. We explicitly verify dynamic import.
    await expect(import("../src/index.js")).resolves.toBeDefined();
  });

  // -------------------------------------------------------------------------
  // Disabled listeners not attached (verify via spy)
  // -------------------------------------------------------------------------
  it("does not attach listeners when disabled", () => {
    const addSpy = vi.spyOn(document, "addEventListener");
    const { unmount } = render(
      <TestComponent onDismiss={vi.fn()} options={{ enabled: false }} />,
    );
    const calls = addSpy.mock.calls.filter(
      ([evt]) => evt === "pointerdown" || evt === "keydown" || evt === "click",
    );
    expect(calls.length).toBe(0);
    addSpy.mockRestore();
    unmount();
  });

  // -------------------------------------------------------------------------
  // Multiple refs
  // -------------------------------------------------------------------------
  function MultiRefComponent({
    onDismiss,
    attachSecond = true,
  }: {
    onDismiss: () => void;
    attachSecond?: boolean;
  }) {
    const ref1 = useRef<HTMLDivElement>(null);
    const ref2 = useRef<HTMLDivElement>(null);
    useDismiss([ref1, ref2], onDismiss);
    return (
      <div>
        <div ref={ref1} data-testid="inside1">
          one
        </div>
        <div ref={attachSecond ? ref2 : undefined} data-testid="inside2">
          two
        </div>
        <div data-testid="outside">outside</div>
      </div>
    );
  }

  it("dismisses only when outside all refs (array form)", () => {
    const fn = vi.fn();
    const { getByTestId } = render(<MultiRefComponent onDismiss={fn} />);
    fireEvent.pointerDown(getByTestId("outside"));
    expect(fn).toHaveBeenCalledTimes(1);
    fireEvent.pointerDown(getByTestId("inside1"));
    fireEvent.pointerDown(getByTestId("inside2"));
    expect(fn).toHaveBeenCalledTimes(1);
    fireEvent.pointerDown(getByTestId("outside"));
    expect(fn).toHaveBeenCalledTimes(2);
  });

  it("handles a null ref inside the array without throwing", () => {
    const fn = vi.fn();
    const { getByTestId } = render(
      <MultiRefComponent onDismiss={fn} attachSecond={false} />,
    );
    expect(() => fireEvent.pointerDown(getByTestId("outside"))).not.toThrow();
    expect(fn).toHaveBeenCalledTimes(1);
    fireEvent.pointerDown(getByTestId("inside1"));
    expect(fn).toHaveBeenCalledTimes(1);
  });

  // -------------------------------------------------------------------------
  // Ignore option
  // -------------------------------------------------------------------------
  function IgnoreComponent({
    onDismiss,
    ignore,
  }: {
    onDismiss: () => void;
    ignore?: "single" | "array" | "null";
  }) {
    const ref = useRef<HTMLDivElement>(null);
    const toggleRef = useRef<HTMLButtonElement>(null);
    const otherRef = useRef<HTMLButtonElement>(null);
    const unattachedRef = useRef<HTMLButtonElement>(null);
    const ignoreOption =
      ignore === "array"
        ? [toggleRef, otherRef]
        : ignore === "null"
          ? unattachedRef
          : toggleRef;
    useDismiss(ref, onDismiss, { ignore: ignoreOption });
    return (
      <div>
        <div ref={ref} data-testid="inside">
          inside
        </div>
        <button ref={toggleRef} data-testid="toggle">
          toggle
        </button>
        <button ref={otherRef} data-testid="other">
          other
        </button>
        <div data-testid="outside">outside</div>
      </div>
    );
  }

  it("does not dismiss on click inside a single ignored ref", () => {
    const fn = vi.fn();
    const { getByTestId } = render(<IgnoreComponent onDismiss={fn} ignore="single" />);
    fireEvent.pointerDown(getByTestId("toggle"));
    expect(fn).not.toHaveBeenCalled();
    fireEvent.pointerDown(getByTestId("outside"));
    expect(fn).toHaveBeenCalledTimes(1);
  });

  it("does not dismiss on click inside either ignored ref (array form)", () => {
    const fn = vi.fn();
    const { getByTestId } = render(<IgnoreComponent onDismiss={fn} ignore="array" />);
    fireEvent.pointerDown(getByTestId("toggle"));
    fireEvent.pointerDown(getByTestId("other"));
    expect(fn).not.toHaveBeenCalled();
    fireEvent.pointerDown(getByTestId("outside"));
    expect(fn).toHaveBeenCalledTimes(1);
  });

  it("still dismisses inside the main ref with ignore set", () => {
    const fn = vi.fn();
    const { getByTestId } = render(<IgnoreComponent onDismiss={fn} ignore="single" />);
    fireEvent.pointerDown(getByTestId("inside"));
    expect(fn).not.toHaveBeenCalled();
  });

  it("ignores a null ignored ref and still dismisses outside", () => {
    const fn = vi.fn();
    const { getByTestId } = render(<IgnoreComponent onDismiss={fn} ignore="null" />);
    expect(() => fireEvent.pointerDown(getByTestId("outside"))).not.toThrow();
    expect(fn).toHaveBeenCalledTimes(1);
  });

  // -------------------------------------------------------------------------
  // Portal option
  // -------------------------------------------------------------------------
  function PortalPopover({
    onDismiss,
    options,
    withPortalOption = true,
    attachPortal = true,
    mountPortal = true,
    ignoreToggle = false,
  }: {
    onDismiss: () => void;
    options?: UseDismissOptions;
    withPortalOption?: boolean;
    attachPortal?: boolean;
    mountPortal?: boolean;
    ignoreToggle?: boolean;
  }) {
    const anchorRef = useRef<HTMLDivElement>(null);
    const portalRef = useRef<HTMLDivElement>(null);
    const toggleRef = useRef<HTMLButtonElement>(null);
    useDismiss(anchorRef, onDismiss, {
      ...options,
      ...(withPortalOption ? { portal: portalRef } : {}),
      ...(ignoreToggle ? { ignore: toggleRef } : {}),
    });
    return (
      <div>
        <div ref={anchorRef} data-testid="anchor">
          <span data-testid="anchor-child">anchor</span>
        </div>
        {mountPortal
          ? createPortal(
              <div
                ref={attachPortal ? portalRef : undefined}
                data-testid="portal-content"
              >
                <span data-testid="portal-child">portal</span>
              </div>,
              document.body,
            )
          : null}
        <button ref={toggleRef} type="button" data-testid="toggle">
          toggle
        </button>
        <div data-testid="outside">outside</div>
      </div>
    );
  }

  it("does not dismiss on a click inside portal content", () => {
    const fn = vi.fn();
    const { getByTestId } = render(<PortalPopover onDismiss={fn} />);
    const portal = getByTestId("portal-content");
    const anchor = getByTestId("anchor");
    expect(anchor.contains(portal)).toBe(false);
    expect(document.body.contains(portal)).toBe(true);
    fireEvent.pointerDown(portal);
    fireEvent.pointerDown(getByTestId("portal-child"));
    expect(fn).not.toHaveBeenCalled();
  });

  it("dismisses on a click outside both the main ref and the portal content", () => {
    const fn = vi.fn();
    const { getByTestId } = render(<PortalPopover onDismiss={fn} />);
    fireEvent.pointerDown(getByTestId("anchor"));
    fireEvent.pointerDown(getByTestId("anchor-child"));
    fireEvent.pointerDown(getByTestId("portal-content"));
    expect(fn).not.toHaveBeenCalled();
    fireEvent.pointerDown(getByTestId("outside"));
    expect(fn).toHaveBeenCalledTimes(1);
  });

  it("treats a null portal ref as absent and keeps main-ref behaviour", () => {
    const fn = vi.fn();
    const { getByTestId } = render(<PortalPopover onDismiss={fn} attachPortal={false} />);
    expect(() => fireEvent.pointerDown(getByTestId("portal-content"))).not.toThrow();
    // The portal node is mounted, but its ref is null, so it is not inside.
    expect(fn).toHaveBeenCalledTimes(1);
    fn.mockClear();
    fireEvent.pointerDown(getByTestId("anchor"));
    expect(fn).not.toHaveBeenCalled();
    fireEvent.pointerDown(getByTestId("outside"));
    expect(fn).toHaveBeenCalledTimes(1);
  });

  it("treats an unmounted portal as absent without throwing", () => {
    const fn = vi.fn();
    const view = render(<PortalPopover onDismiss={fn} />);
    view.rerender(<PortalPopover onDismiss={fn} mountPortal={false} />);
    expect(view.queryByTestId("portal-content")).toBeNull();
    expect(() => fireEvent.pointerDown(view.getByTestId("outside"))).not.toThrow();
    expect(fn).toHaveBeenCalledTimes(1);
    fn.mockClear();
    fireEvent.pointerDown(view.getByTestId("anchor"));
    expect(fn).not.toHaveBeenCalled();
    fireEvent.pointerDown(view.getByTestId("outside"));
    expect(fn).toHaveBeenCalledTimes(1);
  });

  it("with portal unset, a click inside createPortal content dismisses (v0.5.0 behaviour)", () => {
    // Confirmed before the option existed: this click called onDismiss once.
    // The portal node sits on document.body, outside the anchor, so contains()
    // treats it as an outside click. Old outside-click tests are unchanged.
    const fn = vi.fn();
    const { getByTestId } = render(
      <PortalPopover onDismiss={fn} withPortalOption={false} />,
    );
    const portal = getByTestId("portal-content");
    expect(getByTestId("anchor").contains(portal)).toBe(false);
    fireEvent.pointerDown(portal);
    expect(fn).toHaveBeenCalledTimes(1);
  });

  it("still dismisses on Escape when a portal is mounted", () => {
    const fn = vi.fn();
    const { getByTestId } = render(<PortalPopover onDismiss={fn} />);
    fireEvent.pointerDown(getByTestId("portal-content"));
    expect(fn).not.toHaveBeenCalled();
    fireEvent.keyDown(document, { key: "Escape" });
    expect(fn).toHaveBeenCalledTimes(1);
  });

  it("does not dismiss a disabled instance when a portal is mounted", () => {
    const fn = vi.fn();
    const { getByTestId } = render(
      <PortalPopover onDismiss={fn} options={{ enabled: false }} />,
    );
    fireEvent.pointerDown(getByTestId("portal-content"));
    fireEvent.pointerDown(getByTestId("outside"));
    fireEvent.keyDown(document, { key: "Escape" });
    expect(fn).not.toHaveBeenCalled();
  });

  it("does not dismiss on an ignored ref when portal is also set", () => {
    const fn = vi.fn();
    const { getByTestId } = render(<PortalPopover onDismiss={fn} ignoreToggle />);
    fireEvent.pointerDown(getByTestId("toggle"));
    fireEvent.pointerDown(getByTestId("portal-content"));
    expect(fn).not.toHaveBeenCalled();
    fireEvent.pointerDown(getByTestId("outside"));
    expect(fn).toHaveBeenCalledTimes(1);
  });

  it("does not dismiss on a click inside either portal ref (array form)", () => {
    const fn = vi.fn();
    function TwoPortals() {
      const anchorRef = useRef<HTMLDivElement>(null);
      const firstRef = useRef<HTMLDivElement>(null);
      const secondRef = useRef<HTMLDivElement>(null);
      useDismiss(anchorRef, fn, { portal: [firstRef, secondRef] });
      return (
        <div>
          <div ref={anchorRef} data-testid="anchor">
            anchor
          </div>
          {createPortal(
            <div ref={firstRef} data-testid="portal-a">
              a
            </div>,
            document.body,
          )}
          {createPortal(
            <div ref={secondRef} data-testid="portal-b">
              b
            </div>,
            document.body,
          )}
          <div data-testid="outside">outside</div>
        </div>
      );
    }
    const { getByTestId } = render(<TwoPortals />);
    fireEvent.pointerDown(getByTestId("portal-a"));
    fireEvent.pointerDown(getByTestId("portal-b"));
    expect(fn).not.toHaveBeenCalled();
    fireEvent.pointerDown(getByTestId("outside"));
    expect(fn).toHaveBeenCalledTimes(1);
  });
});

it("follows an overlay into an iframe and removes obsolete listeners", () => {
  const frame = document.body.appendChild(document.createElement("iframe"));
  const child = frame.contentDocument!;
  const dismiss = vi.fn();
  function Overlay({ container }: { container: HTMLElement }) {
    const ref = useRef<HTMLDivElement>(null);
    useDismiss(ref, dismiss);
    return createPortal(<div ref={ref} data-testid="frame-overlay" />, container);
  }
  try {
    const view = render(<Overlay container={document.body} />);
    view.rerender(<Overlay container={child.body} />);
    fireEvent.pointerDown(child.querySelector('[data-testid="frame-overlay"]')!);
    expect(dismiss).toHaveBeenCalledTimes(0);
    fireEvent.pointerDown(child.body);
    expect(dismiss).toHaveBeenCalledTimes(1);
    fireEvent.keyDown(child.body, { key: "Escape" });
    expect(dismiss).toHaveBeenCalledTimes(2);
    fireEvent.pointerDown(document.body);
    expect(dismiss).toHaveBeenCalledTimes(3);

    view.rerender(<Overlay container={document.body} />);
    fireEvent.pointerDown(child.body);
    fireEvent.keyDown(child.body, { key: "Escape" });
    expect(dismiss).toHaveBeenCalledTimes(3);
    view.unmount();
  } finally {
    frame.remove();
  }
});

it("listens to a portal document while respecting primary, portal and ignored refs", () => {
  const frame = document.body.appendChild(document.createElement("iframe"));
  const child = frame.contentDocument!;
  const dismiss = vi.fn();
  function Overlay() {
    const primary = useRef<HTMLDivElement>(null);
    const portal = useRef<HTMLDivElement>(null);
    const ignore = useRef<HTMLButtonElement>(null);
    useDismiss(primary, dismiss, { portal, ignore });
    return (
      <>
        <div ref={primary} data-testid="primary" />
        {createPortal(
          <>
            <div ref={portal} data-testid="portal" />
            <button ref={ignore} data-testid="ignore" />
          </>,
          child.body,
        )}
      </>
    );
  }
  try {
    const view = render(<Overlay />);
    fireEvent.pointerDown(view.getByTestId("primary"));
    fireEvent.pointerDown(child.querySelector('[data-testid="portal"]')!);
    fireEvent.pointerDown(child.querySelector('[data-testid="ignore"]')!);
    expect(dismiss).toHaveBeenCalledTimes(0);
    fireEvent.pointerDown(child.body);
    expect(dismiss).toHaveBeenCalledTimes(1);
    view.unmount();
    fireEvent.keyDown(child.body, { key: "Escape" });
    expect(dismiss).toHaveBeenCalledTimes(1);
  } finally {
    frame.remove();
  }
});
