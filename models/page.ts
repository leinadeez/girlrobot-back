import mongoose from 'mongoose'
import type { Page } from '@leinadeez/not-my-types'

const pageSchema = new mongoose.Schema({
  slug: { type: String, required: true, unique: true },
  title: { type: String, required: true },
  content: { type: [mongoose.Schema.Types.Mixed], default: [] },
  published: { type: Boolean, default: false },
  navOrder: { type: Number },
}, {
  toJSON: {
    transform: (_: unknown, ret: Record<string, unknown>) => {
      delete ret._id
      delete ret.__v
      return ret
    }
  }
})

export default mongoose.model<Page>('Page', pageSchema)
