import express from 'express';
import multer from 'multer';
import path from 'path';
import { writeFile } from 'fs/promises';
import config from '../config.js';
import { authenticateToken } from '../services/login.js';
import { isAnimated, isPassthrough, toWebp } from '../services/images.js';

const router = express.Router();

function uniqueName(): string {
  return `${Date.now()}-${Math.round(Math.random() * 1e9)}`;
}

// The app's error handler uses `statusCode`; without it a rejected file is a 500.
function badRequest(message: string): Error {
  return Object.assign(new Error(message), { statusCode: 400 });
}

// Videos are streamed straight to disk.
const videoStorage = multer.diskStorage({
  destination: config.uploadsDir,
  filename: (req, file, cb) => {
    cb(null, `${uniqueName()}${path.extname(file.originalname).toLowerCase()}`);
  },
});

// Images are held in memory so we can resize/convert them before anything is
// written: only the optimised version is ever stored. The limit is generous
// because phone photos are large but shrink a lot.
const imageUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 25 * 1024 * 1024 },
  fileFilter: (req, file, cb) => {
    const allowed = /jpeg|jpg|png|gif|webp|ico/;
    const validExt = allowed.test(path.extname(file.originalname).toLowerCase());
    const validMime = /image\//.test(file.mimetype);
    if (validExt && validMime) {
      cb(null, true);
      return;
    }
    cb(badRequest('Only image files are allowed'));
  },
});

const videoUpload = multer({
  storage: videoStorage,
  limits: { fileSize: 500 * 1024 * 1024 },
  fileFilter: (req, file, cb) => {
    const allowed = /mp4|webm|ogg/;
    const validExt = allowed.test(path.extname(file.originalname).toLowerCase());
    const validMime = /video\//.test(file.mimetype);
    if (validExt && validMime) {
      cb(null, true);
      return;
    }
    cb(badRequest('Only video files are allowed (mp4, webm, ogg)'));
  },
});

router.post('/', authenticateToken, imageUpload.single('file'), async (req, res) => {
  if (!req.file) {
    res.status(400).json({ message: 'No file uploaded' });
    return;
  }

  const extension = path.extname(req.file.originalname).toLowerCase();
  let filename: string;
  let data: Buffer;

  try {
    if (isPassthrough(extension) || (await isAnimated(req.file.buffer))) {
      filename = `${uniqueName()}${extension}`;
      data = req.file.buffer;
    } else {
      filename = `${uniqueName()}.webp`;
      data = await toWebp(req.file.buffer);
    }
  } catch {
    res.status(400).json({ message: 'Could not process the image. Is it a valid image file?' });
    return;
  }

  await writeFile(path.join(config.uploadsDir, filename), data);
  res.json({ path: `/uploads/${filename}` });
});

router.post('/video', authenticateToken, videoUpload.single('file'), (req, res) => {
  if (!req.file) {
    res.status(400).json({ message: 'No file uploaded' });
    return;
  }
  res.json({ path: `/uploads/${req.file.filename}` });
});

export default router;
