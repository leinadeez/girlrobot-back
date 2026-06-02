import mongoose from 'mongoose';
import type { Post } from '@leinadeez/not-my-types';

export type { Post, ContentBlock } from '@leinadeez/not-my-types';

const postSchema = new mongoose.Schema({
  id: { type: String, required: true, unique: true },
  title: { type: String, required: true },
  date: { type: String, required: true },
  content: { type: [mongoose.Schema.Types.Mixed], required: true },
  tags: [{ type: mongoose.Schema.Types.ObjectId, ref: 'Tag', default: [] }],
  published: { type: Boolean, default: true },
  pinned: { type: Boolean, default: false },
  publishAt: { type: String },
  unpublishAt: { type: String },
  reactions: {
    happy: { type: Number, default: 0 },
    sad: { type: Number, default: 0 },
    angry: { type: Number, default: 0 },
    laughing: { type: Number, default: 0 },
  },
}, {
  toJSON: {
    transform: (_: unknown, ret: Record<string, unknown>) => {
      delete ret._id;
      delete ret.__v;
      return ret;
    }
  }
});

export default mongoose.model<Post>('Post', postSchema);
