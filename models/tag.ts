import mongoose from 'mongoose'

const tagSchema = new mongoose.Schema({
  name: { type: String, required: true, unique: true },
  slug: { type: String, required: true, unique: true },
}, {
  toJSON: {
    virtuals: true,
    transform: (_: unknown, ret: Record<string, unknown>) => {
      delete ret._id
      delete ret.__v
      return ret
    },
  },
})

export default mongoose.model('Tag', tagSchema)
