import express from 'express'
import VisitsModel from '../models/visits.js'

const router = express.Router()

router.get('/', async (_req, res, next) => {
  try {
    const doc = await VisitsModel.findOne().lean()
    res.json({ count: doc?.count ?? 0 })
  } catch (err) {
    next(err)
  }
})

router.post('/', async (_req, res, next) => {
  try {
    const doc = await VisitsModel.findOneAndUpdate(
      {},
      { $inc: { count: 1 } },
      { new: true, upsert: true }
    )
    res.json({ count: doc.count })
  } catch (err) {
    next(err)
  }
})

export default router
