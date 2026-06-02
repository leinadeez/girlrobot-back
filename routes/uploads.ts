import express from 'express';
import multer from 'multer';
import path from 'path';
import { authenticateToken } from '../services/login.js';

const router = express.Router();

const storage = multer.diskStorage({
  destination: 'uploads/',
  filename: (req, file, cb) => {
    const unique = `${Date.now()}-${Math.round(Math.random() * 1e9)}`;
    cb(null, `${unique}${path.extname(file.originalname).toLowerCase()}`);
  },
});

const imageUpload = multer({
  storage,
  limits: { fileSize: 10 * 1024 * 1024 },
  fileFilter: (req, file, cb) => {
    const allowed = /jpeg|jpg|png|gif|webp|ico/;
    const validExt = allowed.test(path.extname(file.originalname).toLowerCase());
    const validMime = /image\//.test(file.mimetype);
    if (validExt && validMime) {
      cb(null, true);
      return;
    }
    cb(new Error('Only image files are allowed'));
  },
});

const videoUpload = multer({
  storage,
  limits: { fileSize: 500 * 1024 * 1024 },
  fileFilter: (req, file, cb) => {
    const allowed = /mp4|webm|ogg/;
    const validExt = allowed.test(path.extname(file.originalname).toLowerCase());
    const validMime = /video\//.test(file.mimetype);
    if (validExt && validMime) {
      cb(null, true);
      return;
    }
    cb(new Error('Only video files are allowed (mp4, webm, ogg)'));
  },
});

router.post('/', authenticateToken, imageUpload.single('file'), (req, res) => {
  if (!req.file) {
    res.status(400).json({ message: 'No file uploaded' });
    return;
  }
  res.json({ path: `/uploads/${req.file.filename}` });
});

router.post('/video', authenticateToken, videoUpload.single('file'), (req, res) => {
  if (!req.file) {
    res.status(400).json({ message: 'No file uploaded' });
    return;
  }
  res.json({ path: `/uploads/${req.file.filename}` });
});

export default router;
