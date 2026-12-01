import { z, ZodError } from "zod";

/**
 * Generic validation middleware factory
 * @param {Object} schema - Zod schema object with optional body, query, params
 * @returns Express middleware
 */
export const validate = (schema) => (req, res, next) => {
  try {
    // Validate body if schema.body exists
    if (schema.body) {
      req.body = schema.body.parse(req.body);
    }
    
    // Validate query if schema.query exists
    if (schema.query) {
      const parsedQuery = schema.query.parse(req.query);
      Object.defineProperty(req, "query", {
        configurable: true,
        enumerable: true,
        writable: true,
        value: parsedQuery,
      });
    }
    
    // Validate params if schema.params exists
    if (schema.params) {
      req.params = schema.params.parse(req.params);
    }
    
    next();
  } catch (error) {
    if (error instanceof ZodError) {
      const formattedErrors = error.issues.map((err) => ({
        field: err.path.join("."),
        message: err.message,
      }));
      
      return res.status(400).json({
        success: false,
        message: "Validation failed",
        errors: formattedErrors,
      });
    }
    
    next(error);
  }
};

/**
 * Sanitize input to prevent NoSQL injection
 */
export const sanitizeInput = (req, res, next) => {
  const sanitize = (obj) => {
    if (obj && typeof obj === "object") {
      for (const key in obj) {
        if (key.startsWith("$") || key.includes(".")) {
          delete obj[key];
        } else if (typeof obj[key] === "object") {
          sanitize(obj[key]);
        }
      }
    }
    return obj;
  };
  
  if (req.body) sanitize(req.body);
  const query = sanitize(req.query);
  Object.defineProperty(req, "query", {
    configurable: true,
    enumerable: true,
    writable: true,
    value: query,
  });
  if (req.params) sanitize(req.params);
  
  next();
};

/**
 * Common validation schemas
 */
export const commonSchemas = {
  // MongoDB ObjectId validation
  objectId: (fieldName = "id") => ({
    params: z.object({
      [fieldName]: z.string().regex(/^[0-9a-fA-F]{24}$/, `Invalid ${fieldName} format`),
    }),
  }),
  
  // Pagination
  pagination: {
    query: z.object({
      page: z.coerce.number().int().positive().default(1),
      limit: z.coerce.number().int().positive().max(100).default(10),
      sortBy: z.string().optional(),
      sortOrder: z.enum(["asc", "desc"]).default("desc"),
    }),
  },
  
  // Date range
  dateRange: {
    query: z.object({
      startDate: z.string().datetime().optional(),
      endDate: z.string().datetime().optional(),
    }),
  },
};

// Re-export z for convenience
export { z };
