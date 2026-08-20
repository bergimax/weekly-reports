// @vitest-environment jsdom
import { act } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { UploadForm } from "@/app/groups/[groupId]/submit/upload-form";
import type { UploadClient } from "@/lib/upload-client";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

afterEach(() => {
  cleanup();
});

function makeFile(name: string, type: string): File {
  return new File(["content"], name, { type });
}

function fileInput(): HTMLInputElement {
  return screen.getByLabelText(/seleziona file/i) as HTMLInputElement;
}

describe("UploadForm", () => {
  it("rejects an invalid file type immediately, without calling the upload client", async () => {
    const client: UploadClient = {
      requestUploadUrl: vi.fn(),
      putFile: vi.fn(),
      completeSubmission: vi.fn(),
    };
    render(<UploadForm cycleId="cycle-1" existingSubmission={null} uploadClient={client} />);

    await act(async () => {
      fireEvent.change(fileInput(), {
        target: { files: [makeFile("virus.exe", "application/octet-stream")] },
      });
    });

    expect(screen.getByRole("alert").textContent).toMatch(/pdf o word/i);
    expect(client.requestUploadUrl).not.toHaveBeenCalled();
  });

  it("goes through upload -> complete and shows a success confirmation", async () => {
    const client: UploadClient = {
      requestUploadUrl: vi.fn(async () => ({
        uploadUrl: "https://signed.example/upload",
        objectPath: "submissions/cycle-1/submission.pdf",
      })),
      putFile: vi.fn(async (_url, _file, _ct, onProgress) => {
        onProgress(50);
        onProgress(100);
      }),
      completeSubmission: vi.fn(async () => ({ submittedAt: "2026-08-20T10:00:00.000Z" })),
    };
    render(<UploadForm cycleId="cycle-1" existingSubmission={null} uploadClient={client} />);

    await act(async () => {
      fireEvent.change(fileInput(), {
        target: { files: [makeFile("report.pdf", "application/pdf")] },
      });
    });

    await waitFor(() => {
      expect(screen.getByRole("status").textContent).toMatch(/consegna effettuata con successo/i);
    });
    expect(client.requestUploadUrl).toHaveBeenCalledWith("cycle-1", "PDF");
    expect(client.completeSubmission).toHaveBeenCalledWith(
      "cycle-1",
      "PDF",
      "submissions/cycle-1/submission.pdf",
    );
  });

  it("shows a clear error message when the upload URL request fails (e.g. network error)", async () => {
    const client: UploadClient = {
      requestUploadUrl: vi.fn(async () => {
        throw new Error("Errore di rete durante il caricamento.");
      }),
      putFile: vi.fn(),
      completeSubmission: vi.fn(),
    };
    render(<UploadForm cycleId="cycle-1" existingSubmission={null} uploadClient={client} />);

    await act(async () => {
      fireEvent.change(fileInput(), {
        target: { files: [makeFile("report.pdf", "application/pdf")] },
      });
    });

    await waitFor(() => {
      expect(screen.getByRole("alert").textContent).toMatch(/errore di rete/i);
    });
  });

  it("warns that a new upload will replace an existing submission", () => {
    render(
      <UploadForm
        cycleId="cycle-1"
        existingSubmission={{ fileType: "PDF", submittedAt: "2026-08-15T10:00:00.000Z" }}
        uploadClient={{ requestUploadUrl: vi.fn(), putFile: vi.fn(), completeSubmission: vi.fn() }}
      />,
    );

    expect(screen.getByText(/sostituirà/i)).toBeTruthy();
  });
});
