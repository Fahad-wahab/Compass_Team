import { z } from 'zod';

export const DEGREE_LEVELS = ['BACHELOR', 'MASTER', 'PHD', 'GRADUATED'] as const;
export type DegreeLevel = (typeof DEGREE_LEVELS)[number];

export const DEGREE_LEVEL_LABELS: Record<DegreeLevel, string> = {
  BACHELOR: "Bachelor's Student",
  MASTER: "Master's Student",
  PHD: 'PhD / Doctoral Researcher',
  GRADUATED: 'Recent Graduate',
};

export const OPPORTUNITY_TYPES = ['INTERNSHIP', 'JOB', 'SCHOLARSHIP'] as const;
export type OpportunityType = (typeof OPPORTUNITY_TYPES)[number];

export const REGION_FOCUSES = ['PAKISTAN', 'INTERNATIONAL', 'REMOTE_GLOBAL'] as const;
export type RegionFocus = (typeof REGION_FOCUSES)[number];

export const REGION_FOCUS_LABELS: Record<RegionFocus, string> = {
  PAKISTAN: 'Pakistan Track',
  INTERNATIONAL: 'International Track',
  REMOTE_GLOBAL: 'Remote / Global Track',
};

export const OPPORTUNITY_SCOPES = ['ALL', 'PAKISTAN', 'INTERNATIONAL'] as const;
export type OpportunityScope = (typeof OPPORTUNITY_SCOPES)[number];

const HttpUrlSchema = z
  .string()
  .trim()
  .url('Must be a valid URL')
  .max(500)
  .refine((val) => val.startsWith('https://') || val.startsWith('http://'), {
    message: 'URL must start with http:// or https://',
  });

export const ExternalIdSchema = z
  .string()
  .trim()
  .regex(/^[a-zA-Z0-9_-]{1,128}$/, 'Invalid opportunity identifier');

export const ExperienceEntrySchema = z.object({
  title: z
    .string()
    .trim()
    .min(1, 'Role or project title is required')
    .max(150, 'Title must be 150 characters or fewer'),
  org: z
    .string()
    .trim()
    .min(1, 'Organization or university is required')
    .max(150, 'Organization must be 150 characters or fewer'),
  duration: z
    .string()
    .trim()
    .min(1, 'Duration is required (e.g. Jun 2025 – Aug 2025)')
    .max(80, 'Duration must be 80 characters or fewer'),
  description: z
    .string()
    .trim()
    .max(1000, 'Description must be 1,000 characters or fewer'),
});

export type ExperienceEntry = z.infer<typeof ExperienceEntrySchema>;

export const ProfileStep1Schema = z.object({
  name: z
    .string()
    .trim()
    .min(1, 'Full name is required')
    .max(120, 'Name must be 120 characters or fewer'),
  fieldOfStudy: z
    .string()
    .trim()
    .min(2, 'Field of study must be at least 2 characters')
    .max(150, 'Field of study must be 150 characters or fewer'),
  degreeLevel: z.enum(DEGREE_LEVELS, {
    message: 'Please select your degree level',
  }),
  location: z
    .string()
    .trim()
    .min(2, 'City is required')
    .max(120, 'City must be 120 characters or fewer'),
  country: z
    .string()
    .trim()
    .min(2, 'Country is required')
    .max(100, 'Country must be 100 characters or fewer')
    .default('Pakistan'),
  willingToRelocate: z.boolean(),
});

export const ProfileStep2Schema = z.object({
  interests: z
    .array(
      z
        .string()
        .trim()
        .min(1, 'Interest cannot be empty')
        .max(80, 'Each interest must be 80 characters or fewer'),
    )
    .min(1, 'Add at least 1 interest to tailor your opportunities')
    .max(20, 'You can add up to 20 interests'),
});

export const ProfileStep3Schema = z.object({
  experience: z
    .array(ExperienceEntrySchema)
    .max(15, 'You can add up to 15 experience entries'),
});

export const ProfileInputSchema = ProfileStep1Schema.merge(ProfileStep2Schema).merge(
  ProfileStep3Schema,
);

export type ProfileInput = z.infer<typeof ProfileInputSchema>;

