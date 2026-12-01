import { z } from "zod";

/**
 * Patient validation schemas
 */
export const patientSchemas = {
  createProfile: {
    body: z.object({
      gender: z.enum(["male", "female", "other"]),
      age: z.coerce.number().int().positive().max(150),
      address: z.string().min(5, "Address must be at least 5 characters"),
      medicalHistory: z.array(z.string()).default([]),
    }),
  },
  
  updateProfile: {
    params: z.object({
      id: z.string().regex(/^[0-9a-fA-F]{24}$/, "Invalid patient ID format"),
    }),
    body: z.object({
      gender: z.enum(["male", "female", "other"]).optional(),
      age: z.coerce.number().int().positive().max(150).optional(),
      address: z.string().min(5).optional(),
      medicalHistory: z.array(z.string()).optional(),
    }).refine((data) => Object.keys(data).length > 0, {
      message: "At least one field must be provided",
    }),
  },
  
  getById: {
    params: z.object({
      id: z.string().regex(/^[0-9a-fA-F]{24}$/, "Invalid patient ID format"),
    }),
  },
  
  listAll: {
    query: z.object({
      page: z.coerce.number().int().positive().default(1),
      limit: z.coerce.number().int().positive().max(100).default(10),
      search: z.string().optional(),
    }),
  },
};
