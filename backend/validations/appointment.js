import { z } from "zod";
import { dateString } from "./common.js";

/**
 * Appointment validation schemas
 */
export const appointmentSchemas = {
  book: {
    params: z.object({
      id: z.string().regex(/^[0-9a-fA-F]{24}$/, "Invalid doctor ID format"),
    }),
    body: z.object({
      date: dateString,
      slotId: z.string().regex(/^[0-9a-fA-F]{24}$/, "Invalid slot ID format"),
      startTime: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/).optional(),
      endTime: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/).optional(),
      reason: z.string().max(500).optional(),
    }).refine((data) => Boolean(data.startTime) === Boolean(data.endTime), {
      message: "Both appointment start and end times are required",
      path: ["endTime"],
    }),
  },
  
  update: {
    params: z.object({
      id: z.string().regex(/^[0-9a-fA-F]{24}$/, "Invalid appointment ID format"),
    }),
    body: z.object({
      newDate: dateString,
      slotId: z.string().regex(/^[0-9a-fA-F]{24}$/, "Invalid slot ID format"),
      startTime: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/).optional(),
      endTime: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/).optional(),
      reason: z.string().max(500).optional(),
    }).refine((data) => Boolean(data.startTime) === Boolean(data.endTime), {
      message: "Both appointment start and end times are required",
      path: ["endTime"],
    }),
  },
  
  cancel: {
    params: z.object({
      id: z.string().regex(/^[0-9a-fA-F]{24}$/, "Invalid appointment ID format"),
    }),
  },
  
  approve: {
    params: z.object({
      id: z.string().regex(/^[0-9a-fA-F]{24}$/, "Invalid appointment ID format"),
    }),
  },
  
  complete: {
    params: z.object({
      id: z.string().regex(/^[0-9a-fA-F]{24}$/, "Invalid appointment ID format"),
    }),
  },
  
  prescribe: {
    params: z.object({
      id: z.string().regex(/^[0-9a-fA-F]{24}$/, "Invalid appointment ID format"),
    }),
    body: z.object({
      prescriptionMedicines: z.string().trim().min(1, "Prescription is required").max(10000),
      prescriptionNotes: z.string().max(5000).optional(),
    }),
  },
  
  getAll: {
    params: z.object({
      id: z.string().regex(/^[0-9a-fA-F]{24}$/, "Invalid user ID format"),
    }),
    query: z.object({
      status: z.enum(["all", "pending", "confirmed", "cancelled", "completed"]).optional(),
      allDates: z.enum(["true", "false"]).optional(),
    }),
  },
  
  todays: {
    query: z.object({
      date: dateString.optional(),
    }),
  },
  
  comingWeek: {
    query: z.object({
      startDate: dateString.optional(),
    }),
  },
};
