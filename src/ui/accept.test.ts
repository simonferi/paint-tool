import { describe, expect, it } from "vitest";
import { acceptsFile } from "./accept";

const imageAccept = "image/*,.jpg,.jpeg,.png,.webp";

describe("acceptsFile", () => {
  it("accepts a file by its MIME type", () => {
    expect(acceptsFile({ name: "photo.jpeg", type: "image/jpeg" }, imageAccept)).toBe(true);
    expect(acceptsFile({ name: "scan", type: "image/tiff" }, imageAccept)).toBe(true);
    expect(acceptsFile({ name: "map.png", type: "image/png" }, "image/png")).toBe(true);
  });

  it("accepts a listed extension when the MIME type is empty", () => {
    expect(acceptsFile({ name: "Reference.PNG", type: "" }, imageAccept)).toBe(true);
  });

  it("rejects a file that matches neither", () => {
    expect(acceptsFile({ name: "notes.txt", type: "text/plain" }, imageAccept)).toBe(false);
    expect(acceptsFile({ name: "archive.png.zip", type: "" }, imageAccept)).toBe(false);
    expect(acceptsFile({ name: "photo.jpeg", type: "image/jpeg" }, "image/png")).toBe(false);
  });

  it("accepts anything when the list is empty", () => {
    expect(acceptsFile({ name: "notes.txt", type: "text/plain" }, "")).toBe(true);
  });
});
