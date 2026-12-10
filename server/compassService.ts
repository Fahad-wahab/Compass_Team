import { Type, type Schema } from '@google/genai';
import { z } from 'zod';
import {
  CareerPathwayGeneratedSchema,
  DEGREE_LEVEL_LABELS,
  DiscoveredOpportunitySchema,
  DiscoveredScholarshipSchema,
  type CareerPathwayGenerated,
  type DegreeLevel,
  type DiscoveredOpportunity,
  type DiscoveredScholarship,
  type GroundingSource,
  type OpportunityScope,
  type ProfileData,
} from '../src/shared/schemas.ts';
import { GeminiApiError, generateGroundedSearch, generateStructured } from './gemini.ts';
import { CURATED_SCHOLARSHIPS } from './scholarshipsCatalog.ts';

const CACHE_TTL_MS = 15 * 60 * 1000;
const GROUNDING_COOLDOWN_MS = 10 * 60 * 1000;

let groundingCooldownUntil = 0;

interface CacheEntry<T> {
  value: T;
  expiresAt: number;
}

interface OpportunityDiscoveryResult {
  items: DiscoveredOpportunity[];
  groundingSources: GroundingSource[];
  grounded: boolean;
  generatedAt: string;
}

interface ScholarshipDiscoveryResult {
  items: DiscoveredScholarship[];
  groundingSources: GroundingSource[];
  grounded: boolean;
  generatedAt: string;
}

const opportunitiesCache = new Map<string, CacheEntry<OpportunityDiscoveryResult>>();
const scholarshipsCache = new Map<string, CacheEntry<ScholarshipDiscoveryResult>>();

const inFlightOpportunities = new Map<string, Promise<OpportunityDiscoveryResult>>();
const inFlightScholarships = new Map<string, Promise<ScholarshipDiscoveryResult>>();

function sanitizeId(raw: string, fallbackPrefix: string, index: number): string {
  const cleaned = raw
    .toLowerCase()
    .replace(/[^a-z0-9_-]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 100);
  return cleaned.length > 0 ? cleaned : `${fallbackPrefix}-${index + 1}`;
}

function formatProfileContext(profile: ProfileData, userName: string): string {
  const experienceSummary =
    profile.experience.length === 0
      ? 'No formal work experience listed yet (early-career student/graduate).'
      : profile.experience
          .map(
            (exp, idx) =>
              `${idx + 1}. ${exp.title} at ${exp.org} (${exp.duration})${
                exp.description ? ` — ${exp.description}` : ''
              }`,
          )
          .join('\n');

  return [
    `Student Name: ${userName}`,
    `Field of Study: ${profile.fieldOfStudy}`,
    `Degree Level: ${DEGREE_LEVEL_LABELS[profile.degreeLevel]} (${profile.degreeLevel})`,
    `Location: ${profile.location}, ${profile.country}`,
    `Willing to Relocate: ${profile.willingToRelocate ? 'Yes (open to other cities & international options)' : 'No (prefers local or remote options)'}`,
    `Interests: ${profile.interests.join(', ')}`,
    `Experience:\n${experienceSummary}`,
  ].join('\n');
}

const CareerPathwayGeminiSchema: Schema = {
  type: Type.OBJECT,
  properties: {
    summary: {
      type: Type.STRING,
      description: 'Concise 2-3 sentence strategic overview tailored to the student.',
    },
    tracks: {
      type: Type.ARRAY,
      description: 'Exactly 3 distinct, actionable career tracks.',
      items: {
        type: Type.OBJECT,
        properties: {
          id: { type: Type.STRING },
          title: { type: Type.STRING },
          regionFocus: {
            type: Type.STRING,
            enum: ['PAKISTAN', 'INTERNATIONAL', 'REMOTE_GLOBAL'],
          },
          fitSummary: { type: Type.STRING },
          timeline: { type: Type.STRING },
          targetRoles: {
            type: Type.ARRAY,
            items: { type: Type.STRING },
          },
          requiredSkills: {
            type: Type.ARRAY,
            items: { type: Type.STRING },
          },
          milestones: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                id: { type: Type.STRING },
                title: { type: Type.STRING },
                timeframe: { type: Type.STRING },
                action: { type: Type.STRING },
                completed: { type: Type.BOOLEAN },
              },
              required: ['id', 'title', 'timeframe', 'action', 'completed'],
            },
          },
        },
        required: [
          'id',
          'title',
          'regionFocus',
          'fitSummary',
          'timeline',
          'targetRoles',
          'requiredSkills',
          'milestones',
        ],
      },
    },
  },
  required: ['summary', 'tracks'],
};

