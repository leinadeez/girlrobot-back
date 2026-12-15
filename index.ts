import express from 'express';
import helmet from 'helmet';
import bodyParser from 'body-parser';
import mongoose from 'mongoose';
import config from './config.js';
import postsRouter from './routes/posts.js';
import loginRouter from './routes/login.js';
import uploadsRouter from './routes/uploads.js';
import settingsRouter from './routes/settings.js';
import visitsRouter from './routes/visits.js';
import tagsRouter from './routes/tags.js';
import nowPlayingRouter from './routes/now-playing.js'
import nowGamingRouter from './routes/now-gaming.js'
import nowLiveRouter from './routes/now-live.js'
import wowCharacterRouter from './routes/wow-character.js'
import pagesRouter from './routes/pages.js';
import pollsRouter from './routes/polls.js';
import { startScheduler } from './services/scheduler.js';

const app = express();

app.use(helmet({ crossOriginResourcePolicy: { policy: 'cross-origin' } }));

const allowedOrigins = (process.env.CORS_ORIGIN || '')
  .split(',')
  .map(origin => origin.trim())
  .filter(Boolean);


app.use((req, res, next) => {
  const origin = req.headers.origin;

  if (origin && allowedOrigins.includes(origin)) {
    res.setHeader('Access-Control-Allow-Origin', origin);
    res.setHeader('Vary', 'Origin');
    res.setHeader('Access-Control-Allow-Credentials', 'true');
  }

  res.setHeader(
    'Access-Control-Allow-Headers',
    'Origin, Content-Type, Accept, Authorization'
  );
  res.setHeader(
    'Access-Control-Allow-Methods',
    'GET, POST, PUT, DELETE, OPTIONS'
  );

  if (req.method === 'OPTIONS') {
    return res.sendStatus(204);
  }

  next();
});

app.use(express.json());
app.use(bodyParser.json());
app.use(express.urlencoded({ extended: true }));
// Uploaded files get a unique name and are never edited in place, so browsers
// can cache them for a year. (Dotfiles such as uploads/.originals are not served.)
app.use('/uploads', express.static(config.uploadsDir, { maxAge: '365d', immutable: true }));

app.get('/', (_req, res) => {
  res.json({ message: 'ok' });
});

app.use('/posts', postsRouter);
app.use('/login', loginRouter);
app.use('/uploads', uploadsRouter);
app.use('/settings', settingsRouter);
app.use('/visits', visitsRouter);
app.use('/tags', tagsRouter);
app.use('/now-playing', nowPlayingRouter);
app.use('/now-gaming', nowGamingRouter);
app.use('/now-live', nowLiveRouter);
app.use('/wow-character', wowCharacterRouter);
app.use('/pages', pagesRouter);
app.use('/polls', pollsRouter);

app.use((err: Error & { statusCode?: number }, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
  const statusCode = err.statusCode || 500;
  console.error(err.message, err.stack);
  res.status(statusCode).json({ message: err.message });
});

mongoose.connect(config.mongoUri)
  .then(() => {
    console.log('Connected to MongoDB');
    startScheduler();
    app.listen(config.port, () => {
      console.log(`Server running at http://localhost:${config.port}`);
    });
  })
  .catch(err => {
    console.error('Failed to connect to MongoDB', err);
    process.exit(1);
  });
