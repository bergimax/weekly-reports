// @vitest-environment jsdom
import { act } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { PdfViewerInner as PdfViewer } from "@/components/pdf-viewer-inner";

// React's act() needs this set explicitly outside of Jest's jsdom preset.
(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

type CapturedDocumentProps = {
  onLoadSuccess: (result: { numPages: number }) => void;
  onLoadError: (error: Error) => void;
};

let captured: CapturedDocumentProps | undefined;

vi.mock("react-pdf", () => ({
  Document: (props: any) => {
    captured = props;
    return <div data-testid="document">{props.children}</div>;
  },
  Page: ({ pageNumber }: { pageNumber: number }) => (
    <div data-testid={`page-${pageNumber}`} />
  ),
  pdfjs: { GlobalWorkerOptions: {} },
}));

beforeEach(() => {
  captured = undefined;
});

afterEach(() => {
  cleanup();
});

describe("PdfViewer", () => {
  it("shows a loading state before the document resolves", () => {
    render(<PdfViewer url="https://example.com/a.pdf" />);
    expect(screen.getByRole("status").textContent).toMatch(/caricamento/i);
  });

  it("renders one Page per numPages once loading succeeds", () => {
    render(<PdfViewer url="https://example.com/a.pdf" />);

    act(() => {
      captured!.onLoadSuccess({ numPages: 3 });
    });

    expect(screen.queryByRole("status")).toBeNull();
    expect(screen.getByTestId("page-1")).toBeTruthy();
    expect(screen.getByTestId("page-2")).toBeTruthy();
    expect(screen.getByTestId("page-3")).toBeTruthy();
  });

  it("shows a clear error message when loading fails (e.g. expired URL)", () => {
    render(<PdfViewer url="https://example.com/a.pdf" />);

    act(() => {
      captured!.onLoadError(new Error("Missing PDF"));
    });

    expect(screen.getByRole("alert").textContent).toMatch(/scaduto/i);
  });

  it("offers a refresh button on error only when onRequestRefresh is provided, and calls it on click", () => {
    const onRequestRefresh = vi.fn();
    render(<PdfViewer url="https://example.com/a.pdf" onRequestRefresh={onRequestRefresh} />);

    act(() => {
      captured!.onLoadError(new Error("expired"));
    });

    const button = screen.getByRole("button", { name: /nuovo link/i });
    fireEvent.click(button);
    expect(onRequestRefresh).toHaveBeenCalledOnce();
  });

  it("does not render a refresh button on error when onRequestRefresh is not provided", () => {
    render(<PdfViewer url="https://example.com/a.pdf" />);

    act(() => {
      captured!.onLoadError(new Error("expired"));
    });

    expect(screen.queryByRole("button")).toBeNull();
  });

  it("returns to the loading state when the url prop changes (refresh landed)", () => {
    const { rerender } = render(<PdfViewer url="https://example.com/a.pdf" />);

    act(() => {
      captured!.onLoadError(new Error("expired"));
    });
    expect(screen.getByRole("alert")).toBeTruthy();

    rerender(<PdfViewer url="https://example.com/a-fresh.pdf" />);

    expect(screen.getByRole("status").textContent).toMatch(/caricamento/i);
    expect(screen.queryByRole("alert")).toBeNull();
  });
});
