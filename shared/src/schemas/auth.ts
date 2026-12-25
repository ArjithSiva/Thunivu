import { z } from 'zod';
import { UserRoleSchema } from './common.js';
import { AVATAR_IDS } from '../constants/avatars.js';
import { COURSE_CODES } from '../constants/courses.js';

export const SchoolMediumSchema = z.enum(['tamil', 'english', 'other']);
export type SchoolMedium = z.infer<typeof SchoolMediumSchema>;

export const DisplayModeSchema = z.enum(['pseudonym', 'real_name']);
export type DisplayMode = z.infer<typeof DisplayModeSchema>;

export const ConsentsSchema = z.object({
  isAdultConfirmed: z.boolean(),
  audioProcessing: z.boolean(),
  analytics: z.boolean(),
  transparencyAcknowledged: z.boolean().default(false),
  updatedAt: z.string().datetime().nullable().optional(),
});
export type Consents = z.infer<typeof ConsentsSchema>;

export const UserProfileSchema = z.object({
  name: z.string().trim().min(2, 'Enter your name (at least 2 characters).').max(80),
  college: z.string().trim().min(2, 'Enter your college name.').max(120),
  department: z.string().trim().min(2, 'Select your department.').max(40),
  semester: z.coerce.number().int().min(1).max(8),
  schoolMedium: SchoolMediumSchema,
  displayMode: DisplayModeSchema.default('pseudonym'),
  enrolledSubjects: z.array(z.enum(COURSE_CODES)).default([]),
});
export type UserProfile = z.infer<typeof UserProfileSchema>;

export const RegisterRequestSchema = z
  .object({
    role: z.enum(['student', 'faculty']).default('student'),
    email: z.string().trim().email('Enter a valid email address.').toLowerCase(),
    password: z
      .string()
      .min(8, 'Password must be at least 8 characters.')
      .max(128, 'Password is too long.'),
    name: z.string().trim().min(2, 'Enter your full name.').max(80),
    college: z.string().trim().min(2, 'Enter your college name.').max(120),
    department: z.string().trim().min(2, 'Enter your department.').max(40),
    semester: z.coerce.number().int().min(1).max(8).default(1),
    schoolMedium: SchoolMediumSchema.default('tamil'),
    facultyInviteCode: z.string().trim().optional(),
    consents: z.object({
      isAdultConfirmed: z.boolean(),
      audioProcessing: z.boolean().refine((v) => v, {
        message: 'Consent for audio processing is required to use speaking practice.',
      }),
      analytics: z.boolean().refine((v) => v, {
        message: 'Consent for anonymized analytics is required.',
      }),
      transparencyAcknowledged: z.boolean().default(false),
    }),
  })
  .superRefine((data, ctx) => {
    if (data.role === 'faculty' && (!data.facultyInviteCode || data.facultyInviteCode.length === 0)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['facultyInviteCode'],
        message: 'Faculty registration requires an invite code.',
      });
    }
  });
export type RegisterRequest = z.infer<typeof RegisterRequestSchema>;

export const LoginRequestSchema = z.object({
  email: z.string().trim().email('Enter a valid email address.').toLowerCase(),
  password: z.string().min(1, 'Enter your password.'),
});
export type LoginRequest = z.infer<typeof LoginRequestSchema>;

export const UpdateProfileRequestSchema = z.object({
  displayMode: DisplayModeSchema.optional(),
  pseudonym: z
    .string()
    .trim()
    .min(3, 'Pseudonym must be at least 3 characters.')
    .max(30, 'Pseudonym must be at most 30 characters.')
    .regex(/^[A-Za-z0-9_]+$/, 'Use letters, numbers, or underscore only.')
    .optional(),
  avatar: z.enum(AVATAR_IDS).optional(),
  enrolledSubjects: z.array(z.enum(COURSE_CODES)).max(12).optional(),
  baselineConfidence: z.coerce.number().int().min(1).max(5).optional(),
  consents: z
    .object({
      isAdultConfirmed: z.boolean().optional(),
      audioProcessing: z.boolean().optional(),
      analytics: z.boolean().optional(),
      transparencyAcknowledged: z.boolean().optional(),
    })
    .optional(),
});
export type UpdateProfileRequest = z.infer<typeof UpdateProfileRequestSchema>;

export const VerifyEmailRequestSchema = z.object({
  token: z.string().trim().min(10, 'Verification token is invalid.'),
});

export const PasswordResetRequestSchema = z.object({
  email: z.string().trim().email('Enter a valid email address.').toLowerCase(),
});

export const PasswordResetConfirmSchema = z.object({
  token: z.string().trim().min(10, 'Reset token is invalid.'),
  newPassword: z.string().min(8, 'Password must be at least 8 characters.').max(128),
});

export const PublicUserSchema = z.object({
  id: z.string(),
  email: z.string().email(),
  role: UserRoleSchema,
  emailVerified: z.boolean(),
  profile: UserProfileSchema,
  pseudonym: z.string(),
  avatar: z.string(),
  consents: ConsentsSchema,
  baselineConfidence: z.number().int().min(1).max(5).nullable(),
  canJoinPeerRooms: z.boolean(),
  onboardingComplete: z.boolean(),
  createdAt: z.string().datetime(),
});
export type PublicUser = z.infer<typeof PublicUserSchema>;

export const AuthResponseSchema = z.object({
  user: PublicUserSchema,
  demoNotice: z.string().nullable().optional(),
});
export type AuthResponse = z.infer<typeof AuthResponseSchema>;

export const SocketTokenResponseSchema = z.object({
  token: z.string(),
  expiresInSeconds: z.number().int().positive(),
});
export type SocketTokenResponse = z.infer<typeof SocketTokenResponseSchema>;

export const CsrfTokenResponseSchema = z.object({
  csrfToken: z.string().min(16),
});
export type CsrfTokenResponse = z.infer<typeof CsrfTokenResponseSchema>;