export const ProfileDataSchema = z.object({
  fieldOfStudy: z.string(),
  degreeLevel: z.enum(DEGREE_LEVELS),
  interests: z.array(z.string()),
  experience: z.array(ExperienceEntrySchema),
  location: z.string(),
  country: z.string(),
  willingToRelocate: z.boolean(),
  createdAt: z.string(),
  updatedAt: z.string(),
});

export type ProfileData = z.infer<typeof ProfileDataSchema>;

export const UserDataSchema = z.object({
  email: z.string().email(),
  name: z.string(),
  createdAt: z.string(),
});

export type UserData = z.infer<typeof UserDataSchema>;

export const ProfileApiResponseSchema = z.object({
  exists: z.boolean(),
  user: z.object({
    email: z.string(),
    name: z.string(),
  }),
  profile: ProfileDataSchema.nullable(),
});

export type ProfileApiResponse = z.infer<typeof ProfileApiResponseSchema>;

export const MilestoneSchema = z.object({
  id: z.string().min(1).max(64),
  title: z.string().min(2).max(150),
  timeframe: z.string().min(2).max(80),
  action: z.string().min(2).max(400),
  completed: z.boolean(),
});

export type Milestone = z.infer<typeof MilestoneSchema>;

export const CareerTrackSchema = z.object({
  id: z.string().min(1).max(64),
  title: z.string().min(2).max(150),
  regionFocus: z.enum(REGION_FOCUSES),
  fitSummary: z.string().min(5).max(500),
  timeline: z.string().min(2).max(100),
  targetRoles: z.array(z.string().min(1).max(100)).min(1).max(8),
  requiredSkills: z.array(z.string().min(1).max(80)).min(1).max(12),
  milestones: z.array(MilestoneSchema).min(1).max(8),
});

export type CareerTrack = z.infer<typeof CareerTrackSchema>;

export const CareerPathwayGeneratedSchema = z.object({
  summary: z.string().min(10).max(1500),
  tracks: z.array(CareerTrackSchema).min(1).max(5),
});

export type CareerPathwayGenerated = z.infer<typeof CareerPathwayGeneratedSchema>;

export const CareerPathwayDataSchema = CareerPathwayGeneratedSchema.extend({
  profileUpdatedAt: z.string().min(1).max(80),
  generatedAt: z.string(),
  updatedAt: z.string(),
});

export type CareerPathwayData = z.infer<typeof CareerPathwayDataSchema>;

export const CareerPathwayApiResponseSchema = z.object({
  exists: z.boolean(),
  profileStale: z.boolean(),
  pathway: CareerPathwayDataSchema.nullable(),
});

export type CareerPathwayApiResponse = z.infer<typeof CareerPathwayApiResponseSchema>;

export const ToggleMilestoneInputSchema = z.object({
  trackId: z.string().min(1).max(64),
  milestoneId: z.string().min(1).max(64),
  completed: z.boolean(),
});

export type ToggleMilestoneInput = z.infer<typeof ToggleMilestoneInputSchema>;

export const GroundingSourceSchema = z.object({
  title: z.string().min(1).max(200),
  url: HttpUrlSchema,
});

export type GroundingSource = z.infer<typeof GroundingSourceSchema>;

export const DiscoveredOpportunitySchema = z.object({
  externalId: ExternalIdSchema,
  type: z.enum(OPPORTUNITY_TYPES),
  title: z.string().min(1).max(200),
  organization: z.string().min(1).max(150),
  location: z.string().min(1).max(150),
  isInternational: z.boolean(),
  url: HttpUrlSchema,
  matchScore: z.number().min(0).max(100),
  readinessScore: z.number().min(0).max(100),
  readinessLabel: z.string().min(1).max(60),
  deadline: z.string().max(60).nullable(),
  matchReason: z.string().min(5).max(400),
  sourceType: z.enum(['WEB_SEARCH', 'CURATED_CATALOG', 'AI_MATCHED']),
});

export type DiscoveredOpportunity = z.infer<typeof DiscoveredOpportunitySchema>;

