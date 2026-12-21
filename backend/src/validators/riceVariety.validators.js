import { z } from "zod";

const objectIdRegex = /^[0-9a-fA-F]{24}$/;

const slugRegex = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

const booleanSchema = z.preprocess((value) => {
    if (typeof value === "boolean") return value;

    if (typeof value === "string") {
        if (value.toLowerCase() === "true") return true;
        if (value.toLowerCase() === "false") return false;
    }

    return value;
}, z.boolean());

const numberSchema = z.preprocess((value) => {
    if (value === "" || value === null || value === undefined) {
        return undefined;
    }

    return Number(value);
}, z.number().finite());

const optionalPercentageSchema = numberSchema.pipe(z.number().min(0).max(100)).optional();

const optionalPositiveNumberSchema = numberSchema.pipe(z.number().min(0)).optional();

const displayOrderSchema = z.preprocess((value) => {
    if (value === "" || value === undefined || value === null) {
        return 0;
    }

    return Number(value);
}, z.number().finite().min(0));

const stringArraySchema = z.preprocess(
    (value) => {
        if (typeof value === "string") {
            const trimmedValue = value.trim();

            if (!trimmedValue) return [];

            try {
                const parsed = JSON.parse(trimmedValue);

                if (Array.isArray(parsed)) return parsed;
            } catch {
                // Support comma-separated values.
            }

            return trimmedValue.split(",").map((item) => item.trim());
        }

        return value;
    },
    z.array(z.string().trim().min(1)).default([]),
);

const seoSchema = z.preprocess(
    (value) => {
        if (typeof value === "string") {
            if (!value.trim()) return {};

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
            metaTitle: z.string().trim().max(70).optional().default(""),
            metaDescription: z.string().trim().max(160).optional().default(""),
            keywords: stringArraySchema,
        })
        .optional()
        .default({}),
);

const specificationsSchema = z
    .object({
        grainLength: optionalPositiveNumberSchema,
        averageGrainLength: optionalPositiveNumberSchema,
        brokenPercentage: optionalPercentageSchema,
        moisture: optionalPercentageSchema,
        foreignMatter: optionalPercentageSchema,
        damagedGrains: optionalPercentageSchema,
        discolouredGrains: optionalPercentageSchema,
        admixture: optionalPercentageSchema,
    })
    .optional()
    .default({});

const originSchema = z
    .object({
        region: z.string().trim().max(150).optional().default(""),
        country: z.string().trim().max(100).optional().default("India"),
    })
    .optional()
    .default({});

const riceVarietyBaseSchema = z.object({
    name: z
        .string()
        .trim()
        .min(2, "Variety name must contain at least 2 characters")
        .max(150, "Variety name cannot exceed 150 characters"),

    slug: z.string().trim().regex(slugRegex, "Invalid slug format").max(160).optional(),

    varietyCode: z.string().trim().max(50).optional().default(""),

    riceType: z.enum(["basmati", "non-basmati", "specialty"]),

    description: z.string().trim().max(3000).optional().default(""),

    origin: originSchema,

    specifications: specificationsSchema,

    processingTypes: z.preprocess(
        (value) => {
            if (typeof value === "string") {
                if (!value.trim()) return [];

                try {
                    const parsed = JSON.parse(value);

                    if (Array.isArray(parsed)) return parsed;
                } catch {
                    return value.split(",").map((item) => item.trim());
                }
            }

            return value;
        },
        z.array(z.enum(["raw", "steam", "white-sella", "golden-sella", "parboiled"])).default([]),
    ),

    cropYear: z.string().trim().max(30).optional().default(""),

    status: z.enum(["draft", "active", "inactive"]).optional().default("draft"),

    isFeatured: booleanSchema.optional().default(false),

    displayOrder: displayOrderSchema,

    seo: seoSchema,
});

export const createRiceVarietySchema = z.object({
    body: riceVarietyBaseSchema,
});

export const updateRiceVarietySchema = z.object({
    body: riceVarietyBaseSchema.partial(),
    params: z.object({
        id: z.string().regex(objectIdRegex, "Invalid Rice Variety ID"),
    }),
});

export const riceVarietyIdSchema = z.object({
    params: z.object({
        id: z.string().regex(objectIdRegex, "Invalid Rice Variety ID"),
    }),
});

export const getRiceVarietiesQuerySchema = z.object({
    query: z.object({
        page: z.coerce.number().int().min(1).optional().default(1),
        limit: z.coerce.number().int().min(1).max(100).optional().default(10),
        search: z.string().trim().optional().default(""),
        status: z.enum(["draft", "active", "inactive"]).optional(),
        riceType: z.enum(["basmati", "non-basmati", "specialty"]).optional(),
        isFeatured: z.enum(["true", "false"]).optional(),
        sortBy: z
            .enum(["name", "createdAt", "updatedAt", "displayOrder"])
            .optional()
            .default("createdAt"),
        sortOrder: z.enum(["asc", "desc"]).optional().default("desc"),
    }),
});

export const publicRiceVarietiesQuerySchema = z.object({
    query: z.object({
        page: z.coerce.number().int().min(1).optional().default(1),
        limit: z.coerce.number().int().min(1).max(100).optional().default(10),
        search: z.string().trim().optional().default(""),
        riceType: z.enum(["basmati", "non-basmati", "specialty"]).optional(),
        isFeatured: z.enum(["true", "false"]).optional(),
    }),
});

export const publicRiceVarietySlugSchema = z.object({
    params: z.object({
        slug: z.string().trim().regex(slugRegex, "Invalid slug format"),
    }),
});
