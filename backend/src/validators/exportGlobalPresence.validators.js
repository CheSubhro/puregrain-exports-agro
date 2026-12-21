
import { z } from "zod";

const parseJson = (value) => {
    if (typeof value !== "string") return value;

    try {
        return JSON.parse(value);
    } catch {
        return value;
    }
};

const arraySchema = (schema) =>
    z.preprocess(
        (value) => {
            if (value === undefined || value === null || value === "") {
                return [];
            }
            return parseJson(value);
        },
        z.array(schema)
    );

const optionalString = (max = 1500) =>
    z.string().trim().max(max).optional().or(z.literal(""));

const statusSchema = z.enum(["active", "inactive"]);

const countrySchema = z.object({
    countryName: z.string().trim().min(1).max(100),
    countryCode: optionalString(3),
    region: optionalString(100),
    description: optionalString(1500),
    products: arraySchema(z.string().trim().min(1).max(100)),
    status: statusSchema.optional(),
    isFeatured: z.preprocess(
        (value) => {
            if (value === "true") return true;
            if (value === "false") return false;
            return value;
        },
        z.boolean().optional()
    ),
    displayOrder: z.coerce.number().min(0).optional(),
});

const marketSchema = z.object({
    name: z.string().trim().min(1).max(100),
    region: optionalString(100),
    description: optionalString(1500),
    status: statusSchema.optional(),
    displayOrder: z.coerce.number().min(0).optional(),
});

const capabilitySchema = z.object({
    title: z.string().trim().min(1).max(150),
    description: optionalString(1500),
    category: optionalString(100),
    status: statusSchema.optional(),
    displayOrder: z.coerce.number().min(0).optional(),
});

const statisticSchema = z.object({
    label: z.string().trim().min(1).max(100),
    value: z.coerce.number().min(0),
    suffix: optionalString(30),
    description: optionalString(500),
    displayOrder: z.coerce.number().min(0).optional(),
});

const documentationSchema = z.object({
    title: z.string().trim().min(1).max(150),
    documentType: optionalString(100),
    description: optionalString(1500),
    issuingAuthority: optionalString(150),
    documentUrl: z.string().trim().max(1000).optional().or(z.literal("")),
    validUntil: z.union([z.coerce.date(), z.literal(""), z.null()]).optional(),
    status: statusSchema.optional(),
    displayOrder: z.coerce.number().min(0).optional(),
});

const logisticsSchema = z.object({
    title: z.string().trim().min(1).max(150),
    description: optionalString(1500),
    details: arraySchema(z.string().trim().min(1).max(500)),
    status: statusSchema.optional(),
    displayOrder: z.coerce.number().min(0).optional(),
});

const seoSchema = z.preprocess(
    parseJson,
    z.object({
        metaTitle: z.string().trim().max(70).optional(),
        metaDescription: z.string().trim().max(160).optional(),
        keywords: arraySchema(z.string().trim().min(1).max(100)).optional(),
    }).optional()
);

const exportGlobalPresenceBodySchema = z.object({
    title: z.string().trim().max(200).optional(),
    shortDescription: optionalString(500),
    description: optionalString(5000),

    exportCountries: arraySchema(countrySchema).optional(),
    exportMarkets: arraySchema(marketSchema).optional(),
    exportCapabilities: arraySchema(capabilitySchema).optional(),
    exportStatistics: arraySchema(statisticSchema).optional(),
    documentation: arraySchema(documentationSchema).optional(),
    logistics: arraySchema(logisticsSchema).optional(),

    status: z.enum(["draft", "published", "archived"]).optional(),
    seo: seoSchema,
});

export const createExportGlobalPresenceSchema = z.object({
    body: exportGlobalPresenceBodySchema,
});

export const updateExportGlobalPresenceSchema = z.object({
    params: z.object({
        id: z.string().regex(/^[0-9a-fA-F]{24}$/, "Invalid Export Global Presence ID"),
    }),
    body: exportGlobalPresenceBodySchema.partial(),
});

export const exportGlobalPresenceIdSchema = z.object({
    params: z.object({
        id: z.string().regex(/^[0-9a-fA-F]{24}$/, "Invalid Export Global Presence ID"),
    }),
});
