import { z } from "zod";

const objectIdRegex = /^[0-9a-fA-F]{24}$/;

const slugRegex = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

// Boolean validation for FormData values
const booleanSchema = z.preprocess((value) => {
    if (typeof value === "string") {
        const normalized = value.trim().toLowerCase();

        if (["true", "1", "yes"].includes(normalized)) return true;
        if (["false", "0", "no"].includes(normalized)) return false;
    }

    return value;
}, z.boolean().optional());

// Display order validation
const displayOrderSchema = z.preprocess((value) => {
    if (value === "" || value === undefined || value === null) {
        return undefined;
    }

    return Number(value);
}, z.number().int("Display order must be an integer").min(0, "Display order cannot be negative").optional());

// Category ObjectId validation
const categorySchema = z.string().regex(objectIdRegex, "Invalid category ID");

// Rice Variety ObjectId validation
const riceVarietySchema = z.preprocess((value) => {
    if (typeof value === "string") {
        const trimmed = value.trim();
        if (trimmed === "" || trimmed.toLowerCase() === "null") {
            return null;
        }
        return trimmed;
    }
    return value;
}, z.union([z.string().regex(objectIdRegex, "Invalid Rice Variety ID"), z.null()]).optional());

// Tags validation
const tagsSchema = z.preprocess(
    (value) => {
        if (typeof value === "string") {
            const trimmedValue = value.trim();

            if (!trimmedValue) return [];

            try {
                const parsed = JSON.parse(trimmedValue);

                if (Array.isArray(parsed)) return parsed;
            } catch {
                // Treat non-JSON strings as comma-separated tags.
            }

            return trimmedValue
                .split(",")
                .map((tag) => tag.trim())
                .filter(Boolean);
        }

        return value;
    },
    z
        .array(
            z
                .string()
                .trim()
                .min(1, "Tag cannot be empty")
                .max(50, "Tag cannot exceed 50 characters"),
        )
        .max(30, "Maximum 30 tags are allowed")
        .optional(),
);

// SEO validation
const seoSchema = z.preprocess(
    (value) => {
        if (typeof value === "string") {
            try {
                return JSON.parse(value);
            } catch {
                return value;
            }
        }

        return value;
    },
    z
        .object({
            metaTitle: z
                .string()
                .trim()
                .max(70, "Meta title cannot exceed 70 characters")
                .optional(),

            metaDescription: z
                .string()
                .trim()
                .max(160, "Meta description cannot exceed 160 characters")
                .optional(),

            keywords: z.preprocess(
                (value) => {
                    if (typeof value === "string") {
                        return value
                            .split(",")
                            .map((keyword) => keyword.trim())
                            .filter(Boolean);
                    }

                    return value;
                },
                z
                    .array(
                        z
                            .string()
                            .trim()
                            .min(1, "Keyword cannot be empty")
                            .max(50, "Keyword cannot exceed 50 characters"),
                    )
                    .max(20, "Maximum 20 SEO keywords are allowed")
                    .optional(),
            ),
        })
        .optional(),
);

// Gallery image removal validation
const removeGalleryImagesSchema = z.preprocess(
    (value) => {
        if (typeof value === "string") {
            const trimmedValue = value.trim();

            if (!trimmedValue) return [];

            try {
                const parsed = JSON.parse(trimmedValue);

                if (Array.isArray(parsed)) return parsed;
            } catch {
                // Treat as a single public ID.
            }

            return [trimmedValue];
        }

        return value;
    },
    z
        .array(
            z
                .string()
                .trim()
                .min(1, "Gallery image public ID is required")
                .max(255, "Gallery image public ID is too long"),
        )
        .max(50, "Maximum 50 gallery images can be removed at once")
        .optional(),
);

// Main image removal validation
const removeMainImageSchema = booleanSchema;

