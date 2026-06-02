import mongoose from 'mongoose';
import { writeFile } from 'fs/promises';
import { join, dirname } from 'path';
import { fileURLToPath } from 'url';
import config from '../config.js';
import Post from '../models/post.js';

const __dirname = dirname(fileURLToPath(import.meta.url));
const OUT = join(__dirname, '../data/posts.json');

async function exportPosts(): Promise<void> {
  await mongoose.connect(config.mongoUri);

  const posts = await Post.find().lean();
  const clean = posts.map(({ _id, __v, ...rest }) => rest);

  await writeFile(OUT, JSON.stringify(clean, null, 2));
  console.log(`Exported ${clean.length} posts to data/posts.json`);

  await mongoose.disconnect();
}

exportPosts().catch(err => {
  console.error(err);
  process.exit(1);
});
