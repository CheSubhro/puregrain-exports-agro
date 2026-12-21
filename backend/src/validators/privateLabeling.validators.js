import { z } from "zod";

const objectIdRegex = /^[0-9a-fA-F]{24}$/;
const slugRegex = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

// Parse JSON strings received through multipart/form-data
const parseJson = (value) => {
    if (typeof value !== "string") return value;

    try {
        return JSON.parse(value);
    } catch {
        return value;
    }
};

const parseArray = (value) => {
    if (value === undefined) return undefined;
    if (value === null || value === "") return [];

    const parsed = parseJson(value);

    if (Array.isArray(parsed)) return parsed;

    if (typeof parsed === "string") {
        return parsed
            .split(",")
            .map((item) => item.trim())
            .filter(Boolean);
    }

    return parsed;
};

const stringArraySchema = z.preprocess(
    parseArray,
    z.array(z.string().trim().min(1).max(200)),
);

const serviceItemSchema = z.object({
    title: z.string().trim().min(2).max(150),
    description: z.string().trim().max(1000).optional().default(""),
});

const processStepSchema = z.object({
    title: z.string().trim().min(2).max(150),
    description: z.string().trim().max(1000).optional().default(""),
    displayOrder: z.coerce.number().int().min(0).optional().default(0),
});

const servicesSchema = z.preprocess(
    parseArray,
    z.array(serviceItemSchema),
);

const processStepsSchema = z.preprocess(
    parseArray,
    z.array(processStepSchema),
);

const packagingOptionsSchema = z.preprocess(
    (value) => {
        if (value === undefined) return undefined;
        return parseArray(value);
    },
    z
        .array(
            z.string().regex(
                objectIdRegex,
                "Invalid Packaging ID",
            ),
        )
        .refine(
            (ids) => new Set(ids).size === ids.length,
            "Duplicate Packaging IDs are not allowed",
        ),
);

const booleanSchema = z.preprocess(
    (value) => {
        if (value === true || value === "true" || value === "1") {
            return true;
        }

        if (value === false || value === "false" || value === "0") {
            return false;
        }

        return value;
    },
    z.boolean(),
);

const displayOrderSchema = z.preprocess(
    (value) => value === "" || value === undefined ? undefined : Number(value),
    z.number().int().min(0).optional(),
);

const minimumOrderQuantitySchema = z.preprocess(
    (value) => value === "" || value === undefined ? undefined : Number(value),
    z.number().min(0).optional(),
);

const seoSchema = z.preprocess(
    parseJson,
    z.object({
        metaTitle: z.string().trim().max(70).optional().default(""),
        metaDescription: z.string().trim().max(160).optional().default(""),
        keywords: stringArraySchema.optional().default([]),
    }),
);

const privateLabelingBaseSchema = z.object({
    title: z
        .string()
        .trim()
        .min(2, "Title must contain at least 2 characters")
        .max(150),

    slug: z
        .string()
        .trim()
        .regex(slugRegex, "Invalid slug format")
        .max(160)
        .optional(),

    shortDescription: z.string().trim().max(300).optional(),

    description: z.string().trim().max(5000).optional(),

    services: servicesSchema.optional(),

    customizationOptions: stringArraySchema.optional(),

    brandingFacilities: stringArraySchema.optional(),

    packagingOptions: packagingOptionsSchema.optional(),

    minimumOrderQuantity: minimumOrderQuantitySchema,

    quantityUnit: z.enum(["kg", "metric-ton", "bags"]).optional(),

    processSteps: processStepsSchema.optional(),

    status: z.enum(["draft", "active", "inactive"]).optional(),

    isFeatured: booleanSchema.optional(),

    displayOrder: displayOrderSchema,

    seo: seoSchema.optional(),
});

export const createPrivateLabelingSchema = z.object({
    body: privateLabelingBaseSchema,
});

export const updatePrivateLabelingSchema = z.object({
    body: privateLabelingBaseSchema.partial().refine(
        (data) => Object.keys(data).length > 0,
        "At least one field is required for update",
    ),
});

export const privateLabelingIdSchema = z.object({
    params: z.object({
        id: z.string().regex(objectIdRegex, "Invalid Private Labeling ID"),
    }),
});

const pageSchema = z.preprocess(
    (value) => value === undefined ? 1 : Number(value),
    z.number().int().min(1),
);

const limitSchema = z.preprocess(
    (value) => value === undefined ? 10 : Number(value),
    z.number().int().min(1).max(100),
);

const adminQuerySchema = z.object({
    page: pageSchema,
    limit: limitSchema,
    search: z.string().trim().optional(),
    status: z.enum(["draft", "active", "inactive"]).optional(),
    isFeatured: z.preprocess(
        (value) => {
            if (value === undefined) return undefined;
            if (value === "true") return true;
            if (value === "false") return false;
            return value;
        },
        z.boolean().optional(),
    ),
    sortBy: z
        .enum(["createdAt", "updatedAt", "title", "displayOrder"])
        .optional()
        .default("displayOrder"),
    sortOrder: z.enum(["asc", "desc"]).optional().default("asc"),
});

export const getPrivateLabelingsQuerySchema = z.object({
    query: adminQuerySchema,
});

export const publicPrivateLabelingsQuerySchema = z.object({
    query: z.object({
        page: pageSchema,
        limit: limitSchema,
        search: z.string().trim().optional(),
        isFeatured: z.preprocess(
            (value) => {
                if (value === undefined) return undefined;
                if (value === "true") return true;
                if (value === "false") return false;
                return value;
            },
            z.boolean().optional(),
        ),
    }),
});

export const publicPrivateLabelingSlugSchema = z.object({
    params: z.object({
        slug: z.string().trim().regex(slugRegex, "Invalid slug"),
    }),
});

export const updatePrivateLabelingRequestSchema = z.object({
    params: z.object({
        id: z.string().regex(objectIdRegex, "Invalid Private Labeling ID"),
    }),

    body: privateLabelingBaseSchema.partial(),
});