export async function generateCareerPathwayForProfile(
  profile: ProfileData,
  userName: string,
): Promise<CareerPathwayGenerated> {
  const prompt = `You are Compass, an expert career advisor for university students and recent graduates in Pakistan exploring both domestic and international pathways.

Generate a personalized, realistic 3-track Career Pathway plan for this student:
${formatProfileContext(profile, userName)}

Requirements:
1. Create exactly 3 distinct career tracks:
   - Track 1: Strongest domestic Pakistan track ("PAKISTAN") aligned with major hubs like Lahore, Karachi, Islamabad, or regional industry.
   - Track 2: ${profile.willingToRelocate ? 'International career or funded graduate/fellowship pathway ("INTERNATIONAL") realistic for Pakistani graduates.' : 'Remote global career pathway ("REMOTE_GLOBAL") accessible from Pakistan without relocating.'}
   - Track 3: Complementary specialist or cross-disciplinary growth track ("REMOTE_GLOBAL" or "INTERNATIONAL" or "PAKISTAN" depending on relocation preference).
2. Keep targetRoles (2-4 per track), requiredSkills (4-6 per track), and milestones (4 concrete steps per track) crisp, practical, and tailored to the student's current degree level (${profile.degreeLevel}) and experience.
3. Set every milestone's "completed" field to false.
4. Use clean alphanumeric-hyphen IDs like "track-1" and "m-1-1".`;

  const generated = await generateStructured<CareerPathwayGenerated>(
    prompt,
    CareerPathwayGeminiSchema,
    CareerPathwayGeneratedSchema,
  );

  return {
    summary: generated.summary.slice(0, 1500),
    tracks: generated.tracks.slice(0, 5).map((track, tIdx) => ({
      ...track,
      id: sanitizeId(track.id, 'track', tIdx).slice(0, 64),
      milestones: track.milestones.slice(0, 8).map((m, mIdx) => ({
        ...m,
        id: sanitizeId(m.id, `m-${tIdx + 1}`, mIdx).slice(0, 64),
        completed: false,
      })),
    })),
  };
}

const RankedOpportunitiesSchema = z.object({
  items: z.array(DiscoveredOpportunitySchema).min(1).max(10),
});

const RankedOpportunitiesGeminiSchema: Schema = {
  type: Type.OBJECT,
  properties: {
    items: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          externalId: { type: Type.STRING },
          type: { type: Type.STRING, enum: ['INTERNSHIP', 'JOB'] },
          title: { type: Type.STRING },
          organization: { type: Type.STRING },
          location: { type: Type.STRING },
          isInternational: { type: Type.BOOLEAN },
          url: { type: Type.STRING },
          matchScore: { type: Type.NUMBER },
          readinessScore: { type: Type.NUMBER },
          readinessLabel: {
            type: Type.STRING,
            description: 'One of: Ready Now, Competitive, Stretch',
          },
          deadline: { type: Type.STRING, nullable: true },
          matchReason: { type: Type.STRING },
          sourceType: { type: Type.STRING, enum: ['WEB_SEARCH', 'AI_MATCHED'] },
        },
        required: [
          'externalId',
          'type',
          'title',
          'organization',
          'location',
          'isInternational',
          'url',
          'matchScore',
          'readinessScore',
          'readinessLabel',
          'deadline',
          'matchReason',
          'sourceType',
        ],
      },
    },
  },
  required: ['items'],
};

