import PostModel from '../models/post.js';
import TagModel from '../models/tag.js';
import type { Post } from '@leinadeez/not-my-types';

export async function getAll(tagSlug?: string, includeDrafts = false): Promise<Post[]> {
  const query: Record<string, unknown> = {}
  if (!includeDrafts) query.published = { $ne: false }
  if (tagSlug) {
    const tag = await TagModel.findOne({ slug: tagSlug })
    if (!tag) return []
    query.tags = tag._id
  }
  return PostModel.find(query).sort({ pinned: -1, id: -1 }).populate('tags');
}

export async function getById(id: string, includeDrafts = false): Promise<Post | null> {
  const query: Record<string, unknown> = { id }
  if (!includeDrafts) query.published = { $ne: false }
  return PostModel.findOne(query).populate('tags');
}

export async function create(data: Omit<Post, 'id'>): Promise<Post> {
  const id = `post${Date.now()}`;
  const post = new PostModel({ ...data, id });
  return post.save();
}

export async function update(id: string, data: Partial<Omit<Post, 'id'>>): Promise<Post | null> {
  return PostModel.findOneAndUpdate({ id }, data, { new: true });
}

export async function remove(id: string): Promise<boolean> {
  const result = await PostModel.deleteOne({ id });
  return result.deletedCount > 0;
}

const VALID_REACTIONS = ['happy', 'sad', 'angry', 'laughing'] as const
export type ReactionType = typeof VALID_REACTIONS[number]
export { VALID_REACTIONS }

export async function react(
  id: string,
  type: ReactionType | null,
  previous?: ReactionType
): Promise<{ happy: number; sad: number; angry: number; laughing: number } | null> {
  const inc: Record<string, number> = {}
  if (type) inc[`reactions.${type}`] = 1
  if (previous) inc[`reactions.${previous}`] = -1
  const post = await PostModel.findOneAndUpdate({ id }, { $inc: inc }, { new: true })
  if (!post) return null
  const r = (post as any).reactions
  return {
    happy: r?.happy ?? 0,
    sad: r?.sad ?? 0,
    angry: r?.angry ?? 0,
    laughing: r?.laughing ?? 0,
  }
}
