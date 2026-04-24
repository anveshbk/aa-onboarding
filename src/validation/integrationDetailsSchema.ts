
import { z } from "zod";

const safeHttpUrl = z
  .string()
  .url({ message: "Please enter a valid URL" })
  .refine((u) => /^https?:\/\//i.test(u), {
    message: "URL must start with http:// or https://",
  })
  .optional()
  .or(z.literal(""));

export const IntegrationDetailsSchema = z.object({
  integrationType: z.object({
    webRedirection: z.boolean().optional(),
    webRedirectionUrl: safeHttpUrl,
    sdk: z.boolean().optional(),
    sdkVersion: z.string().max(64).optional(),
    assisted: z.boolean().optional(),
    detached: z.boolean().optional(),
  }).optional(),
  integrationMode: z.string().max(64).optional(),
  figmaUrl: safeHttpUrl,
});
