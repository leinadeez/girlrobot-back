import express from 'express';
import jwt from 'jsonwebtoken';
import * as posts from '../services/posts.js';
import { authenticateToken } from '../services/login.js';
import config from '../config.js';

function hasValidToken(req: express.Request): boolean {
  const token = req.headers['authorization']?.split(' ')[1]
  if (!token) return false
  try { jwt.verify(token, config.jwtSecret); return true } catch { return false }
}

const router = express.Router();

router.get('/', async (req, res, next) => {
  try {
    const tag = typeof req.query.tag === 'string' ? req.query.tag : undefined
    res.json(await posts.getAll(tag, hasValidToken(req)));
  } catch (err) {
    next(err);
  }
});

router.get('/:id', async (req, res, next) => {
  try {
    const post = await posts.getById(req.params.id, hasValidToken(req));
    if (!post) {
      res.status(404).json({ message: 'Post not found' });
      return;
    }
    res.json(post);
  } catch (err) {
    next(err);
  }
});

router.post('/:id/react', async (req, res, next) => {
  try {
    const { type, previous } = req.body as { type: string | null; previous?: string }
    if (type !== null && !posts.VALID_REACTIONS.includes(type as any)) {
      res.status(400).json({ message: 'Invalid reaction type' }); return
    }
    if (previous && !posts.VALID_REACTIONS.includes(previous as any)) {
      res.status(400).json({ message: 'Invalid previous reaction type' }); return
    }
    const reactions = await posts.react(req.params.id, type as any, previous as any)
    if (!reactions) { res.status(404).json({ message: 'Post not found' }); return }
    res.json({ reactions })
  } catch (err) {
    next(err)
  }
})

router.post('/', authenticateToken, async (req, res, next) => {
  try {
    const post = await posts.create(req.body);
    res.status(201).json(post);
  } catch (err) {
    next(err);
  }
});

router.put('/:id', authenticateToken, async (req, res, next) => {
  try {
    const post = await posts.update(String(req.params.id), req.body);
    if (!post) {
      res.status(404).json({ message: 'Post not found' });
      return;
    }
    res.json(post);
  } catch (err) {
    next(err);
  }
});

router.delete('/:id', authenticateToken, async (req, res, next) => {
  try {
    const deleted = await posts.remove(String(req.params.id));
    if (!deleted) {
      res.status(404).json({ message: 'Post not found' });
      return;
    }
    res.status(204).send();
  } catch (err) {
    next(err);
  }
});

export default router;
