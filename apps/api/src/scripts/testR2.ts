import { randomUUID } from "node:crypto";

import {
    generateUploadUrl,
    generateDownloadUrl,
    getObjectMetadata,
    deleteObject,
} from "../services/r2Storage.service.js";

const testR2 = async () => {
    const objectKey = `tests/${randomUUID()}.bin`;

    const content = "SecureVault R2 test successful";

    try {
        // Step 1: Generate upload URL
        const uploadUrl = await generateUploadUrl(objectKey);

        console.log("Upload URL generated");

        // Step 2: Upload test content
        const uploadResponse = await fetch(uploadUrl, {
            method: "PUT",
            headers: {
                "Content-Type": "application/octet-stream",
            },
            body: content,
        });

        if (!uploadResponse.ok) {
            throw new Error(
                `Upload failed: ${uploadResponse.status}`
            );
        }

        console.log("Test file uploaded successfully");

        // Step 3: Verify object metadata
        const metadata = await getObjectMetadata(objectKey);

        console.log("File size:", metadata.ContentLength);

        if (metadata.ContentLength !== Buffer.byteLength(content)) {
            throw new Error("File size mismatch");
        }

        // Step 4: Generate download URL
        const downloadUrl = await generateDownloadUrl(objectKey);

        console.log("Download URL generated");

        // Step 5: Download the test file
        const downloadResponse = await fetch(downloadUrl);

        if (!downloadResponse.ok) {
            throw new Error(
                `Download failed: ${downloadResponse.status}`
            );
        }

        const downloadedContent = await downloadResponse.text();

        if (downloadedContent !== content) {
            throw new Error("Downloaded content mismatch");
        }

        console.log("Downloaded content matches");

        // Step 6: Verify private access
        const unsignedUrl = new URL(downloadUrl);

        unsignedUrl.search = "";

        const unsignedResponse = await fetch(unsignedUrl, {
            method: "GET",
            redirect: "manual",
        });

        const responseBody = await unsignedResponse.text();

        console.log(
            "Unsigned request status:",
            unsignedResponse.status
        );

        console.log("Unsigned response:", responseBody);

        const isAuthorizationError =
            unsignedResponse.status === 400 &&
            responseBody.includes("<Code>InvalidArgument</Code>") &&
            responseBody.includes("<Message>Authorization</Message>");

        if (
            unsignedResponse.status === 401 ||
            unsignedResponse.status === 403 ||
            isAuthorizationError
        ) {
            console.log("Unsigned access denied successfully");
        } else {
            throw new Error(
                `Private access verification failed: ${unsignedResponse.status}`
            );
        }

    } finally {
        // Step 7: Clean up test object
        await deleteObject(objectKey);

        console.log("Test file removed");
    }

    console.log("All R2 tests passed");
};

testR2().catch((error) => {
    console.error(
        "R2 test failed:",
        error instanceof Error
            ? error.message
            : "Unknown error"
    );

    process.exitCode = 1;
});