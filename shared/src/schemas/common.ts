import { z } from 'zod';

export const ApiErrorSchema = z.object({
  error: z.object({
    code: z.string(),
    message: z.string(),
    details: z.unknown().optional(),
  }),
});

export type ApiError = z.infer<typeof ApiErrorSchema>;

export const UserRoleSchema = z.enum(['student', 'faculty', 'admin']);
export type UserRole = z.infer<typeof UserRoleSchema>;
