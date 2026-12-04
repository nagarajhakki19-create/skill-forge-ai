import cookieParser from 'cookie-parser';
import cors from 'cors';
import express from 'express';
import helmet from 'helmet';
import { env } from './config/env.js';
import { errorHandler, notFoundHandler } from './lib/errors.js';
import { adminRouter } from './routes/admin.routes.js';
import { adminIntegrityRouter } from './routes/adminIntegrity.routes.js';
import { adminModerationRouter } from './routes/adminModeration.routes.js';
import { authRouter } from './routes/auth.routes.js';
import { connectionsRouter } from './routes/connections.routes.js';
import { exchangesRouter } from './routes/exchanges.routes.js';
import { matchesRouter } from './routes/matches.routes.js';
import { mentorshipRouter } from './routes/mentorship.routes.js';
import { conversationsRouter } from './routes/messaging.routes.js';
import { profileRouter, usersProfileRouter } from './routes/profile.routes.js';
import { registrationRouter } from './routes/registration.routes.js';
import { safeConnectRouter } from './routes/safeConnect.routes.js';
import { reportsRouter, safetyUsersRouter } from './routes/safety.routes.js';
import { skillsRouter } from './routes/skills.routes.js';
import { studentRouter } from './routes/student.routes.js';

export function createApp() {
  const app = express();

  app.use(helmet());
  app.use(
    cors({
      origin: (origin, callback) => {
        if (!origin || env.corsOrigin.includes(origin)) {
          callback(null, true);
          return;
        }
        callback(new Error('CORS origin not allowed'));
      },
      credentials: true,
    })
  );
  app.use(express.json({ limit: '1mb' }));
  app.use(cookieParser());

  app.get('/api/health', (_req, res) => {
    res.status(200).json({
      success: true,
      message: 'SkillForge AI backend is running',
    });
  });

  app.use('/api/auth', authRouter);
  app.use('/api/registration', registrationRouter);
  app.use('/api/profile', profileRouter);
  app.use('/api/users', safetyUsersRouter);
  app.use('/api/users', usersProfileRouter);
  app.use('/api/matches', matchesRouter);
  app.use('/api/exchanges', exchangesRouter);
  app.use('/api/connections', connectionsRouter);
  app.use('/api/mentorship', mentorshipRouter);
  app.use('/api/conversations', conversationsRouter);
  app.use('/api/messaging', safeConnectRouter);
  app.use('/api/reports', reportsRouter);
  app.use('/api/skills', skillsRouter);
  app.use('/api/student', studentRouter);
  app.use('/api/admin/integrity', adminIntegrityRouter);
  app.use('/api/admin/moderation', adminModerationRouter);
  app.use('/api/admin', adminRouter);

  app.use('/api', notFoundHandler);
  app.use(errorHandler);

  return app;
}
