import { v2 as cloudinary } from "cloudinary";
import fs from "fs/promises";
import path from "path";
import sharp from "sharp";
import { randomUUID } from "crypto";
import { ApiError } from "./ApiError.js";
import HttpStatus from "./HttpStatus.js";

cloudinary.config({
    cloud_name: process.env.CLOUDINARY_CLOUD_NAME,
    api_key: process.env.CLOUDINARY_API_KEY,
    api_secret: process.env.CLOUDINARY_API_SECRET,
});

const uploadOnCloudinary = async (localFilePath, folder = "users") => {
    if (!localFilePath) {
        return null;
    }

    let webpFilePath;

    try {
        const directory = path.dirname(localFilePath);

        webpFilePath = path.join(directory, `${randomUUID()}.webp`);

        // Convert image to WebP
        await sharp(localFilePath, {
            failOn: "error",
            limitInputPixels: 40000000,
        })
            .rotate()
            .webp({
                quality: 82,
                effort: 5,
            })
            .toFile(webpFilePath);

        // Upload WebP to Cloudinary
        const response = await cloudinary.uploader.upload(webpFilePath, {
            resource_type: "image",
            format: "webp",
            folder,
            use_filename: false,
            unique_filename: true,
            overwrite: false,
        });

        return {
            url: response.secure_url,
            publicId: response.public_id,
            format: response.format,
            width: response.width,
            height: response.height,
        };
    } catch (error) {
        throw new ApiError(HttpStatus.INTERNAL_SERVER_ERROR, "Image upload failed");
    } finally {
        await Promise.all(
            [localFilePath, webpFilePath]
                .filter(Boolean)
                .map((filePath) => fs.unlink(filePath).catch(() => {})),
        );
    }
};

const deleteFromCloudinary = async (publicId) => {
    if (!publicId) {
        return null;
    }

    const response = await cloudinary.uploader.destroy(publicId, {
        resource_type: "image",
        invalidate: true,
    });

    return response;
};

export { uploadOnCloudinary, deleteFromCloudinary };
