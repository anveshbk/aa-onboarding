
import { z } from "zod";

// Guardrails for RegExp constructed from externally-sourced patterns.
// Keep patterns short and reject nested unbounded quantifiers that can lead
// to catastrophic backtracking.
const MAX_PATTERN_LENGTH = 200;
const UNSAFE_NESTED_QUANTIFIER = /(\([^)]*[*+][^)]*\))[*+]|(\[[^\]]+\][*+]){2,}/;

const safeRegExp = (pattern: string): RegExp | null => {
  if (typeof pattern !== "string" || pattern.length === 0) return null;
  if (pattern.length > MAX_PATTERN_LENGTH) return null;
  if (UNSAFE_NESTED_QUANTIFIER.test(pattern)) return null;
  try {
    return new RegExp(pattern);
  } catch {
    return null;
  }
};

const FORBIDDEN_KEYS = new Set(["__proto__", "prototype", "constructor"]);
const isSafeKey = (key: string): boolean =>
  typeof key === "string" && !FORBIDDEN_KEYS.has(key);

// Function to create dynamic validation schema based on JSON config
export const createFieldSchema = (field: any) => {
  if (!field) {
    return z.any().optional();
  }

  if (field.type === "contact") {
    // Handle contact type fields (with nested fields)
    return createContactSchema(field);
  }
  
  if (field.type === "fileOrLink") {
    // Handle file or link type fields
    return createFileOrLinkSchema(field);
  }
  
  if (field.type === "multipleInputs" && field.inputType === "url") {
    // Handle arrays of URLs
    return createUrlArraySchema(field);
  }
  
  if (field.type === "multipleOptions") {
    // Handle multiple options type
    return createMultipleOptionsSchema(field);
  }
  
  if (field.type === "toggle") {
    // Handle toggle fields (boolean)
    return field.required 
      ? z.boolean({ required_error: `${field.name} is required` })
      : z.boolean().optional();
  }
  
  if (field.type === "dropdown") {
    // Handle dropdown fields
    return field.required 
      ? z.string({ required_error: `${field.name} is required` }).min(1, `${field.name} is required`)
      : z.string().optional();
  }
  
  if (field.type === "date") {
    // Handle date fields
    return field.required 
      ? z.string().min(1, { message: `${field.name} is required` })
      : z.string().optional();
  }

  if (field.type === "color") {
    // Handle color fields
    let schema = z.string();
    if (field.required) {
      schema = schema.min(1, { message: `${field.name} is required` });
    }
    // Add regex for hex color validation if needed
    return field.required ? schema : schema.optional();
  }
  
  // Default case for text fields
  let schema = z.string();
  
  // Apply required validation if specified
  if (field.required) {
    schema = schema.min(1, { message: `${field.name} is required` });
  }
  
  // Apply additional validations if specified
  if (field.validation) {
    if (field.validation.minLength) {
      schema = schema.min(field.validation.minLength, {
        message: `${field.name} must be at least ${field.validation.minLength} characters`
      });
    }
    
    if (field.validation.maxLength) {
      schema = schema.max(field.validation.maxLength, {
        message: `${field.name} must not exceed ${field.validation.maxLength} characters`
      });
    }
    
    if (field.validation.pattern) {
      const re = safeRegExp(field.validation.pattern);
      if (re) {
        schema = schema.regex(re, {
          message: field.validation.message || `Invalid format for ${field.name}`
        });
      }
    }
    
    if (field.validation.type === "email") {
      schema = schema.email({ message: `Please enter a valid email address` });
    }
    
    if (field.validation.type === "url") {
      schema = schema.url({ message: `Please enter a valid URL` });
    }
    
    if (field.validation.type === "phone") {
      const re = safeRegExp(field.validation.pattern || "^[0-9]{10}$") ?? /^[0-9]{10}$/;
      schema = schema.regex(re, {
        message: field.validation.message || "Please enter a valid phone number"
      });
    }
  }

  // Apply a default max length to every text field to prevent log/storage DoS.
  if (!field.validation?.maxLength) {
    schema = schema.max(2048, {
      message: `${field.name} is too long`,
    });
  }

  // Make field optional after applying all validations if not required
  return field.required ? schema : schema.optional();
};

