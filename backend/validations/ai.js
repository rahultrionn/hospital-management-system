import { z } from "zod";

const clinicalText = (label, max = 5000) =>
  z.string().trim().min(1, `${label} is required`).max(max, `${label} is too long`);

export const aiSchemas = {
  symptomCheck: {
    body: z.object({ symptoms: clinicalText("Symptoms", 3000) }),
  },
  clinicalSummary: {
    body: z.object({
      appointmentId: z.string().regex(/^[0-9a-fA-F]{24}$/, "Invalid appointment ID"),
    }),
  },
  medicineRecommendation: {
    body: z.object({
      appointmentId: z.string().regex(/^[0-9a-fA-F]{24}$/, "Invalid appointment ID"),
      reason: z.string().trim().max(2000, "Appointment reason is too long").optional(),
    }),
  },
};
