import { z } from "zod";
import { INDIAN_PHONE_REGEX } from "../utils/indianPhone.js";

/**
 * User validation schemas
 */
export const userSchemas = {
  update: {
    params: z.object({
      id: z.string().regex(/^[0-9a-fA-F]{24}$/, "Invalid user ID format"),
    }),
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
  
  profileByEmail: {
    params: z.object({
      email: z.string().email("Invalid email format"),
    }),
  },
};