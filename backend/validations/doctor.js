import { z } from "zod";
import { dateString } from "./common.js";

const days = [
  "Monday",
  "Tuesday",
  "Wednesday",
  "Thursday",
  "Friday",
  "Saturday",
  "Sunday",
];
const availabilityEntry = z.object({
  day: z.enum(days),
  startTime: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/),
  endTime: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/),
  durationMinutes: z.literal(60).optional(),
  maxPatientsPerSlot: z.coerce.number().int().min(1).max(50).optional(),
}).refine(
  (slot) => {
    const [startHour, startMinute] = slot.startTime.split(":").map(Number);
    const [endHour, endMinute] = slot.endTime.split(":").map(Number);
    return endHour * 60 + endMinute - (startHour * 60 + startMinute) >= 60;
  },
  { message: "Working periods must be at least 1 hour", path: ["endTime"] }
);

const updatedAvailability = z.array(availabilityEntry).max(70).superRefine((slots, context) => {
  for (const day of days) {
    const daySlots = slots
      .filter((slot) => slot.day === day)
      .sort((a, b) => a.startTime.localeCompare(b.startTime));
    for (let index = 1; index < daySlots.length; index += 1) {
      if (daySlots[index].startTime < daySlots[index - 1].endTime) {
        context.addIssue({
          code: "custom",
          message: `Working periods cannot overlap on ${day}`,
        });
        break;
      }
    }
  }
});

/**
 * Doctor validation schemas
 */
export const doctorSchemas = {
  createProfile: {
    body: z.object({
      specialization: z.string().min(2, "Specialization is required"),
      experience: z.coerce.number().int().nonnegative("Experience cannot be negative"),
      consultationFee: z.coerce.number().nonnegative("Consultation fee cannot be negative"),
      clinicAddress: z.string().min(5, "Clinic address is required"),
      availability: z.string().trim().min(1, "Availability is required").max(500),
    }),
  },
  
  updateProfile: {
    params: z.object({
      id: z.string().regex(/^[0-9a-fA-F]{24}$/, "Invalid doctor ID format"),
    }),
    body: z.object({
      specialization: z.string().min(2).optional(),
      experience: z.coerce.number().int().nonnegative().optional(),
      consultationFee: z.coerce.number().nonnegative().optional(),
      clinicAddress: z.string().min(5).optional(),
      availability: z.union([
        z.string().trim().max(500),
        updatedAvailability,
      ]).optional(),
      daysOff: z.array(z.enum(days)).optional(),
      leaveDates: z.array(dateString).max(200).optional(),
    }).refine((data) => Object.keys(data).length > 0, {
      message: "At least one field must be provided",
    }),
  },
  deleteProfile: {
    params: z.object({ id: z.string().regex(/^[0-9a-fA-F]{24}$/, "Invalid doctor ID format") }),
  },
  
  listAll: {
    query: z.object({
      page: z.coerce.number().int().positive().default(1),
      limit: z.coerce.number().int().positive().max(100).default(10),
      specialization: z.string().optional(),
      minFee: z.coerce.number().nonnegative().optional(),
      maxFee: z.coerce.number().nonnegative().optional(),
      minExperience: z.coerce.number().int().nonnegative().optional(),
      maxExperience: z.coerce.number().int().nonnegative().optional(),
    }),
  },

  filter: {
    body: z.object({
      specialization: z.string().optional(),
      minFee: z.coerce.number().nonnegative().optional(),
      maxFee: z.coerce.number().nonnegative().optional(),
      minExperience: z.coerce.number().int().nonnegative().optional(),
      maxExperience: z.coerce.number().int().nonnegative().optional(),
    }).refine((data) => data.minFee === undefined || data.maxFee === undefined || data.minFee <= data.maxFee, {
      message: "Minimum fee cannot exceed maximum fee",
    }).refine((data) => data.minExperience === undefined || data.maxExperience === undefined || data.minExperience <= data.maxExperience, {
      message: "Minimum experience cannot exceed maximum experience",
    }),
  },
  
  availableSeats: {
    params: z.object({
      id: z.string().regex(/^[0-9a-fA-F]{24}$/, "Invalid doctor ID format"),
    }),
    query: z.object({
      date: dateString,
    }),
  },
};
