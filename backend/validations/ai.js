import { z } from "zod";

const clinicalText = (label, max = 5000) =>
  z.string().trim().min(1, `${label} is required`).max(max, `${label} is too long`);

export const aiSchemas = {
  symptomCheck: {
    body: z.object({ symptoms: clinicalText("Symptoms", 3000) }),
  },
  clinicalSummary: {
    body: z.object({
      reason: clinicalText("Appointment reason", 2000),
      patientHistory: z.array(z.string().max(500)).max(100).optional(),
    }),
  },
  medicineRecommendation: {
    body: z.object({
      symptoms: clinicalText("Symptoms", 3000),
      history: z.string().max(5000).optional(),
    }),
  },
};
