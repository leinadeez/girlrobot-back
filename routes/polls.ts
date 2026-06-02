import { Router } from 'express'
import PollModel from '../models/poll.js'

const router = Router()

router.get('/:pollId', async (req, res) => {
  const poll = await PollModel.findOne({ pollId: req.params.pollId })
  res.json({ votes: poll?.votes ?? [] })
})

router.post('/:pollId/vote', async (req, res) => {
  const { optionIndex, optionCount } = req.body as { optionIndex: number; optionCount: number }

  if (typeof optionIndex !== 'number' || typeof optionCount !== 'number') {
    res.status(400).json({ error: 'optionIndex and optionCount required' })
    return
  }

  // Upsert: create the poll with zeroed votes on first vote
  let poll = await PollModel.findOne({ pollId: req.params.pollId })
  if (!poll) {
    poll = await PollModel.create({
      pollId: req.params.pollId,
      votes: Array(optionCount).fill(0),
    })
  }

  if (optionIndex < 0 || optionIndex >= poll.votes.length) {
    res.status(400).json({ error: 'Invalid optionIndex' })
    return
  }

  const inc: Record<string, number> = {}
  inc[`votes.${optionIndex}`] = 1
  await PollModel.updateOne({ pollId: req.params.pollId }, { $inc: inc })

  const updated = await PollModel.findOne({ pollId: req.params.pollId })
  res.json({ votes: updated?.votes ?? [] })
})

export default router
