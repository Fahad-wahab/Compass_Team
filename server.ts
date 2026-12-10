import 'dotenv/config';
import express, { type Request, type Response } from 'express';
import fs from 'fs';
import path from 'path';
import {
  discoverOpportunitiesForProfile,
  discoverScholarshipsForProfile,
  generateCareerPathwayForProfile,
} from './server/compassService.ts';
import { AuthError, verifyBearerToken } from './server/firebaseAuth.ts';
import { GeminiApiError } from './server/gemini.ts';
import {
  deleteSavedOpportunity,
  getCareerPathway,
  getUserAndProfile,
  listSavedOpportunities,
  saveCareerPathway,
  saveOpportunity,
  updateCareerPathwayTracks,
  upsertUserAndProfile,
} from './server/firestoreRest.ts';
import {
  DiscoverOpportunitiesRequestSchema,
  DiscoverScholarshipsRequestSchema,
  ExternalIdSchema,
  ProfileInputSchema,
  SaveOpportunityInputSchema,
  ToggleMilestoneInputSchema,
} from './src/shared/schemas.ts';

function handleRouteError(res: Response, error: unknown, fallbackMessage: string): void {
  if (error instanceof AuthError) {
    res.status(error.statusCode).json({ error: error.message });
    return;
  }
  if (error instanceof GeminiApiError) {
    res.status(error.statusCode).json({ error: error.message });
    return;
  }
  const message = error instanceof Error ? error.message : fallbackMessage;
  console.error(fallbackMessage, message);
  res.status(500).json({ error: message || fallbackMessage });
}