export async function discoverOpportunitiesForProfile(
  uid: string,
  profile: ProfileData,
  userName: string,
  type: 'INTERNSHIP' | 'JOB',
  scope: OpportunityScope,
  forceRefresh: boolean,
): Promise<OpportunityDiscoveryResult & { cached: boolean }> {
  const cacheKey = `${uid}:${type}:${scope}:${profile.updatedAt}`;
  if (!forceRefresh) {
    const hit = opportunitiesCache.get(cacheKey);
    if (hit && hit.expiresAt > Date.now()) {
      return { ...hit.value, cached: true };
    }
    const existingPromise = inFlightOpportunities.get(cacheKey);
    if (existingPromise) {
      const value = await existingPromise;
      return { ...value, cached: false };
    }
  }

  const execution = (async (): Promise<OpportunityDiscoveryResult> => {
    const label = type === 'INTERNSHIP' ? 'internships' : 'entry-level or graduate jobs';
    const scopeInstruction =
      scope === 'PAKISTAN'
        ? `Focus strictly on opportunities in Pakistan (e.g., ${profile.location}, Lahore, Karachi, Islamabad, or Pakistan-based remote roles).`
        : scope === 'INTERNATIONAL'
          ? 'Focus on international or global remote opportunities open to Pakistani applicants.'
          : profile.willingToRelocate
            ? `Include a balanced mix of opportunities in ${profile.country} and international / remote global programs open to Pakistani applicants.`
            : `Focus primarily on opportunities in ${profile.country} and global remote openings accessible without relocating.`;

    const searchPrompt = `Find current, real ${label} open to students or recent graduates matching this profile:
${formatProfileContext(profile, userName)}

Geographic focus: ${scopeInstruction}
Return real organizations, official job boards, and verified application or program pages found via search.`;

    let groundedSummary = '';
    let groundingSources: GroundingSource[] = [];
    let isGrounded = false;

    if (Date.now() >= groundingCooldownUntil) {
      try {
        const grounded = await generateGroundedSearch(searchPrompt);
        groundedSummary = grounded.summaryText;
        groundingSources = grounded.sources;
        isGrounded = true;
      } catch (err) {
        if (
          err instanceof GeminiApiError &&
          (err.isQuotaExhausted || err.statusCode === 429 || err.statusCode === 403)
        ) {
          groundingCooldownUntil = Date.now() + GROUNDING_COOLDOWN_MS;
        }
      }
    }

    const sourcesList =
      groundingSources.length > 0
        ? groundingSources.map((s, idx) => `${idx + 1}. ${s.title} — ${s.url}`).join('\n')
        : 'Use verified official organization career portal URLs (e.g., official company careers pages or recognized portals).';

    const structuringPrompt = isGrounded
      ? `Convert and rank the live search findings below into 6 to 8 structured ${type} opportunities tailored to this student.

Student Profile:
${formatProfileContext(profile, userName)}

Scope Requested: ${scope}

Live Web Search Findings:
${groundedSummary}

Verified Grounding Source URLs:
${sourcesList}

Rules:
- Every item must have type "${type}".
- Use real organizations and real https:// URLs grounded in the search findings or verified source URLs above.
- Compute honest matchScore (0-100) and readinessScore (0-100) based on the student's degree level, interests, and experience.
- readinessLabel must be one of "Ready Now", "Competitive", or "Stretch".
- deadline should be a concise date/status string (e.g. "Rolling", "Jan 31, 2027") or null if unknown.
- externalId must be URL-safe alphanumeric/hyphen slug (max 80 chars).
- sourceType must be "WEB_SEARCH".`
      : `Recommend 6 to 8 well-known, realistic ${label} and recurring early-career programs at real organizations matching this student's profile and geographic scope.

Student Profile:
${formatProfileContext(profile, userName)}

Scope Requested: ${scope} (${scopeInstruction})

Rules:
- Every item must have type "${type}".
- Use real organizations (e.g. established Pakistani tech/engineering/finance employers and reputable global programs) and their real official careers portal https:// URLs.
- Compute honest matchScore (0-100) and readinessScore (0-100).
- readinessLabel must be one of "Ready Now", "Competitive", or "Stretch".
- deadline should be a concise status string (e.g. "Rolling", "Annual Summer Cycle") or null.
- externalId must be URL-safe alphanumeric/hyphen slug (max 80 chars).
- sourceType must be "AI_MATCHED".`;

    const structured = await generateStructured(
      structuringPrompt,
      RankedOpportunitiesGeminiSchema,
      RankedOpportunitiesSchema,
    );

    const sanitizedItems: DiscoveredOpportunity[] = structured.items
      .map((item, idx) => ({
        ...item,
        externalId: sanitizeId(item.externalId, type.toLowerCase(), idx),
        matchScore: Math.max(0, Math.min(100, Math.round(item.matchScore))),
        readinessScore: Math.max(0, Math.min(100, Math.round(item.readinessScore))),
        deadline: item.deadline && item.deadline.trim().length > 0 ? item.deadline.trim() : null,
      }))
      .sort((a, b) => b.matchScore - a.matchScore);

    const result: OpportunityDiscoveryResult = {
      items: sanitizedItems,
      groundingSources,
      grounded: isGrounded,
      generatedAt: new Date().toISOString(),
    };

    opportunitiesCache.set(cacheKey, {
      value: result,
      expiresAt: Date.now() + CACHE_TTL_MS,
    });

    return result;
  })();

  inFlightOpportunities.set(cacheKey, execution);
  try {
    const result = await execution;
    return { ...result, cached: false };
  } finally {
    inFlightOpportunities.delete(cacheKey);
  }
}

