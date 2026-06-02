import express from 'express';
import { findUser, authenticateToken } from '../services/login.js';

const router = express.Router();

router.post('/', async (req, res) => {
  const { username, password } = req.body as { username: string; password: string };

  const token = await findUser(username, password);
  if (!token) {
    res.status(400).json({ message: 'Nome de usuário ou senha estão incorretos' });
    return;
  }

  res.json({ token });
});

router.get('/protected', authenticateToken, (req, res) => {
  res.json({ message: 'Esta é uma rota protegida' });
});

export default router;
