import {
    PutObjectCommand,
    GetObjectCommand,
    DeleteObjectCommand,
    HeadObjectCommand,
    ListObjectsV2Command,
  } from "@aws-sdk/client-s3";
  
  import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
  
  import { r2Client, R2_BUCKET } from "../config/r2.js";
  import env from "../config/env.js";
  
  // Generate upload URL
  export const generateUploadUrl = async (
    objectKey: string,
    size?: number
  ): Promise<string> => {
    const command = new PutObjectCommand({
      Bucket: R2_BUCKET,
      Key: objectKey,
      ContentLength: size,
      ContentType: "application/octet-stream",
    });
  
    return getSignedUrl(r2Client, command, {
      expiresIn: env.r2PresignedUrlExpiry,
      signableHeaders: new Set(["content-type", "content-length"]),
    });
  };
  
  // Generate download URL
  export const generateDownloadUrl = async (
    objectKey: string
  ): Promise<string> => {
    const command = new GetObjectCommand({
      Bucket: R2_BUCKET,
      Key: objectKey,
    });
  
    return getSignedUrl(r2Client, command, {
      expiresIn: env.r2PresignedUrlExpiry,
    });
  };
  
  // Get object metadata
  export const getObjectMetadata = async (
    objectKey: string
  ) => {
    return r2Client.send(
      new HeadObjectCommand({
        Bucket: R2_BUCKET,
        Key: objectKey,
      })
    );
  };
  
  // Delete an object
  export const deleteObject = async (
    objectKey: string
  ): Promise<void> => {
    await r2Client.send(
      new DeleteObjectCommand({
        Bucket: R2_BUCKET,
        Key: objectKey,
      })
    );
  };
  
  // Test storage connectivity
  export const checkR2Connection = async (): Promise<void> => {
    await r2Client.send(
      new ListObjectsV2Command({
        Bucket: R2_BUCKET,
        MaxKeys: 1,
      })
    );
  
    console.log("Cloudflare R2 connected successfully");
  };