const RankedScholarshipsSchema = z.object({
  items: z.array(DiscoveredScholarshipSchema).min(1).max(12),
});

const RankedScholarshipsGeminiSchema: Schema = {
  type: Type.OBJECT,
  properties: {
    items: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          externalId: { type: Type.STRING },
          type: { type: Type.STRING, enum: ['SCHOLARSHIP'] },
          title: { type: Type.STRING },
          organization: { type: Type.STRING },
          location: { type: Type.STRING },
          country: { type: Type.STRING },
          isInternational: { type: Type.BOOLEAN },
          url: { type: Type.STRING },
          matchScore: { type: Type.NUMBER },
          readinessScore: { type: Type.NUMBER },
          readinessLabel: { type: Type.STRING },
          deadline: { type: Type.STRING, nullable: true },
          matchReason: { type: Type.STRING },
          sourceType: { type: Type.STRING, enum: ['CURATED_CATALOG', 'WEB_SEARCH'] },
          degreeLevels: { type: Type.ARRAY, items: { type: Type.STRING } },
          fields: { type: Type.ARRAY, items: { type: Type.STRING } },
          eligibility: { type: Type.STRING },
          description: { type: Type.STRING },
        },
        required: [
          'externalId',
          'type',
          'title',
          'organization',
          'location',
          'country',
          'isInternational',
          'url',
          'matchScore',
          'readinessScore',
          'readinessLabel',
          'deadline',
          'matchReason',
          'sourceType',
          'degreeLevels',
          'fields',
          'eligibility',
          'description',
        ],
      },
    },
  },
  required: ['items'],
};

