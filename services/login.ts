import jwt from 'jsonwebtoken';
import bcrypt from 'bcrypt';
import type { Request, Response, NextFunction } from 'express';
import config from '../config.js';
import User from '../models/user.js';

export async function findUser(username: string, password: string): Promise<string | null> {
  const user = await User.findOne({ username });
  if (!user) return null;

  const valid = await bcrypt.compare(password, user.password);
  if (!valid) return null;

  return jwt.sign({ username: user.username }, config.jwtSecret, { expiresIn: '30d' });
}

export const authenticateToken = (req: Request, res: Response, next: NextFunction): void => {
  const authHeader = req.headers['authorization'];
  const token = authHeader && authHeader.split(' ')[1]; // Bearer <token>

  if (token == null) {
    res.sendStatus(401);
    return;
  }

  jwt.verify(token, config.jwtSecret, (err, user) => {
    if (err) {
      res.sendStatus(403);
      return;
    }
    (req as Request & { user: unknown }).user = user;
    next();
  });
};
