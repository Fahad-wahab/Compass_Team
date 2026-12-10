import {
  type CareerPathwayData,
  type CareerPathwayGenerated,
  type CareerTrack,
  type DegreeLevel,
  type ExperienceEntry,
  type Milestone,
  type OpportunityType,
  type ProfileData,
  type ProfileInput,
  type RegionFocus,
  type SavedOpportunity,
  type SaveOpportunityInput,
  type UserData,
} from '../src/shared/schemas.ts';
import { getFirebaseConfig } from './firebaseAuth.ts';

type FirestoreValue =
  | { stringValue: string }
  | { booleanValue: boolean }
  | { integerValue: string }
  | { doubleValue: number }
  | { timestampValue: string }
  | { nullValue: null }
  | { arrayValue: { values?: FirestoreValue[] } }
  | { mapValue: { fields?: Record<string, FirestoreValue> } };

interface FirestoreDocument {
  name?: string;
  fields?: Record<string, FirestoreValue>;
  createTime?: string;
  updateTime?: string;
}

interface FirestoreCommitResponse {
  writeResults?: Array<{
    updateTime?: string;
  }>;
}

interface CommitWrite {
  update: {
    name: string;
    fields: Record<string, FirestoreValue>;
  };
  updateTransforms?: Array<{
    fieldPath: string;
    setToServerValue: 'REQUEST_TIME';
  }>;
}

function getFirestoreBaseUrl(): string {
  const { projectId, firestoreDatabaseId } = getFirebaseConfig();
  const dbId = encodeURIComponent(firestoreDatabaseId);
  return `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(projectId)}/databases/${dbId}`;
}

function getDocumentPathPrefix(): string {
  const { projectId, firestoreDatabaseId } = getFirebaseConfig();
  return `projects/${projectId}/databases/${firestoreDatabaseId}/documents`;
}

function readString(fields: Record<string, FirestoreValue>, key: string, fallback = ''): string {
  const val = fields[key];
  if (val && 'stringValue' in val) {
    return val.stringValue;
  }
  return fallback;
}

function readNullableString(fields: Record<string, FirestoreValue>, key: string): string | null {
  const val = fields[key];
  if (!val || 'nullValue' in val) {
    return null;
  }
  if ('stringValue' in val) {
    return val.stringValue;
  }
  return null;
}

function readNumber(fields: Record<string, FirestoreValue>, key: string, fallback = 0): number {
  const val = fields[key];
  if (!val) return fallback;
  if ('doubleValue' in val) return val.doubleValue;
  if ('integerValue' in val) {
    const parsed = Number(val.integerValue);
    return Number.isFinite(parsed) ? parsed : fallback;
  }
  return fallback;
}

function readBoolean(
  fields: Record<string, FirestoreValue>,
  key: string,
  fallback = false,
): boolean {
  const val = fields[key];
  if (val && 'booleanValue' in val) {
    return val.booleanValue;
  }
  return fallback;
}

function readTimestamp(fields: Record<string, FirestoreValue>, key: string): string {
  const val = fields[key];
  if (val && 'timestampValue' in val) {
    return val.timestampValue;
  }
  return new Date().toISOString();
}

function readStringArray(fields: Record<string, FirestoreValue>, key: string): string[] {
  const val = fields[key];
  if (val && 'arrayValue' in val && Array.isArray(val.arrayValue.values)) {
    return val.arrayValue.values
      .map((item) => ('stringValue' in item ? item.stringValue : null))
      .filter((item): item is string => item !== null);
  }
  return [];
}

function readExperienceArray(
  fields: Record<string, FirestoreValue>,
  key: string,
): ExperienceEntry[] {
  const val = fields[key];
  if (!val || !('arrayValue' in val) || !Array.isArray(val.arrayValue.values)) {
    return [];
  }

  const entries: ExperienceEntry[] = [];
  for (const item of val.arrayValue.values) {
    if ('mapValue' in item && item.mapValue.fields) {
      const f = item.mapValue.fields;
      entries.push({
        title: readString(f, 'title'),
        org: readString(f, 'org'),
        duration: readString(f, 'duration'),
        description: readString(f, 'description'),
      });
    }
  }
  return entries;
}

function readMilestoneArray(fields: Record<string, FirestoreValue>, key: string): Milestone[] {
  const val = fields[key];
  if (!val || !('arrayValue' in val) || !Array.isArray(val.arrayValue.values)) {
    return [];
  }

  const milestones: Milestone[] = [];
  for (const item of val.arrayValue.values) {
    if ('mapValue' in item && item.mapValue.fields) {
      const f = item.mapValue.fields;
      milestones.push({
        id: readString(f, 'id'),
        title: readString(f, 'title'),
        timeframe: readString(f, 'timeframe'),
        action: readString(f, 'action'),
        completed: readBoolean(f, 'completed', false),
      });
    }
  }
  return milestones;
}

