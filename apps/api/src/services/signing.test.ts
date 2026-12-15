import { expect, it, vi } from "vitest";
import { generateUploadUrl } from "./r2Storage.service.js";

vi.mock("../config/env.js", () => ({ default: {
  r2AccountId: "dummy", r2AccessKeyId: "dummy", r2SecretAccessKey: "dummy",
  r2BucketName: "fixture", r2PresignedUrlExpiry: 300,
} }));

it("binds staging PUT length and content type in the SDK signature without network access", async () => {
  const url = new URL(await generateUploadUrl("sv1/stage/fixture", 21));
  const signed = url.searchParams.get("X-Amz-SignedHeaders")?.split(";");
  expect(signed).toEqual(expect.arrayContaining(["content-length", "content-type", "host"]));
  expect(url.searchParams.get("X-Amz-Expires")).toBe("300");
});
