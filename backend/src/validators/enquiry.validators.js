import { z } from "zod";

const objectIdRegex = /^[0-9a-fA-F]{24}$/;

const enquiryTypeSchema = z.enum(["domestic", "export"]);

const statusSchema = z.enum([
    "new",
    "contacted",
    "qualified",
    "quoted",
    "converted",
    "closed",
    "spam",
]);

const prioritySchema = z.enum([
    "low",
    "medium",
    "high",
    "urgent",
]);

const optionalObjectIdSchema = z.preprocess(
    (value) => {
        if (value === "" || value === null) return null;
        return value;
    },
    z.union([
        z.string().regex(objectIdRegex, "Invalid ID"),
        z.null(),
    ]),
);

const quantitySchema = z.preprocess(
    (value) => {
        if (value === "" || value === null) return undefined;
        return value;
    },
    z.coerce.number().positive("Quantity must be greater than zero").optional(),
);

const createEnquiryBaseSchema = z.object({
    enquiryType: enquiryTypeSchema,

    contactName: z
        .string()
        .trim()
        .min(2, "Contact name must contain at least 2 characters")
        .max(150),

    companyName: z
        .string()
        .trim()
        .max(200)
        .optional()
        .default(""),

    email: z
        .string()
        .trim()
        .email("Please provide a valid email address")
        .max(254)
        .transform((value) => value.toLowerCase()),

    phone: z
        .string()
        .trim()
        .min(5, "Please provide a valid phone number")
        .max(30),

    country: z.string().trim().max(100).optional().default(""),

    state: z.string().trim().max(100).optional().default(""),

    city: z.string().trim().max(100).optional().default(""),

    product: optionalObjectIdSchema.optional(),

    riceVariety: optionalObjectIdSchema.optional(),

    quantity: quantitySchema,

    quantityUnit: z
        .enum(["kg", "metric-ton"])
        .optional()
        .default("metric-ton"),

    packagingRequirements: z
        .string()
        .trim()
        .max(1000)
        .optional()
        .default(""),

    message: z
        .string()
        .trim()
        .max(3000)
        .optional()
        .default(""),
});

export const createEnquirySchema = z.object({
    body: createEnquiryBaseSchema.superRefine((data, ctx) => {
        if (data.enquiryType === "export" && !data.country.trim()) {
            ctx.addIssue({
                code: z.ZodIssueCode.custom,
                path: ["country"],
                message: "Country is required for export enquiries",
            });
        }
    }),
});

export const updateEnquirySchema = z.object({
    body: z
        .object({
            status: statusSchema.optional(),

            priority: prioritySchema.optional(),

            assignedTo: optionalObjectIdSchema.optional(),

            internalNotes: z
                .string()
                .trim()
                .max(5000)
                .optional(),
        })
        .refine(
            (data) => Object.keys(data).length > 0,
            "At least one field is required for update",
        ),
});

export const enquiryIdSchema = z.object({
    params: z.object({
        id: z.string().regex(objectIdRegex, "Invalid Enquiry ID"),
    }),
});

const pageSchema = z.preprocess(
    (value) => (value === undefined ? 1 : Number(value)),
    z.number().int().min(1),
);

const limitSchema = z.preprocess(
    (value) => (value === undefined ? 10 : Number(value)),
    z.number().int().min(1).max(100),
);

export const getEnquiriesQuerySchema = z.object({
    query: z.object({
        page: pageSchema,

        limit: limitSchema,

        search: z.string().trim().optional(),

        enquiryType: enquiryTypeSchema.optional(),

        category: z.enum([
            "product-enquiry",
            "general-contact",
            "partnership",
            "feedback",
            "other",
        ]).optional(),

        status: statusSchema.optional(),

        priority: prioritySchema.optional(),

        sortBy: z
            .enum(["createdAt", "updatedAt", "contactName", "priority"])
            .optional()
            .default("createdAt"),

        sortOrder: z
            .enum(["asc", "desc"])
            .optional()
            .default("desc"),
    }),
});

const createContactMessageBodySchema = z.object({
    contactName: z.string()
        .trim()
        .min(2, "Name must contain at least 2 characters")
        .max(150),

    companyName: z.string()
        .trim()
        .max(150)
        .optional()
        .default(""),

    email: z.string()
        .trim()
        .email("Invalid email address")
        .max(254),

    phone: z.string()
        .trim()
        .max(30)
        .optional()
        .default(""),

    country: z.string()
        .trim()
        .max(100)
        .optional()
        .default(""),

    state: z.string()
        .trim()
        .max(100)
        .optional()
        .default(""),

    city: z.string()
        .trim()
        .max(100)
        .optional()
        .default(""),

    enquiryCategory: z.enum([
        "general-contact",
        "partnership",
        "feedback",
        "other",
    ]).default("general-contact"),

    subject: z.string()
        .trim()
        .min(3, "Subject must contain at least 3 characters")
        .max(200),

    message: z.string()
        .trim()
        .min(10, "Message must contain at least 10 characters")
        .max(3000),

    source: z.literal("website").optional().default("website"),
});

export const createContactMessageSchema = z.object({
    body: createContactMessageBodySchema,
});