function readCareerTracks(fields: Record<string, FirestoreValue>, key: string): CareerTrack[] {
  const val = fields[key];
  if (!val || !('arrayValue' in val) || !Array.isArray(val.arrayValue.values)) {
    return [];
  }

  const tracks: CareerTrack[] = [];
  for (const item of val.arrayValue.values) {
    if ('mapValue' in item && item.mapValue.fields) {
      const f = item.mapValue.fields;
      tracks.push({
        id: readString(f, 'id'),
        title: readString(f, 'title'),
        regionFocus: readString(f, 'regionFocus', 'PAKISTAN') as RegionFocus,
        fitSummary: readString(f, 'fitSummary'),
        timeline: readString(f, 'timeline'),
        targetRoles: readStringArray(f, 'targetRoles'),
        requiredSkills: readStringArray(f, 'requiredSkills'),
        milestones: readMilestoneArray(f, 'milestones'),
      });
    }
  }
  return tracks;
}

function encodeCareerTracks(tracks: CareerTrack[]): FirestoreValue {
  return {
    arrayValue: {
      values: tracks.map((track) => ({
        mapValue: {
          fields: {
            id: { stringValue: track.id },
            title: { stringValue: track.title },
            regionFocus: { stringValue: track.regionFocus },
            fitSummary: { stringValue: track.fitSummary },
            timeline: { stringValue: track.timeline },
            targetRoles: {
              arrayValue: {
                values: track.targetRoles.map((role) => ({ stringValue: role })),
              },
            },
            requiredSkills: {
              arrayValue: {
                values: track.requiredSkills.map((skill) => ({ stringValue: skill })),
              },
            },
            milestones: {
              arrayValue: {
                values: track.milestones.map((m) => ({
                  mapValue: {
                    fields: {
                      id: { stringValue: m.id },
                      title: { stringValue: m.title },
                      timeframe: { stringValue: m.timeframe },
                      action: { stringValue: m.action },
                      completed: { booleanValue: m.completed },
                    },
                  },
                })),
              },
            },
          },
        },
      })),
    },
  };
}

async function fetchDocument(
  collectionPath: string,
  docId: string,
  idToken: string,
): Promise<FirestoreDocument | null> {
  const url = `${getFirestoreBaseUrl()}/documents/${collectionPath}/${encodeURIComponent(docId)}`;
  const res = await fetch(url, {
    method: 'GET',
    headers: {
      Authorization: `Bearer ${idToken}`,
    },
  });

  if (res.status === 404) {
    return null;
  }

  if (!res.ok) {
    const errBody = await res.text();
    throw new Error(`Firestore read failed (${res.status}): ${errBody}`);
  }

  return (await res.json()) as FirestoreDocument;
}

async function commitWrites(writes: CommitWrite[], idToken: string): Promise<string> {
  const commitUrl = `${getFirestoreBaseUrl()}/documents:commit`;
  const commitRes = await fetch(commitUrl, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${idToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ writes }),
  });

  if (!commitRes.ok) {
    const errBody = await commitRes.text();
    throw new Error(`Firestore write failed (${commitRes.status}): ${errBody}`);
  }

  const commitJson = (await commitRes.json()) as FirestoreCommitResponse;
  return (
    commitJson.writeResults?.[commitJson.writeResults.length - 1]?.updateTime ??
    new Date().toISOString()
  );
}

export async function getUserAndProfile(
  uid: string,
  idToken: string,
): Promise<{ user: UserData | null; profile: ProfileData | null }> {
  const [userDoc, profileDoc] = await Promise.all([
    fetchDocument('users', uid, idToken),
    fetchDocument('profiles', uid, idToken),
  ]);

  let user: UserData | null = null;
  if (userDoc?.fields) {
    user = {
      email: readString(userDoc.fields, 'email'),
      name: readString(userDoc.fields, 'name'),
      createdAt: readTimestamp(userDoc.fields, 'createdAt'),
    };
  }

  let profile: ProfileData | null = null;
  if (profileDoc?.fields) {
    const f = profileDoc.fields;
    profile = {
      fieldOfStudy: readString(f, 'fieldOfStudy'),
      degreeLevel: readString(f, 'degreeLevel', 'BACHELOR') as DegreeLevel,
      interests: readStringArray(f, 'interests'),
      experience: readExperienceArray(f, 'experience'),
      location: readString(f, 'location'),
      country: readString(f, 'country', 'Pakistan'),
      willingToRelocate: readBoolean(f, 'willingToRelocate', false),
      createdAt: readTimestamp(f, 'createdAt'),
      updatedAt: readTimestamp(f, 'updatedAt'),
    };
  }

  return { user, profile };
}