// Helper for contact type fields with nested validation
const createContactSchema = (field: any) => {
  const contactSchema: Record<string, any> = Object.create(null);

  // Define default validations for contact fields
  const validationRules = field.validation || {
    name: { required: field.required },
    email: { required: field.required, type: "email" },
    mobileNumber: { required: field.required, type: "phone" },
    designation: { required: field.required }
  };
  
  // Name validation
  let nameSchema = z.string().max(100, { message: "Name is too long" });
  if (validationRules.name?.required) {
    nameSchema = nameSchema.min(1, { message: "Name is required" });
  }
  if (validationRules.name?.minLength) {
    nameSchema = nameSchema.min(validationRules.name.minLength, {
      message: `Name must be at least ${validationRules.name.minLength} characters`
    });
  }
  contactSchema.name = validationRules.name?.required ? nameSchema : nameSchema.optional();

  // Email validation
  let emailSchema = z.string().max(254, { message: "Email is too long" });
  if (validationRules.email?.required) {
    emailSchema = emailSchema.min(1, { message: "Email is required" });
  }
  if (validationRules.email?.type === "email") {
    emailSchema = emailSchema.email({ message: "Please enter a valid email address" });
  }
  contactSchema.email = validationRules.email?.required ? emailSchema : emailSchema.optional();

  // Mobile number validation
  let mobileSchema = z.string().max(20, { message: "Mobile number is too long" });
  if (validationRules.mobileNumber?.required) {
    mobileSchema = mobileSchema.min(1, { message: "Mobile number is required" });
  }
  if (validationRules.mobileNumber?.pattern) {
    const re = safeRegExp(validationRules.mobileNumber.pattern);
    if (re) {
      mobileSchema = mobileSchema.regex(re, {
        message: validationRules.mobileNumber.message || "Please enter a valid mobile number"
      });
    }
  }
  contactSchema.mobileNumber = validationRules.mobileNumber?.required ? mobileSchema : mobileSchema.optional();
  
  // Designation validation
  let designationSchema = z.string().max(100, { message: "Designation is too long" });
  if (validationRules.designation?.required) {
    designationSchema = designationSchema.min(1, { message: "Designation is required" });
  }
  contactSchema.designation = validationRules.designation?.required ? designationSchema : designationSchema.optional();
  
  return z.object(contactSchema);
};

// Helper for file or link type fields
const createFileOrLinkSchema = (field: any) => {
  const refinement = (data: any) => {
    if (field.required) {
      return !!(data.file || data.url);
    }
    return true;
  };
  
  // Create schema with file type validation
  return z.object({
    file: z.any().optional(),
    url: z.string().optional(),
    password: z.string().optional(),
  }).refine(refinement, {
    message: `${field.name} is required. Please provide a file or link.`,
    path: ["file"]
  });
};

// Helper for URL array fields
const createUrlArraySchema = (field: any) => {
  const urlSchema = field.required 
    ? z.array(z.string().url({ message: "Please enter a valid URL" })).min(1, { message: `At least one ${field.name} is required` })
    : z.array(z.string().url({ message: "Please enter a valid URL" })).optional();
  
  return urlSchema;
};

// Helper for multiple options fields
const createMultipleOptionsSchema = (field: any) => {
  const optionsSchema: Record<string, any> = Object.create(null);

  const options: any[] = Array.isArray(field.options) ? field.options : [];
  options.forEach((option: any) => {
    if (option && isSafeKey(option.id)) {
      optionsSchema[option.id] = z.boolean().optional();
    }
  });

  const refinePath = options[0] && isSafeKey(options[0].id)
    ? [options[0].id]
    : [];

  return z.object(optionsSchema).refine(data => {
    if (field.required) {
      return Object.values(data).some(value => value === true);
    }
    return true;
  }, {
    message: `Please select at least one ${field.name} option`,
    ...(refinePath.length ? { path: refinePath } : {}),
  });
};
