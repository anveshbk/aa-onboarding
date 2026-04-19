
import { z } from "zod";

// ------------------ SCHEMAS ------------------

const ALLOWED_UNITS = ["Day", "Hour", "Month", "Year", "tenure"] as const;

const DurationSchema = z.object({
  number: z
    .string()
    .max(6, "Number too long")
    .regex(/^\d*$/, "Only digits allowed")
    .optional(),
  unit: z.enum(ALLOWED_UNITS).optional(),
});

const ConsentParamItemSchema = z.object({
  usecaseCategory: z.string().max(128).optional(),
  purposeCode: z.string().max(8).regex(/^[A-Za-z0-9]*$/).optional(),
  purposeText: z.string().max(1024).optional(),
  consentValidityPeriod: DurationSchema.optional(),
  fetchType: z.string().max(32).optional(),
  consentType: z.array(z.string().max(64)).max(10).optional(),
  fiTypes: z.array(z.string().max(64)).max(50).optional(),
  dataFetchFrequency: DurationSchema.optional(),
  fiDataRange: DurationSchema.optional(),
  dataLife: DurationSchema.optional(),
});

export const ConsentParametersSchema = z.object({
  consentParams: z.array(ConsentParamItemSchema).max(50).optional(),
});

// ------------------ TYPES ------------------

export interface Duration {
  number: string;
  unit: string;
}

export interface ConsentTemplate {
  usecaseCategory?: string;
  purposeText?: string;
  maxConsentValidity?: string;
  maxFiDataRange?: string;
  maxDataLife?: string;
  fetchType?: string;
  maxFrequency?: string;
  fiTypes?: string[];
  consentType?: string[];
}

export type ConsentTemplateMap = {
  [key: string]: ConsentTemplate | ConsentTemplate[];
};

export type ConsentTemplatesMap = {
  [regulator: string]: ConsentTemplateMap;
};

// ------------------ UTILS ------------------

// Convert common units to days using Gregorian averages so month/year math
// is internally consistent (12 * monthDays == yearDays).
const DAYS_PER_YEAR = 365.2425;
const DAYS_PER_MONTH = DAYS_PER_YEAR / 12;
const HOURS_PER_DAY = 24;

export const toDays = (value: number, unit: string): number => {
  switch (unit.toLowerCase()) {
    case 'hour': return value / HOURS_PER_DAY;
    case 'day': return value;
    case 'month': return value * DAYS_PER_MONTH;
    case 'year': return value * DAYS_PER_YEAR;
    default: return value;
  }
};

// Convert from days to a given unit
export const fromDays = (days: number, targetUnit: string): number => {
  switch (targetUnit.toLowerCase()) {
    case 'hour': return days * HOURS_PER_DAY;
    case 'day': return days;
    case 'month': return days / DAYS_PER_MONTH;
    case 'year': return days / DAYS_PER_YEAR;
    default: return days;
  }
};

// Parse frequency strings like "31 times per month" or "31 Month"
export const parseFrequencyString = (frequencyStr: string): Duration | null => {
  if (!frequencyStr || frequencyStr === "NA") return null;

  // First try to parse "X times per unit" format
  const regexTimesPerUnit = /(\d+)\s+times?\s+per\s+(\w+)/i;
  const matchTimesPerUnit = frequencyStr.match(regexTimesPerUnit);

  if (matchTimesPerUnit) {
    return {
      number: matchTimesPerUnit[1],
      unit: matchTimesPerUnit[2].charAt(0).toUpperCase() + matchTimesPerUnit[2].slice(1).toLowerCase()
    };
  }

  // Then try standard duration format "X Unit"
  return parsePeriodString(frequencyStr);
};

// Parse period strings like "6 Months", "20 years", "coterminous"
export const parsePeriodString = (periodStr: string): Duration | null => {
  if (!periodStr || periodStr === "NA") return null;

  if (periodStr.toLowerCase().includes("coterminous")) {
    return {
      number: "0",
      unit: "tenure"
    };
  }

  const regex = /(\d+)\s+(\w+)/i;
  const match = periodStr.match(regex);

  if (match) {
    let unit = match[2].toLowerCase();
    if (unit.endsWith('s')) unit = unit.slice(0, -1);
    unit = unit.charAt(0).toUpperCase() + unit.slice(1);
    return {
      number: match[1],
      unit: unit
    };
  }

  return null;
};

// Convert duration to readable string
export const durationToString = (duration: Duration | null): string => {
  if (!duration) return "";

  if (duration.unit === "tenure") {
    return "Coterminous with loan tenure";
  }

  return `${duration.number} ${duration.unit}${Number(duration.number) !== 1 ? 's' : ''}`;
};

// Convert a duration into another unit
export const convertDuration = (duration: Duration, targetUnit: string): Duration => {
  if (!duration.number || isNaN(Number(duration.number))) {
    return { number: "", unit: targetUnit };
  }

  const valueInDays = toDays(Number(duration.number), duration.unit);
  const convertedValue = fromDays(valueInDays, targetUnit);

  return {
    number: String(Math.floor(convertedValue)),
    unit: targetUnit
  };
};

// ------------------ VALIDATIONS ------------------

// General duration validation
export const validateDuration = (
  input: Duration | undefined,
  maxValue: Duration | null
): string | undefined => {
  if (!input || !maxValue) return undefined;
  if (maxValue.unit === "tenure") return undefined;

  if (!input.number || isNaN(Number(input.number))) return undefined;
  if (!maxValue.number || isNaN(Number(maxValue.number))) return undefined;

  const inputDays = toDays(Number(input.number), input.unit);
  const maxDays = toDays(Number(maxValue.number), maxValue.unit);

  // Small tolerance for floating point averages (e.g. 12 months vs 1 year).
  const EPS = 1e-6;
  if (inputDays - maxDays > EPS) {
    const convertedMax = Math.floor(fromDays(maxDays, input.unit));
    return `Maximum allowed is ${convertedMax} ${input.unit}${convertedMax !== 1 ? 's' : ''}`;
  }

  return undefined;
};

// Frequency validation - treats frequency like a duration internally but formats error messages as "X times per unit"
export const validateFrequency = (
  input: Duration | undefined,
  max: Duration | null
): { isValid: boolean; message?: string } => {
  if (!input || !max) return { isValid: true };
  if (!input.number || !max.number) return { isValid: true };
  if (isNaN(Number(input.number)) || isNaN(Number(max.number))) return { isValid: true };

  // Convert both to "times per day" for comparison
  const inputPerDay = Number(input.number) / toDays(1, input.unit);
  const maxPerDay = Number(max.number) / toDays(1, max.unit);

  if (inputPerDay > maxPerDay) {
    // Format the error message to be user-friendly
    return {
      isValid: false,
      message: `Maximum allowed frequency is ${max.number} times per ${max.unit.toLowerCase()}`
    };
  }

  return { isValid: true };
};
