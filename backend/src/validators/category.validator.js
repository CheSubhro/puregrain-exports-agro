import { z } from "zod";

const objectIdRegex = /^[0-9a-fA-F]{24}$/;

// Convert FormData boolean strings into actual booleans
const booleanSchema = z.preprocess((value) => {
    if (typeof value === "string") {
        const normalized = value.trim().toLowerCase();

        if (["true", "1", "yes"].includes(normalized)) return true;
        if (["false", "0", "no"].includes(normalized)) return false;
    }

    return value;
}, z.boolean().optional());

// Convert FormData number strings into numbers
const displayOrderSchema = z.preprocess((value) => {
    if (value === "" || value === undefined || value === null) {
        return undefined;
    }

    return Number(value);
}, z.number().int("Display order must be an integer").min(0, "Display order cannot be negative").optional());

// Convert empty parent category into null
const parentCategorySchema = z.preprocess((value) => {
    if (value === "" || value === "null") return null;

    return value;
}, z.string().regex(objectIdRegex, "Invalid parent category ID").nullable().optional());

// Parse SEO JSON from FormData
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

// Category base schema
const categoryBaseSchema = z.object({
    name: z
        .string()
        .trim()
        .min(2, "Category name must be at least 2 characters")
        .max(100, "Category name cannot exceed 100 characters"),

    slug: z
        .string()
        .trim()
        .min(2, "Slug must be at least 2 characters")
        .max(120, "Slug cannot exceed 120 characters")
        .regex(
            /^[a-z0-9]+(?:-[a-z0-9]+)*$/,
            "Slug can only contain lowercase letters, numbers and hyphens",
        )
        .optional(),

    description: z
        .string()
        .trim()
        .max(2000, "Description cannot exceed 2000 characters")
        .optional(),

    shortDescription: z
        .string()
        .trim()
        .max(300, "Short description cannot exceed 300 characters")
        .optional(),

    parentCategory: parentCategorySchema,

    displayOrder: displayOrderSchema,

    isFeatured: booleanSchema,

    status: z.enum(["draft", "active", "inactive"]).optional(),

    seo: seoSchema,
});

// Create Category
export const createCategorySchema = z.object({
    body: categoryBaseSchema.extend({
        name: categoryBaseSchema.shape.name,
    }),
});

// Update Category
export const updateCategorySchema = z.object({
    body: categoryBaseSchema.partial().refine((data) => Object.keys(data).length > 0, {
        message: "At least one field is required to update category",
    }),

    params: z.object({
        id: z.string().regex(objectIdRegex, "Invalid category ID"),
    }),
});

// Category ID
export const categoryIdSchema = z.object({
    params: z.object({
        id: z.string().regex(objectIdRegex, "Invalid category ID"),
    }),
});

// Get All Categories - Admin
export const getCategoriesQuerySchema = z.object({
    query: z.object({
        page: z.coerce.number().int().min(1).default(1),

        limit: z.coerce.number().int().min(1).max(100).default(10),

        search: z.string().trim().max(100).optional(),

        status: z.enum(["draft", "active", "inactive"]).optional(),

        parentCategory: z
            .union([
                z.literal("null"),
                z.string().regex(objectIdRegex, "Invalid parent category ID"),
            ])
            .optional(),

        isFeatured: z.enum(["true", "false"]).optional(),

        sortBy: z
            .enum(["createdAt", "updatedAt", "name", "displayOrder", "status"])
            .default("createdAt"),

        order: z.enum(["asc", "desc"]).default("desc"),
    }),
});

// Public Category Query
export const publicCategoriesQuerySchema = z.object({
    query: z.object({
        featured: z.enum(["true", "false"]).optional(),

        parentCategory: z
            .union([
                z.literal("null"),
                z.string().regex(objectIdRegex, "Invalid parent category ID"),
            ])
            .optional(),
    }),
});

// Public Category Slug
export const publicCategorySlugSchema = z.object({
    params: z.object({
        slug: z
            .string()
            .trim()
            .min(2, "Invalid category slug")
            .max(120, "Category slug is too long")
            .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, "Invalid category slug"),
    }),
});