export async function upsertUserAndProfile(
  uid: string,
  email: string,
  input: ProfileInput,
  idToken: string,
): Promise<{ user: UserData; profile: ProfileData }> {
  const existing = await getUserAndProfile(uid, idToken);
  const docPrefix = getDocumentPathPrefix();
  const writes: CommitWrite[] = [];

  if (!existing.user) {
    writes.push({
      update: {
        name: `${docPrefix}/users/${uid}`,
        fields: {
          email: { stringValue: email },
          name: { stringValue: input.name },
        },
      },
      updateTransforms: [
        {
          fieldPath: 'createdAt',
          setToServerValue: 'REQUEST_TIME',
        },
      ],
    });
  } else if (existing.user.name !== input.name) {
    writes.push({
      update: {
        name: `${docPrefix}/users/${uid}`,
        fields: {
          email: { stringValue: existing.user.email },
          name: { stringValue: input.name },
          createdAt: { timestampValue: existing.user.createdAt },
        },
      },
    });
  }

  const profileFields: Record<string, FirestoreValue> = {
    fieldOfStudy: { stringValue: input.fieldOfStudy },
    degreeLevel: { stringValue: input.degreeLevel },
    interests: {
      arrayValue: {
        values: input.interests.map((interest) => ({ stringValue: interest })),
      },
    },
    experience: {
      arrayValue: {
        values: input.experience.map((exp) => ({
          mapValue: {
            fields: {
              title: { stringValue: exp.title },
              org: { stringValue: exp.org },
              duration: { stringValue: exp.duration },
              description: { stringValue: exp.description },
            },
          },
        })),
      },
    },
    location: { stringValue: input.location },
    country: { stringValue: input.country },
    willingToRelocate: { booleanValue: input.willingToRelocate },
  };

  if (existing.profile) {
    profileFields.createdAt = { timestampValue: existing.profile.createdAt };
    writes.push({
      update: {
        name: `${docPrefix}/profiles/${uid}`,
        fields: profileFields,
      },
      updateTransforms: [
        {
          fieldPath: 'updatedAt',
          setToServerValue: 'REQUEST_TIME',
        },
      ],
    });
  } else {
    writes.push({
      update: {
        name: `${docPrefix}/profiles/${uid}`,
        fields: profileFields,
      },
      updateTransforms: [
        {
          fieldPath: 'createdAt',
          setToServerValue: 'REQUEST_TIME',
        },
        {
          fieldPath: 'updatedAt',
          setToServerValue: 'REQUEST_TIME',
        },
      ],
    });
  }

  const committedTime = await commitWrites(writes, idToken);
  const refreshed = await getUserAndProfile(uid, idToken);

  return {
    user: refreshed.user ?? {
      email,
      name: input.name,
      createdAt: existing.user?.createdAt ?? committedTime,
    },
    profile: refreshed.profile ?? {
      fieldOfStudy: input.fieldOfStudy,
      degreeLevel: input.degreeLevel,
      interests: input.interests,
      experience: input.experience,
      location: input.location,
      country: input.country,
      willingToRelocate: input.willingToRelocate,
      createdAt: existing.profile?.createdAt ?? committedTime,
      updatedAt: committedTime,
    },
  };
}

export async function getCareerPathway(
  uid: string,
  idToken: string,
): Promise<CareerPathwayData | null> {
  const doc = await fetchDocument('careerPathways', uid, idToken);
  if (!doc?.fields) {
    return null;
  }

  const f = doc.fields;
  return {
    summary: readString(f, 'summary'),
    tracks: readCareerTracks(f, 'tracks'),
    profileUpdatedAt: readString(f, 'profileUpdatedAt'),
    generatedAt: readTimestamp(f, 'generatedAt'),
    updatedAt: readTimestamp(f, 'updatedAt'),
  };
}

export async function saveCareerPathway(
  uid: string,
  generated: CareerPathwayGenerated,
  profileUpdatedAt: string,
  idToken: string,
): Promise<CareerPathwayData> {
  const docPrefix = getDocumentPathPrefix();

  const writes: CommitWrite[] = [
    {
      update: {
        name: `${docPrefix}/careerPathways/${uid}`,
        fields: {
          summary: { stringValue: generated.summary },
          tracks: encodeCareerTracks(generated.tracks),
          profileUpdatedAt: { stringValue: profileUpdatedAt },
        },
      },
      updateTransforms: [
        {
          fieldPath: 'generatedAt',
          setToServerValue: 'REQUEST_TIME',
        },
        {
          fieldPath: 'updatedAt',
          setToServerValue: 'REQUEST_TIME',
        },
      ],
    },
  ];

  const committedTime = await commitWrites(writes, idToken);
  const saved = await getCareerPathway(uid, idToken);

  return (
    saved ?? {
      ...generated,
      profileUpdatedAt,
      generatedAt: committedTime,
      updatedAt: committedTime,
    }
  );
}