export const DiscoverOpportunitiesRequestSchema = z.object({
  type: z.enum(['INTERNSHIP', 'JOB']),
  scope: z.enum(OPPORTUNITY_SCOPES).default('ALL'),
  forceRefresh: z.boolean().default(false),
});

export type DiscoverOpportunitiesRequest = z.infer<typeof DiscoverOpportunitiesRequestSchema>;

export const DiscoverOpportunitiesResponseSchema = z.object({
  items: z.array(DiscoveredOpportunitySchema),
  groundingSources: z.array(GroundingSourceSchema),
  grounded: z.boolean().default(true),
  cached: z.boolean(),
  generatedAt: z.string(),
});

export type DiscoverOpportunitiesResponse = z.infer<typeof DiscoverOpportunitiesResponseSchema>;

export const SaveOpportunityInputSchema = z.object({
  externalId: ExternalIdSchema,
  type: z.enum(OPPORTUNITY_TYPES),
  title: z.string().min(1).max(200),
  organization: z.string().min(1).max(150),
  location: z.string().min(1).max(150),
  url: HttpUrlSchema,
  matchScore: z.number().min(0).max(100),
  readinessScore: z.number().min(0).max(100),
  readinessLabel: z.string().min(1).max(60),
  deadline: z.string().max(60).nullable(),
});

export type SaveOpportunityInput = z.infer<typeof SaveOpportunityInputSchema>;

export const SavedOpportunitySchema = SaveOpportunityInputSchema.extend({
  savedAt: z.string(),
});

export type SavedOpportunity = z.infer<typeof SavedOpportunitySchema>;

export const SavedOpportunitiesListResponseSchema = z.object({
  items: z.array(SavedOpportunitySchema),
});

export type SavedOpportunitiesListResponse = z.infer<
  typeof SavedOpportunitiesListResponseSchema
>;

export const ScholarshipSchema = z.object({
  externalId: ExternalIdSchema,
  title: z.string().min(1).max(200),
  organization: z.string().min(1).max(150),
  country: z.string().min(1).max(100),
  degreeLevels: z.array(z.enum(DEGREE_LEVELS)),
  fields: z.array(z.string().min(1).max(100)),
  eligibility: z.string().min(1).max(1000),
  deadline: z.string().max(60).nullable(),
  url: HttpUrlSchema,
  isInternational: z.boolean(),
  description: z.string().min(1).max(2000),
});

export type Scholarship = z.infer<typeof ScholarshipSchema>;

export const DiscoveredScholarshipSchema = DiscoveredOpportunitySchema.extend({
  type: z.literal('SCHOLARSHIP'),
  country: z.string().min(1).max(100),
  degreeLevels: z.array(z.string().min(1).max(40)),
  fields: z.array(z.string().min(1).max(100)),
  eligibility: z.string().min(1).max(1000),
  description: z.string().min(1).max(2000),
});

export type DiscoveredScholarship = z.infer<typeof DiscoveredScholarshipSchema>;

export const DiscoverScholarshipsRequestSchema = z.object({
  scope: z.enum(OPPORTUNITY_SCOPES).default('ALL'),
  degreeFilter: z.enum(['ALL', ...DEGREE_LEVELS]).default('ALL'),
  forceRefresh: z.boolean().default(false),
});

export type DiscoverScholarshipsRequest = z.infer<typeof DiscoverScholarshipsRequestSchema>;

export const DiscoverScholarshipsResponseSchema = z.object({
  items: z.array(DiscoveredScholarshipSchema),
  groundingSources: z.array(GroundingSourceSchema),
  grounded: z.boolean().default(true),
  cached: z.boolean(),
  generatedAt: z.string(),
});

export type DiscoverScholarshipsResponse = z.infer<typeof DiscoverScholarshipsResponseSchema>;

export const DashboardResponseSchema = z.object({
  profileExists: z.boolean(),
  user: z.object({
    email: z.string(),
    name: z.string(),
  }),
  profile: ProfileDataSchema.nullable(),
  savedOpportunities: z.array(SavedOpportunitySchema),
  pathway: CareerPathwayDataSchema.nullable(),
  profileStale: z.boolean(),
});

export type DashboardResponse = z.infer<typeof DashboardResponseSchema>;
