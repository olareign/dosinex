import { afterEach, describe, expect, it, vi } from "vitest";
import { UPLOAD_RULES } from "@/content/uploads";
import { prepareFile, uploadFile } from "./upload-client";

const MB = 1024 * 1024;
const file = (name: string, type: string, size = 1000) => new File([new Uint8Array(size)], name, { type });
const small = async () => new Blob([new Uint8Array(500)], { type: "image/jpeg" });
const cannotDecode = async () => {
  throw new Error("The source image could not be decoded.");
};

describe("prepareFile", () => {
  it("leaves an ordinary photo exactly as it is", async () => {
    const shrink = vi.fn(small);
    const f = file("me.jpg", "image/jpeg");
    expect(await prepareFile(f, "image", shrink)).toBe(f);
    expect(shrink).not.toHaveBeenCalled();
  });

  it("goes by the file name when the browser gives no type", async () => {
    const f = file("ME.JPG", "");
    expect(await prepareFile(f, "image", small)).toBe(f);
  });

  it("makes a photo over the limit smaller instead of refusing it", async () => {
    const out = await prepareFile(file("big.png", "image/png", 11 * MB), "image", small);
    expect([out.name, out.type, out.size]).toEqual(["big.jpg", "image/jpeg", 500]);
  });

  it("turns an iPhone photo into a JPG when the browser can read it", async () => {
    const out = await prepareFile(file("IMG_0012.HEIC", "image/heic"), "image", small);
    expect([out.name, out.type]).toEqual(["IMG_0012.jpg", "image/jpeg"]);
  });

  it("sends an iPhone photo as it is when the browser can't read it, for the image service to convert", async () => {
    const f = file("IMG_0012.HEIC", "");
    expect(await prepareFile(f, "image", cannotDecode)).toBe(f);
  });

  it("says what to do when a big photo can't be made smaller", async () => {
    await expect(prepareFile(file("big.heic", "image/heic", 11 * MB), "image", cannotDecode)).rejects.toThrow(
      /too large.*10 MB/i,
    );
    const stillBig = async () => new Blob([new Uint8Array(10 * MB + 1)], { type: "image/jpeg" });
    await expect(prepareFile(file("big.jpg", "image/jpeg", 11 * MB), "image", stillBig)).rejects.toThrow(/too large/i);
  });

  it("never opens an enormous file in the browser", async () => {
    const shrink = vi.fn(small);
    await expect(prepareFile(file("huge.jpg", "image/jpeg", 61 * MB), "image", shrink)).rejects.toThrow(/too large/i);
    expect(shrink).not.toHaveBeenCalled();
  });

  it("still refuses other files, an empty file, and a PDF over the limit", async () => {
    await expect(prepareFile(file("a.svg", "image/svg+xml"), "image", small)).rejects.toThrow(/can't be used/i);
    await expect(prepareFile(file("a.pdf", "application/pdf"), "image", small)).rejects.toThrow(/can't be used/i);
    await expect(prepareFile(file("photo", ""), "image", small)).rejects.toThrow(/can't be used/i);
    await expect(prepareFile(file("page.html", "text/html"), "document", small)).rejects.toThrow(/can't be used/i);
    await expect(prepareFile(file("a.jpg", "image/jpeg", 0), "image", small)).rejects.toThrow(/empty/i);
    await expect(prepareFile(file("a.pdf", "application/pdf", 11 * MB), "document", small)).rejects.toThrow(/large/i);
  });
});

describe("the file picker", () => {
  it("offers iPhone photos by type and by extension", () => {
    for (const kind of ["image", "document"] as const) {
      expect(UPLOAD_RULES[kind].accept).toContain("image/heic");
      expect(UPLOAD_RULES[kind].accept).toContain(".heic");
    }
  });
});

describe("uploadFile", () => {
  afterEach(() => vi.unstubAllGlobals());

  const stub = (secure_url: string) =>
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: string) =>
        url === "/api/upload"
          ? Response.json({ uploadUrl: "https://up.example", apiKey: "k", signature: "s", fields: { folder: "f" } })
          : Response.json({ secure_url }),
      ),
    );

  it("returns an address every browser can show for an iPhone photo", async () => {
    stub("https://res.cloudinary.com/c/image/upload/v1/dosinex/ada/images/img_1.heic");
    const url = await uploadFile(file("IMG_1.HEIC", "image/heic"), { slug: "ada", folder: "images", kind: "image" });
    expect(url).toBe("https://res.cloudinary.com/c/image/upload/v1/dosinex/ada/images/img_1.jpg");
  });

  it("returns any other address unchanged", async () => {
    stub("https://res.cloudinary.com/c/image/upload/v1/dosinex/ada/certificates/c.pdf");
    const url = await uploadFile(file("c.pdf", "application/pdf"), {
      slug: "ada",
      folder: "certificates",
      kind: "document",
    });
    expect(url).toMatch(/c\.pdf$/);
  });
});