// Packaging Options for product 
const packagingOptionsSchema = z.preprocess(
    (value) => {
        if (value === undefined) return undefined;

        if (value === null || value === "") return [];

        if (Array.isArray(value)) return value;

        if (typeof value === "string") {
            try {
                const parsed = JSON.parse(value);

                if (Array.isArray(parsed)) {
                    return parsed;
                }
            } catch {
                return value
                    .split(",")
                    .map((id) => id.trim())
                    .filter(Boolean);
            }
        }

        return value;
    },
    z
        .array(z.string().regex(objectIdRegex, "Invalid Packaging ID"))
        .refine(
            (ids) => new Set(ids).size === ids.length,
            "Duplicate Packaging IDs are not allowed",
        ),
);

// Common Product Fields
const productBaseSchema = z.object({
    name: z
        .string()
        .trim()
        .min(2, "Product name must be at least 2 characters")
        .max(150, "Product name cannot exceed 150 characters"),

    slug: z
        .string()
        .trim()
        .min(2, "Slug must be at least 2 characters")
        .max(160, "Slug cannot exceed 160 characters")
        .regex(slugRegex, "Slug can only contain lowercase letters, numbers and hyphens")
        .optional(),

    productCode: z.string().trim().max(50, "Product code cannot exceed 50 characters").optional(),

    category: categorySchema,

    riceVariety: riceVarietySchema,

    packagingOptions: packagingOptionsSchema.optional(),

    shortDescription: z
        .string()
        .trim()
        .max(300, "Short description cannot exceed 300 characters")
        .optional(),

    description: z
        .string()
        .trim()
        .max(5000, "Description cannot exceed 5000 characters")
        .optional(),

    status: z.enum(["draft", "published", "archived"]).optional(),

    isFeatured: booleanSchema,

    displayOrder: displayOrderSchema,

    tags: tagsSchema,

    seo: seoSchema,

    removeMainImage: removeMainImageSchema,

    removeGalleryImages: removeGalleryImagesSchema,
});


// Create Product
export const createProductSchema = z.object({
    body: productBaseSchema,
});

// Update Product
// No empty-body refinement here because image-only updates
// are also allowed through Multer.
export const updateProductSchema = z.object({
    body: productBaseSchema.partial(),

    params: z.object({
        id: z.string().regex(objectIdRegex, "Invalid product ID"),
    }),
});

// Product ID validation
export const productIdSchema = z.object({
    params: z.object({
        id: z.string().regex(objectIdRegex, "Invalid product ID"),
    }),
});

// Admin Product Listing Query
export const getProductsQuerySchema = z.object({
    query: z.object({
        page: z.coerce.number().int().min(1).default(1),

        limit: z.coerce.number().int().min(1).max(100).default(10),

        search: z.string().trim().max(100).optional(),

        category: z.string().regex(objectIdRegex, "Invalid category ID").optional(),

        status: z.enum(["draft", "published", "archived"]).optional(),

        isFeatured: z.enum(["true", "false"]).optional(),

        sortBy: z
            .enum(["createdAt", "updatedAt", "name", "displayOrder", "status"])
            .default("createdAt"),

        order: z.enum(["asc", "desc"]).default("desc"),
    }),
});

// Public Product Listing Query
export const publicProductsQuerySchema = z.object({
    query: z.object({
        page: z.coerce.number().int().min(1).default(1),

        limit: z.coerce.number().int().min(1).max(100).default(12),

        search: z.string().trim().max(100).optional(),

        category: z.string().regex(objectIdRegex, "Invalid category ID").optional(),

        featured: z.enum(["true", "false"]).optional(),

        sortBy: z.enum(["createdAt", "name", "displayOrder"]).default("displayOrder"),

        order: z.enum(["asc", "desc"]).default("asc"),
    }),
});

// Public Product Slug Validation
export const publicProductSlugSchema = z.object({
    params: z.object({
        slug: z
            .string()
            .trim()
            .min(2, "Invalid product slug")
            .max(160, "Product slug is too long")
            .regex(slugRegex, "Invalid product slug"),
    }),
});
