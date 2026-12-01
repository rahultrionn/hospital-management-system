import { z } from "zod";
import { dateString } from "./common.js";
import { INDIAN_PHONE_REGEX } from "../utils/indianPhone.js";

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
  updateDoctorLeaveDates: {
    params: z.object({
      id: z.string().regex(/^[0-9a-fA-F]{24}$/, "Invalid doctor ID format"),
    }),
    body: z.object({
      leaveDates: z.array(dateString).max(200),
    }),
  },
  
  editProfile: {
    body: z.object({
      name: z.string().min(2).max(100).optional(),
      email: z.string().email().optional(),
      phone: z.string().regex(
        INDIAN_PHONE_REGEX,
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
