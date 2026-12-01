import { z } from "zod";

/**
 * Admin validation schemas
 */
export const adminSchemas = {
  approveDoctor: {
    params: z.object({
      id: z.string().regex(/^[0-9a-fA-F]{24}$/, "Invalid doctor ID format"),
    }),
  },
  
  notApproveDoctor: {
    params: z.object({
      id: z.string().regex(/^[0-9a-fA-F]{24}$/, "Invalid doctor ID format"),
    }),
  },
  
  editProfile: {
    body: z.object({
      name: z.string().min(2).max(100).optional(),
      email: z.string().email().optional(),
      phone: z.string().regex(
        /^((\+91)|0)?[6-9][0-9]{9}$/,
        "Enter a valid Indian phone number"
      ).optional(),
    }).refine((data) => Object.keys(data).length > 0, {
      message: "At least one field must be provided",
    }),
  },
  
  fullList: {
    query: z.object({
      page: z.coerce.number().int().positive().default(1),
      limit: z.coerce.number().int().positive().max(100).default(10),
    }),
  },
  auditLogs: {
    query: z.object({
      page: z.coerce.number().int().positive().default(1),
      limit: z.coerce.number().int().positive().max(100).default(25),
    }),
  },
};
