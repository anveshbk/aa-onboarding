
import { z } from "zod";

// Only permit http(s) URLs. Blocks javascript:, data:, file:, etc. that could
// lead to XSS when these values are later rendered as anchor hrefs.
const safeHttpUrl = z
  .string()
  .url({ message: "Please enter a valid URL" })
  .refine((u) => /^https?:\/\//i.test(u), {
    message: "URL must start with http:// or https://",
  });

export const UserJourneySettingsSchema = z.object({
  userJourneyVideo: z.any().optional(),
  userJourneyVideoPassword: z.string().max(256).optional(),
  whitelistedUrls: z.array(safeHttpUrl).optional(),
  consentRequired: z.string().max(64).optional(),
  accountTypeFilter: z.boolean().optional(),
  fipSelectionInHostApp: z.boolean().optional(),
  maxFipLimit: z.string().max(8).optional(),
  singleFipMultiFip: z.string().max(32).optional(),
  accountSelectionType: z.string().max(32).optional(),
  targetedAutoDiscovery: z.boolean().optional(),
  targetedDiscoveryDetails: z.string().max(2000).optional(),
  onemoneyConsentRequestMode: z.string().max(64).optional(),
  consentAccountsFlow: z.string().max(128).optional(),
  consentAccountMode: z.string().max(64).optional(),
  consentApprovalMode: z.string().max(64).optional(),
  mobileVerified: z.boolean().optional(),
  verificationProcedure: z.string().max(2000).optional(),
  fiuLogoVisible: z.boolean().optional(),
  fiuLogo: z.any().optional(),
});