async function createApp(): Promise<express.Express> {
  const app = express();
  app.set('trust proxy', true);
  app.use(express.json({ limit: '1mb' }));

  app.get('/api/health', (_req: Request, res: Response) => {
    res.json({ ok: true });
  });

  // Profile endpoints
  app.get('/api/profile', async (req: Request, res: Response) => {
    try {
      const verified = await verifyBearerToken(req.headers.authorization);
      const { user, profile } = await getUserAndProfile(verified.uid, verified.idToken);

      res.json({
        exists: profile !== null,
        user: {
          email: user?.email ?? verified.email,
          name: user?.name ?? verified.name,
        },
        profile,
      });
    } catch (error) {
      handleRouteError(res, error, 'Failed to retrieve your profile. Please try again.');
    }
  });

  app.post('/api/profile', async (req: Request, res: Response) => {
    try {
      const verified = await verifyBearerToken(req.headers.authorization);
      const parsed = ProfileInputSchema.safeParse(req.body);

      if (!parsed.success) {
        const fieldErrors = parsed.error.issues.map((issue) => ({
          path: issue.path.join('.'),
          message: issue.message,
        }));
        res.status(400).json({
          error: 'Please check the highlighted profile fields and try again.',
          details: fieldErrors,
        });
        return;
      }

      const saved = await upsertUserAndProfile(
        verified.uid,
        verified.email,
        parsed.data,
        verified.idToken,
      );

      res.json({
        exists: true,
        user: {
          email: saved.user.email,
          name: saved.user.name,
        },
        profile: saved.profile,
      });
    } catch (error) {
      handleRouteError(res, error, 'Failed to save your profile. Please try again.');
    }
  });

  // Career Pathway endpoints
  app.get('/api/career-pathway', async (req: Request, res: Response) => {
    try {
      const verified = await verifyBearerToken(req.headers.authorization);
      const [{ profile }, pathway] = await Promise.all([
        getUserAndProfile(verified.uid, verified.idToken),
        getCareerPathway(verified.uid, verified.idToken),
      ]);

      const profileStale = Boolean(
        pathway && profile && pathway.profileUpdatedAt !== profile.updatedAt,
      );

      res.json({
        exists: pathway !== null,
        profileStale,
        pathway,
      });
    } catch (error) {
      handleRouteError(res, error, 'Failed to load your career pathways.');
    }
  });

  app.post('/api/career-pathway', async (req: Request, res: Response) => {
    try {
      const verified = await verifyBearerToken(req.headers.authorization);
      const { user, profile } = await getUserAndProfile(verified.uid, verified.idToken);

      if (!profile) {
        res.status(400).json({
          error: 'Please complete your student profile before generating career pathways.',
        });
        return;
      }

      const generated = await generateCareerPathwayForProfile(
        profile,
        user?.name ?? verified.name,
      );
      const saved = await saveCareerPathway(
        verified.uid,
        generated,
        profile.updatedAt,
        verified.idToken,
      );

      res.json({
        exists: true,
        profileStale: false,
        pathway: saved,
      });
    } catch (error) {
      handleRouteError(res, error, 'Unable to generate career pathways right now. Please retry.');
    }
  });

  app.patch('/api/career-pathway/milestone', async (req: Request, res: Response) => {
    try {
      const verified = await verifyBearerToken(req.headers.authorization);
      const parsed = ToggleMilestoneInputSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: 'Invalid milestone update request.' });
        return;
      }

      const existingPathway = await getCareerPathway(verified.uid, verified.idToken);
      if (!existingPathway) {
        res.status(404).json({ error: 'Career pathway not found. Generate one first.' });
        return;
      }

      let found = false;
      const updatedTracks = existingPathway.tracks.map((track) => {
        if (track.id !== parsed.data.trackId) return track;
        return {
          ...track,
          milestones: track.milestones.map((m) => {
            if (m.id !== parsed.data.milestoneId) return m;
            found = true;
            return { ...m, completed: parsed.data.completed };
          }),
        };
      });

      if (!found) {
        res.status(404).json({ error: 'Milestone not found.' });
        return;
      }

      const saved = await updateCareerPathwayTracks(
        verified.uid,
        existingPathway,
        updatedTracks,
        verified.idToken,
      );

      res.json({
        exists: true,
        profileStale: false,
        pathway: saved,
      });
    } catch (error) {
      handleRouteError(res, error, 'Failed to update milestone progress.');
    }
  });

  // Opportunities discovery (Internships & Jobs)
  app.post('/api/opportunities/discover', async (req: Request, res: Response) => {
    try {
      const verified = await verifyBearerToken(req.headers.authorization);
      const parsed = DiscoverOpportunitiesRequestSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: 'Invalid opportunity discovery filters.' });
        return;
      }

      const { user, profile } = await getUserAndProfile(verified.uid, verified.idToken);
      if (!profile) {
        res.status(400).json({
          error: 'Please complete your student profile to discover tailored opportunities.',
        });
        return;
      }

      const result = await discoverOpportunitiesForProfile(
        verified.uid,
        profile,
        user?.name ?? verified.name,
        parsed.data.type,
        parsed.data.scope,
        parsed.data.forceRefresh,
      );

      res.json(result);
    } catch (error) {
      handleRouteError(res, error, 'Unable to search opportunities right now. Please retry.');
    }
  });

  // Scholarships discovery (Curated catalog + Live search grounding)
  app.post('/api/scholarships/discover', async (req: Request, res: Response) => {
    try {
      const verified = await verifyBearerToken(req.headers.authorization);
      const parsed = DiscoverScholarshipsRequestSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: 'Invalid scholarship filter parameters.' });
        return;
      }

      const { user, profile } = await getUserAndProfile(verified.uid, verified.idToken);
      if (!profile) {
        res.status(400).json({
          error: 'Please complete your student profile to rank scholarships for your eligibility.',
        });
        return;
      }

      const result = await discoverScholarshipsForProfile(
        verified.uid,
        profile,
        user?.name ?? verified.name,
        parsed.data.scope,
        parsed.data.degreeFilter,
        parsed.data.forceRefresh,
      );

      res.json(result);
    } catch (error) {
      handleRouteError(res, error, 'Unable to load ranked scholarships right now. Please retry.');
    }
  });

  // Saved opportunities (Firestore savedOpportunities/{uid}/items/{externalId})
  app.get('/api/saved-opportunities', async (req: Request, res: Response) => {
    try {
      const verified = await verifyBearerToken(req.headers.authorization);
      const items = await listSavedOpportunities(verified.uid, verified.idToken);
      res.json({ items });
    } catch (error) {
      handleRouteError(res, error, 'Failed to load your saved opportunities.');
    }
  });

  app.post('/api/saved-opportunities', async (req: Request, res: Response) => {
    try {
      const verified = await verifyBearerToken(req.headers.authorization);
      const parsed = SaveOpportunityInputSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: 'Invalid opportunity details provided for saving.' });
        return;
      }

      const saved = await saveOpportunity(verified.uid, parsed.data, verified.idToken);
      res.json({ item: saved });
    } catch (error) {
      handleRouteError(res, error, 'Failed to save opportunity.');
    }
  });

  app.delete('/api/saved-opportunities/:externalId', async (req: Request, res: Response) => {
    try {
      const verified = await verifyBearerToken(req.headers.authorization);
      const parsedId = ExternalIdSchema.safeParse(req.params.externalId);
      if (!parsedId.success) {
        res.status(400).json({ error: 'Invalid saved opportunity identifier.' });
        return;
      }

      await deleteSavedOpportunity(verified.uid, parsedId.data, verified.idToken);
      res.json({ removed: true, externalId: parsedId.data });
    } catch (error) {
      handleRouteError(res, error, 'Failed to remove saved opportunity.');
    }
  });

  // Unified Dashboard summary
  app.get('/api/dashboard', async (req: Request, res: Response) => {
    try {
      const verified = await verifyBearerToken(req.headers.authorization);
      const [{ user, profile }, savedOpportunities, pathway] = await Promise.all([
        getUserAndProfile(verified.uid, verified.idToken),
        listSavedOpportunities(verified.uid, verified.idToken),
        getCareerPathway(verified.uid, verified.idToken),
      ]);

      const profileStale = Boolean(
        pathway && profile && pathway.profileUpdatedAt !== profile.updatedAt,
      );

      res.json({
        profileExists: profile !== null,
        user: {
          email: user?.email ?? verified.email,
          name: user?.name ?? verified.name,
        },
        profile,
        savedOpportunities,
        pathway,
        profileStale,
      });
    } catch (error) {
      handleRouteError(res, error, 'Failed to load your Compass dashboard.');
    }
  });

  app.use('/api', (_req: Request, res: Response) => {
    res.status(404).json({ error: 'API endpoint not found.' });
  });

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('/{*splat}', (_req: Request, res: Response) => {
      const indexFile = path.join(distDir, 'index.html');
      if (fs.existsSync(indexFile)) {
        res.sendFile(indexFile);
      } else {
        res.status(404).send('Application build not found.');
      }
    });
  }

  return app;
}

const port = Number(process.env.PORT) || 3000;

createApp()
  .then((app) => {
    app.listen(port, '0.0.0.0', () => {
      console.log(`Compass server listening on http://0.0.0.0:${port}`);
    });
  })
  .catch((err) => {
    console.error('Failed to start Compass server:', err);
    process.exit(1);
  });
