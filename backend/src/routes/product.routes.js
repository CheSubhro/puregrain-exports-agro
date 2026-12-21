import { Router } from "express";

import {
    createProduct,
    getAllProducts,
    getProductById,
    updateProduct,
    deleteProduct,
    getPublicProducts,
    getPublicProductBySlug,
    getProductStats,
} from "../controllers/product.controller.js";

import { upload } from "../middlewares/multer.middleware.js";
import { verifyJWT } from "../middlewares/auth.middleware.js";
import { authorizeRoles } from "../middlewares/role.middleware.js";

import { ROLES } from "../config/roles.js";

import { validate } from "../utils/Validation.js";

import {
    createProductSchema,
    updateProductSchema,
    productIdSchema,
    getProductsQuerySchema,
    publicProductsQuerySchema,
    publicProductSlugSchema,
} from "../validators/product.validators.js";

const router = Router();

// --------------------------------------------------
// Public Website Routes
// --------------------------------------------------

// Get all published products
router.get("/public", validate(publicProductsQuerySchema), getPublicProducts);

// Get published product by slug
router.get("/public/:slug", validate(publicProductSlugSchema), getPublicProductBySlug);

// --------------------------------------------------
// Admin Panel Routes
// --------------------------------------------------

// Authentication required for all routes below
router.use(verifyJWT);

// Get all products
router.get(
    "/",
    authorizeRoles(ROLES.ADMIN, ROLES.MANAGER, ROLES.STAFF),
    validate(getProductsQuerySchema),
    getAllProducts,
);

// Product statistics
router.get("/stats", authorizeRoles(ROLES.ADMIN, ROLES.MANAGER, ROLES.STAFF), getProductStats);

// Create product
router.post(
    "/",
    authorizeRoles(ROLES.ADMIN, ROLES.MANAGER),
    upload.fields([
        { name: "mainImage", maxCount: 1 },
        { name: "galleryImages", maxCount: 10 },
    ]),
    validate(createProductSchema),
    createProduct,
);

// Get product by ID
router.get(
    "/:id",
    authorizeRoles(ROLES.ADMIN, ROLES.MANAGER, ROLES.STAFF),
    validate(productIdSchema),
    getProductById,
);

// Update product
router.patch(
    "/:id",
    authorizeRoles(ROLES.ADMIN, ROLES.MANAGER),
    upload.fields([
        { name: "mainImage", maxCount: 1 },
        { name: "galleryImages", maxCount: 10 },
    ]),
    validate(updateProductSchema),
    updateProduct,
);

// Delete product (Admin only)
router.delete("/:id", authorizeRoles(ROLES.ADMIN), validate(productIdSchema), deleteProduct);

export default router;