export async function discoverScholarshipsForProfile(
  uid: string,
  profile: ProfileData,
  userName: string,
  scope: OpportunityScope,
  degreeFilter: 'ALL' | DegreeLevel,
  forceRefresh: boolean,
): Promise<ScholarshipDiscoveryResult & { cached: boolean }> {
  const cacheKey = `${uid}:SCHOLARSHIP:${scope}:${degreeFilter}:${profile.updatedAt}`;
  if (!forceRefresh) {
    const hit = scholarshipsCache.get(cacheKey);
    if (hit && hit.expiresAt > Date.now()) {
      return { ...hit.value, cached: true };
    }
    const existingPromise = inFlightScholarships.get(cacheKey);
    if (existingPromise) {
      const value = await existingPromise;
      return { ...value, cached: false };
    }
  }

  const execution = (async (): Promise<ScholarshipDiscoveryResult> => {
    const filteredCatalog = CURATED_SCHOLARSHIPS.filter((s) => {
      if (scope === 'PAKISTAN' && s.isInternational) return false;
      if (scope === 'INTERNATIONAL' && !s.isInternational) return false;
      if (degreeFilter !== 'ALL' && !s.degreeLevels.includes(degreeFilter)) return false;
      return true;
    });

    const catalogSlice =
      filteredCatalog.length > 0 ? filteredCatalog : CURATED_SCHOLARSHIPS.slice(0, 6);

    const searchPrompt = `Search for current scholarships, fellowships, and academic grants open to Pakistani university students or graduates matching:
Field of Study: ${profile.fieldOfStudy}
Target Degree Filter: ${degreeFilter === 'ALL' ? DEGREE_LEVEL_LABELS[profile.degreeLevel] : DEGREE_LEVEL_LABELS[degreeFilter]}
Interests: ${profile.interests.join(', ')}
Scope: ${scope === 'PAKISTAN' ? 'Domestic scholarships inside Pakistan' : scope === 'INTERNATIONAL' ? 'International fully funded scholarships for Pakistani applicants' : 'Both Pakistan domestic and international scholarships'}
Find official scholarship pages and current application cycle details.`;

    let groundedSummary = '';
    let groundingSources: GroundingSource[] = [];
    let isGrounded = false;
    if (Date.now() >= groundingCooldownUntil) {
      try {
        const grounded = await generateGroundedSearch(searchPrompt);
        groundedSummary = grounded.summaryText;
        groundingSources = grounded.sources;
        isGrounded = true;
      } catch (err) {
        if (
          err instanceof GeminiApiError &&
          (err.isQuotaExhausted || err.statusCode === 429 || err.statusCode === 403)
        ) {
          groundingCooldownUntil = Date.now() + GROUNDING_COOLDOWN_MS;
        }
      }
    }

    const catalogJson = JSON.stringify(catalogSlice, null, 2);
    const sourcesList =
      groundingSources.length > 0
        ? groundingSources.map((s, idx) => `${idx + 1}. ${s.title} — ${s.url}`).join('\n')
        : 'Use official catalog URLs provided.';

    const rankingPrompt = `You are Compass. Rank and merge the curated scholarships below with relevant live search-grounded scholarships for this student.

Student Profile:
${formatProfileContext(profile, userName)}

Scope Filter: ${scope}
Degree Filter: ${degreeFilter}

Curated Scholarship Catalog (preserve exact externalId and official url when including these):
${catalogJson}

Live Web Search Findings:
${groundedSummary || 'No additional live search text; rank the curated scholarships accurately.'}

Verified Grounding Source URLs:
${sourcesList}

Instructions:
- Return 6 to 10 scholarships sorted by best match for this student.
- Include matching entries from the Curated Scholarship Catalog (set sourceType to "CURATED_CATALOG" and keep their exact externalId and url), and add 2-3 high-fit discoveries from the Live Web Search Findings if available (set sourceType to "WEB_SEARCH" with verified https:// URLs).
- Every item must have type "SCHOLARSHIP".
- readinessLabel must be one of "Ready Now", "Competitive", or "Stretch".
- Explain concisely in matchReason why it fits the student's degree, field, and goals.`;

    const structured = await generateStructured(
      rankingPrompt,
      RankedScholarshipsGeminiSchema,
      RankedScholarshipsSchema,
    );

    const sanitizedItems: DiscoveredScholarship[] = structured.items
      .map((item, idx) => ({
        ...item,
        externalId: sanitizeId(item.externalId, 'scholarship', idx),
        matchScore: Math.max(0, Math.min(100, Math.round(item.matchScore))),
        readinessScore: Math.max(0, Math.min(100, Math.round(item.readinessScore))),
        deadline: item.deadline && item.deadline.trim().length > 0 ? item.deadline.trim() : null,
      }))
      .sort((a, b) => b.matchScore - a.matchScore);

    const result: ScholarshipDiscoveryResult = {
      items: sanitizedItems,
      groundingSources,
      grounded: isGrounded,
      generatedAt: new Date().toISOString(),
    };

    scholarshipsCache.set(cacheKey, {
      value: result,
      expiresAt: Date.now() + CACHE_TTL_MS,
    });

    return result;
  })();

  inFlightScholarships.set(cacheKey, execution);
  try {
    const result = await execution;
    return { ...result, cached: false };
  } finally {
    inFlightScholarships.delete(cacheKey);
  }
}
