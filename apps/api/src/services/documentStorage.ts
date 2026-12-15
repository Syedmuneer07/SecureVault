import { createHash } from "node:crypto";
import { GetObjectCommand, PutObjectCommand, ListObjectsV2Command } from "@aws-sdk/client-s3";
import { r2Client, R2_BUCKET as Bucket } from "../config/r2.js";
import { deleteObject } from "./r2Storage.service.js";

export const binary = "application/octet-stream";

async function read(Key: string, size: number) {
  const result = await r2Client.send(new GetObjectCommand({ Bucket, Key }),
    { abortSignal: AbortSignal.timeout(60_000) });
  if (!result.Body || result.ContentLength !== size || result.ContentType !== binary) {
    if (result.Body && "destroy" in result.Body) result.Body.destroy();
    throw new Error("Invalid object");
  }
  return result.Body.transformToByteArray();
}

export async function finalize(stage: string, target: string, size: number, digest: string) {
  const verify = (bytes: Uint8Array) => {
    if (bytes.length !== size || createHash("sha256").update(bytes).digest("base64") !== digest)
      throw new Error("Integrity check failed");
  };
  // Never copy by staging key after verification. The PUT capability can be replayed.
  const Body = await read(stage, size);
  verify(Body);
  await r2Client.send(new PutObjectCommand({ Bucket, Key: target, Body, ContentType: binary }),
    { abortSignal: AbortSignal.timeout(60_000) });
  verify(await read(target, size));
}

// Also covers late PUT replays and crashes between R2 writes and Mongo commits.
export async function sweepStaging() {
  let token: string | undefined;
  do {
    const batch = await r2Client.send(new ListObjectsV2Command({
      Bucket, Prefix: "sv1/stage/", ContinuationToken: token,
    }));
    for (const item of batch.Contents ?? []) {
      const key = item.Key;
      if (!key || !/^sv1\/stage\/[0-9a-f-]{36}$/.test(key) ||
          !item.LastModified || item.LastModified.getTime() > Date.now() - 86400000) continue;
      await deleteObject(key);
    }
    token = batch.NextContinuationToken;
  } while (token);
}
