import mongoose from 'mongoose';
import bcrypt from 'bcrypt';
import { readFile } from 'fs/promises';
import { existsSync } from 'fs';
import { join, dirname } from 'path';
import { fileURLToPath } from 'url';
import config from '../config.js';
import PostModel from '../models/post.js';
import User from '../models/user.js';
import type { Post } from '@leinadeez/not-my-types';

const __dirname = dirname(fileURLToPath(import.meta.url));
const POSTS_FIXTURE = join(__dirname, '../data/posts.json');

async function seed(): Promise<void> {
  await mongoose.connect(config.mongoUri);

  if (existsSync(POSTS_FIXTURE)) {
    const raw = await readFile(POSTS_FIXTURE, 'utf-8');
    const posts: Post[] = JSON.parse(raw);
    await PostModel.deleteMany({});
    await PostModel.insertMany(posts);
    console.log(`Seeded ${posts.length} posts from data/posts.json`);
  } else {
    console.log('No data/posts.json found, skipping post seed');
  }

  const existingAdmin = await User.findOne({ username: 'admin' });
  if (!existingAdmin) {
    const adminPassword = process.env.ADMIN_PASSWORD;
    if (!adminPassword) {
      console.warn('Warning: ADMIN_PASSWORD not set — refusing to seed admin user. Set it in .env and retry.');
      await mongoose.disconnect();
      process.exit(1);
    }
    const hashed = await bcrypt.hash(adminPassword, 10);
    await User.create({ username: 'admin', password: hashed });
    console.log('Created default admin user');
  } else {
    console.log('Admin user already exists, skipping');
  }

  await mongoose.disconnect();
}

seed().catch(err => {
  console.error(err);
  process.exit(1);
});
