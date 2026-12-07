import { z } from "zod";

export const loginSchema = z.object({
  email: z.email({ error: "Enter a valid email address." }),
  password: z.string().min(1, { error: "Enter your password." }).max(128, { error: "The password is too long." }),
  rememberMe: z.boolean(),
});

export const passwordSchema = z
  .string()
  .min(12, { error: "Use at least 12 characters." })
  .max(128, { error: "Use at most 128 characters." });

export const registerSchema = z
  .object({
    displayName: z
      .string()
      .trim()
      .min(1, { error: "Enter your name." })
      .max(200, { error: "Use at most 200 characters." }),
    email: z.email({ error: "Enter a valid email address." }).max(320, { error: "The email address is too long." }),
    password: passwordSchema,
    confirmPassword: z.string(),
  })
  .superRefine((value, ctx) => {
    if (value.password !== value.confirmPassword) {
      ctx.addIssue({ code: "custom", path: ["confirmPassword"], message: "The passwords do not match." });
    }
    const localPart = value.email.split("@")[0]?.toLowerCase() ?? "";
    if (localPart.length >= 3 && value.password.toLowerCase().includes(localPart)) {
      ctx.addIssue({ code: "custom", path: ["password"], message: "The password must not contain your email name." });
    }
  });

export const changePasswordSchema = z
  .object({
    currentPassword: z.string().min(1, { error: "Enter your current password." }),
    newPassword: passwordSchema,
    confirmPassword: z.string(),
  })
  .superRefine((value, ctx) => {
    if (value.newPassword !== value.confirmPassword) {
      ctx.addIssue({ code: "custom", path: ["confirmPassword"], message: "The passwords do not match." });
    }
  });

export const publicChannelSchema = z.object({
  handleOrId: z
    .string()
    .trim()
    .min(2, { error: "Enter a channel handle (@name), channel ID or channel URL." })
    .max(255, { error: "Use at most 255 characters." }),
});

/** Runs a Zod schema and returns the first message per top-level field. */
export function validate<T>(
  schema: z.ZodType<T>,
  values: unknown,
): { success: true; data: T } | { success: false; errors: Record<string, string> } {
  const result = schema.safeParse(values);
  if (result.success) return { success: true, data: result.data };
  const errors: Record<string, string> = {};
  for (const issue of result.error.issues) {
    const key = String(issue.path[0] ?? "form");
    if (!errors[key]) errors[key] = issue.message;
  }
  return { success: false, errors };
}
