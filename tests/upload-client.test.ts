import { describe, expect, it } from "vitest";
import { detectFileType } from "@/lib/upload-client";

function makeFile(name: string, type: string): File {
  return new File(["content"], name, { type });
}

describe("detectFileType", () => {
  it("detects PDF by MIME type", () => {
    expect(detectFileType(makeFile("report.pdf", "application/pdf"))).toBe("PDF");
  });

  it("detects PDF by extension when the MIME type is missing", () => {
    expect(detectFileType(makeFile("report.PDF", ""))).toBe("PDF");
  });

  it("detects DOCX by MIME type", () => {
    expect(
      detectFileType(
        makeFile(
          "report.docx",
          "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
        ),
      ),
    ).toBe("DOCX");
  });

  it("detects DOCX by extension when the MIME type is missing", () => {
    expect(detectFileType(makeFile("report.docx", ""))).toBe("DOCX");
  });

  it("rejects anything else", () => {
    expect(detectFileType(makeFile("report.exe", "application/octet-stream"))).toBeNull();
    expect(detectFileType(makeFile("report.doc", "application/msword"))).toBeNull();
  });
});
