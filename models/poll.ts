import mongoose from 'mongoose'

interface PollDoc {
  pollId: string
  votes: number[]
}

const pollSchema = new mongoose.Schema<PollDoc>({
  pollId: { type: String, required: true, unique: true },
  votes: { type: [Number], default: [] },
})

export default mongoose.model<PollDoc>('Poll', pollSchema)
