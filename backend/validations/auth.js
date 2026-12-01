import { z } from "zod";
import { INDIAN_PHONE_REGEX } from "../utils/indianPhone.js";

/**
 * Auth validation schemas
 */
export const authSchemas = {
  signup: {
    body: z.object({
      name: z.string().trim().min(2, "Name must be at least 2 characters").max(100),
      email: z.string().trim().email("Invalid email format").transform((value) => value.toLowerCase()),
      password: z.string().min(12, "Password must be at least 12 characters").max(128),
      confirmPassword: z.string().min(1).max(128),
      role: z.enum(["patient", "doctor"]),
      website: z.string().max(0, "Invalid submission").optional(),
      phone: z.string().regex(
        INDIAN_PHONE_REGEX,
        "Enter a valid Indian phone number (e.g., 9876543210, +919876543210, or 09876543210)"
      ),
    }).refine((data) => data.password === data.confirmPassword, {
      message: "Passwords do not match",
      path: ["confirmPassword"],
    }),
  },
  
  signin: {
    body: z.object({
      email: z.string().trim().email("Invalid email format").transform((value) => value.toLowerCase()),
      password: z.string().min(6, "Password must be at least 6 characters").max(128),
      totpCode: z.string().regex(/^\d{6}$/).optional(),
    }),
  },
  verifyEmail: {
    body: z.object({ token: z.string().regex(/^[a-f0-9]{64}$/i, "Invalid verification link") }),
  },
  resendVerification: {
    body: z.object({ email: z.string().trim().email("Invalid email format").transform((value) => value.toLowerCase()) }),
  },
  twoFactorCode: {
    body: z.object({ code: z.string().regex(/^\d{6}$/, "Enter a valid 6-digit authenticator code") }),
  },
  
  refreshToken: {
    // Token comes from cookies, no body validation needed
  },
  
  logout: {
    // No body needed
  },
};
