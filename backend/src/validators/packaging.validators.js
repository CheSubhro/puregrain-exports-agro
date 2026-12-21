import { z } from "zod";

// ObjectId Validation
const objectIdRegex = /^[0-9a-fA-F]{24}$/;

// Slug Validation
const slugRegex = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

// Boolean Preprocessing
const booleanSchema = z.preprocess((value) => {
    if (typeof value === "boolean") return value;

    if (typeof value === "string") {
        const normalized = value.toLowerCase().trim();

        if (normalized === "true") return true;
        if (normalized === "false") return false;
    }

    return value;
}, z.boolean());

// Number Preprocessing
const numberSchema = z.preprocess((value) => {
    if (value === "" || value === null || value === undefined) {
        return undefined;
    }

    if (typeof value === "string") {
        return Number(value);
    }

    return value;
}, z.number());

// Positive Number
const positiveNumberSchema = numberSchema.pipe(
    z.number().positive("Value must be greater than zero"),
);

// Display Order
const displayOrderSchema = z.preprocess(
    (value) => {
        if (value === "" || value === undefined) return 0;
        return typeof value === "string" ? Number(value) : value;
    },
    z.number().int().min(0, "Display order cannot be negative"),
);

// String Array
const stringArraySchema = z.preprocess(
    (value) => {
        if (value === undefined || value === null || value === "") {
            return [];
        }

        if (Array.isArray(value)) return value;

        if (typeof value === "string") {
            try {
                const parsed = JSON.parse(value);

                if (Array.isArray(parsed)) return parsed;
            } catch {
                // Support comma-separated values
            }

            return value
                .split(",")
                .map((item) => item.trim())
                .filter(Boolean);
        }

        return value;
    },
    z.array(z.string().trim().min(1)).default([]),
);

// Weight Options
const weightOptionSchema = z.object({
    value: positiveNumberSchema,

    unit: z.enum(["kg", "g"]).default("kg"),

    label: z.string().trim().max(50).default(""),
});

// Weight Options Array
const weightOptionsSchema = z.preprocess((value) => {
    if (value === undefined || value === null || value === "") {
        return [];
    }

    if (Array.isArray(value)) return value;

    if (typeof value === "string") {
        try {
            return JSON.parse(value);
        } catch {
            return value;
        }
    }

    return value;
}, z.array(weightOptionSchema).default([]));

// Dimensions Schema
const dimensionsSchema = z.preprocess(
    (value) => {
        if (value === undefined || value === null || value === "") {
            return {};
        }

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
            length: numberSchema.pipe(z.number().min(0)).optional(),

            width: numberSchema.pipe(z.number().min(0)).optional(),

            height: numberSchema.pipe(z.number().min(0)).optional(),

            unit: z.enum(["cm", "inch"]).default("cm"),
        })
        .default({}),
);

// SEO Schema
const seoSchema = z.preprocess(
    (value) => {
        if (value === undefined || value === null || value === "") {
            return {};
        }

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
            metaTitle: z.string().trim().max(70).default(""),

            metaDescription: z.string().trim().max(160).default(""),

            keywords: stringArraySchema,
        })
        .default({}),
);

// Packaging Base Schema
const packagingBaseSchema = z.object({
    name: z.string().trim().min(1, "Packaging name is required").max(150),

    slug: z
        .string()
        .trim()
        .toLowerCase()
        .regex(slugRegex, "Invalid slug format")
        .max(160)
        .optional(),

    packagingCode: z.string().trim().max(50).optional(),

    description: z.string().trim().max(3000).optional(),

    packagingType: z.enum(["bag", "pouch", "vacuum", "carton", "bulk"]),

    material: z.enum(["pp", "bopp", "non-woven", "jute", "paper", "plastic", "other"]),

    customMaterial: z.string().trim().max(100).optional(),

    weightOptions: weightOptionsSchema.optional(),

    dimensions: dimensionsSchema.optional(),

    isCustomizable: booleanSchema.optional(),

    printingOptions: stringArraySchema.optional(),

    brandingDetails: z.string().trim().max(1000).optional(),

    minimumOrderQuantity: z
        .preprocess((value) => {
            if (value === "" || value === undefined) return 1;
            return typeof value === "string" ? Number(value) : value;
        }, z.number().int().min(1))
        .optional(),

    features: stringArraySchema.optional(),

    status: z.enum(["draft", "active", "inactive"]).optional(),

    isFeatured: booleanSchema.optional(),

    displayOrder: displayOrderSchema.optional(),

    seo: seoSchema.optional(),
});

// Create Packaging Schema
export const createPackagingSchema = z.object({
    body: packagingBaseSchema,
});

// Update Packaging Schema
export const updatePackagingSchema = z.object({
    params: z.object({
        id: z.string().regex(objectIdRegex, "Invalid Packaging ID"),
    }),

    body: packagingBaseSchema.partial(),
});

// Packaging ID Schema
export const packagingIdSchema = z.object({
    params: z.object({
        id: z.string().regex(objectIdRegex, "Invalid Packaging ID"),
    }),
});

// Admin Query Schema
const packagingQueryFields = {
    page: z.preprocess(
        (value) => (value === undefined ? 1 : Number(value)),
        z.number().int().min(1),
    ),

    limit: z.preprocess(
        (value) => (value === undefined ? 10 : Number(value)),
        z.number().int().min(1).max(100),
    ),

    search: z.string().trim().optional(),

    status: z.enum(["draft", "active", "inactive", "all"]).optional(),

    packagingType: z.enum(["bag", "pouch", "vacuum", "carton", "bulk"]).optional(),

    material: z.enum(["pp", "bopp", "non-woven", "jute", "paper", "plastic", "other"]).optional(),

    isFeatured: booleanSchema.optional(),

    sortBy: z.enum(["name", "createdAt", "updatedAt", "displayOrder"]).default("createdAt"),

    sortOrder: z.enum(["asc", "desc"]).default("desc"),
};

// Admin Packaging List Query
export const getPackagingsQuerySchema = z.object({
    query: z.object(packagingQueryFields),
});

// Public Packaging List Query
export const publicPackagingsQuerySchema = z.object({
    query: z.object({
        page: packagingQueryFields.page,

        limit: packagingQueryFields.limit,

        search: packagingQueryFields.search,

        packagingType: packagingQueryFields.packagingType,

        material: packagingQueryFields.material,

        isFeatured: packagingQueryFields.isFeatured,

        sortBy: packagingQueryFields.sortBy,

        sortOrder: packagingQueryFields.sortOrder,
    }),
});

// Public Packaging Slug Schema
export const publicPackagingSlugSchema = z.object({
    params: z.object({
        slug: z.string().trim().toLowerCase().regex(slugRegex, "Invalid packaging slug"),
    }),
});
