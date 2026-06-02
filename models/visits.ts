import mongoose from 'mongoose'

interface VisitDoc {
  count: number
}

const visitsSchema = new mongoose.Schema<VisitDoc>({
  count: { type: Number, default: 0 },
})

export default mongoose.model<VisitDoc>('Visits', visitsSchema)
