import crypto from "crypto";
import fs from "fs";
import multer from "multer";
import path from "path";

const tempDir = path.resolve("public/temp");
fs.mkdirSync(tempDir, { recursive: true });

const ALLOWED_MIME_TYPES = new Set([
    "image/jpeg",
    "image/jpg",
    "image/pjpeg",
    "image/png",
    "image/x-png",
    "image/webp",
    "image/avif",
    "image/gif",
]);

const ALLOWED_EXTENSIONS = new Set([".jpg", ".jpeg", ".jfif", ".png", ".webp", ".avif", ".gif"]);

const sanitizeExtension = (originalname) => {
    const ext = path.extname(originalname || "").toLowerCase();
    return ALLOWED_EXTENSIONS.has(ext) ? ext : "";
};

const storage = multer.diskStorage({
    destination: (req, file, cb) => {
        cb(null, tempDir);
    },
    filename: (req, file, cb) => {
        const ext = sanitizeExtension(file.originalname);
        const uniqueName = `${Date.now()}-${crypto.randomUUID()}${ext}`;
        cb(null, uniqueName);
    },
});

const fileFilter = (req, file, cb) => {
    const mimetype = (file.mimetype || "").toLowerCase().trim();
    const ext = sanitizeExtension(file.originalname);

    if (!ALLOWED_MIME_TYPES.has(mimetype) || !ext) {
        const error = new Error(
            `Only JPEG, PNG, WebP, AVIF, and GIF image files are allowed (received: ${mimetype || "unknown"}, ${file.originalname || "no-name"})`,
        );
        error.statusCode = 400;
        return cb(error);
    }

    return cb(null, true);
};

export const upload = multer({
    storage,
    fileFilter,
    limits: {
        fileSize: 5 * 1024 * 1024,
        files: 11,
        fields: 20,
        parts: 35, 
    },
});