export async function updateCareerPathwayTracks(
  uid: string,
  existingPathway: CareerPathwayData,
  updatedTracks: CareerTrack[],
  idToken: string,
): Promise<CareerPathwayData> {
  const docPrefix = getDocumentPathPrefix();

  const writes: CommitWrite[] = [
    {
      update: {
        name: `${docPrefix}/careerPathways/${uid}`,
        fields: {
          summary: { stringValue: existingPathway.summary },
          tracks: encodeCareerTracks(updatedTracks),
          profileUpdatedAt: { stringValue: existingPathway.profileUpdatedAt },
          generatedAt: { timestampValue: existingPathway.generatedAt },
        },
      },
      updateTransforms: [
        {
          fieldPath: 'updatedAt',
          setToServerValue: 'REQUEST_TIME',
        },
      ],
    },
  ];

  const committedTime = await commitWrites(writes, idToken);
  const refreshed = await getCareerPathway(uid, idToken);

  return (
    refreshed ?? {
      ...existingPathway,
      tracks: updatedTracks,
      updatedAt: committedTime,
    }
  );
}

interface FirestoreRunQueryItem {
  document?: FirestoreDocument;
  readTime?: string;
}

export async function listSavedOpportunities(
  uid: string,
  idToken: string,
): Promise<SavedOpportunity[]> {
  const url = `${getFirestoreBaseUrl()}/documents/savedOpportunities/${encodeURIComponent(uid)}:runQuery`;
  const res = await fetch(url, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${idToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      structuredQuery: {
        from: [{ collectionId: 'items' }],
        limit: 100,
      },
    }),
  });

  if (res.status === 404) {
    return [];
  }

  if (!res.ok) {
    const errBody = await res.text();
    throw new Error(`Firestore list failed (${res.status}): ${errBody}`);
  }

  const rows = (await res.json()) as FirestoreRunQueryItem[];

  const items: SavedOpportunity[] = [];
  for (const row of rows) {
    const doc = row.document;
    if (!doc?.fields || !doc.name) continue;
    const parts = doc.name.split('/');
    const externalId = parts[parts.length - 1] ?? '';
    if (!externalId) continue;

    const f = doc.fields;
    items.push({
      externalId,
      type: readString(f, 'type', 'INTERNSHIP') as OpportunityType,
      title: readString(f, 'title'),
      organization: readString(f, 'organization'),
      location: readString(f, 'location'),
      url: readString(f, 'url'),
      matchScore: readNumber(f, 'matchScore', 0),
      readinessScore: readNumber(f, 'readinessScore', 0),
      readinessLabel: readString(f, 'readinessLabel', 'Competitive'),
      deadline: readNullableString(f, 'deadline'),
      savedAt: readTimestamp(f, 'savedAt'),
    });
  }

  items.sort((a, b) => new Date(b.savedAt).getTime() - new Date(a.savedAt).getTime());
  return items;
}

export async function saveOpportunity(
  uid: string,
  input: SaveOpportunityInput,
  idToken: string,
): Promise<SavedOpportunity> {
  const docPrefix = getDocumentPathPrefix();

  const writes: CommitWrite[] = [
    {
      update: {
        name: `${docPrefix}/savedOpportunities/${uid}/items/${input.externalId}`,
        fields: {
          type: { stringValue: input.type },
          title: { stringValue: input.title },
          organization: { stringValue: input.organization },
          location: { stringValue: input.location },
          url: { stringValue: input.url },
          matchScore: { doubleValue: Math.round(input.matchScore) },
          readinessScore: { doubleValue: Math.round(input.readinessScore) },
          readinessLabel: { stringValue: input.readinessLabel },
          deadline: input.deadline ? { stringValue: input.deadline } : { nullValue: null },
        },
      },
      updateTransforms: [
        {
          fieldPath: 'savedAt',
          setToServerValue: 'REQUEST_TIME',
        },
      ],
    },
  ];

  const committedTime = await commitWrites(writes, idToken);
  return {
    ...input,
    savedAt: committedTime,
  };
}

export async function deleteSavedOpportunity(
  uid: string,
  externalId: string,
  idToken: string,
): Promise<void> {
  const url = `${getFirestoreBaseUrl()}/documents/savedOpportunities/${encodeURIComponent(uid)}/items/${encodeURIComponent(externalId)}`;
  const res = await fetch(url, {
    method: 'DELETE',
    headers: {
      Authorization: `Bearer ${idToken}`,
    },
  });

  if (res.status === 404) {
    return;
  }

  if (!res.ok) {
    const errBody = await res.text();
    throw new Error(`Firestore delete failed (${res.status}): ${errBody}`);
  }
}
