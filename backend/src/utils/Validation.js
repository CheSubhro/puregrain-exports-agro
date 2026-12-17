import { ApiError } from "./ApiError.js";
import HttpStatus from "./HttpStatus.js";

// Zod validation middleware
const validate = (schema) => (req, res, next) => {
    const result = schema.safeParse({
        body: req.body || {},
        params: req.params || {},
        query: req.query || {},
    });

    if (!result.success) {
        const errors = result.error.issues.map((issue) => ({
            field: issue.path.join("."),
            message: issue.message,
        }));

        return res.status(HttpStatus.BAD_REQUEST).json({
            success: false,
            message: "Validation failed",
            errors,
        });
    }

    // Replace request body with validated and transformed data
    if (result.data.body) {
        req.body = result.data.body;
    }

    // Keep validated params and query available separately
    req.validated = result.data;

    return next();
};

export { validate };
