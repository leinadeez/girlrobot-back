import express from 'express'
import TagModel from '../models/tag.js'
import PostModel from '../models/post.js'
import { authenticateToken } from '../services/login.js'

const router = express.Router()

router.get('/', async (_req, res, next) => {
  try {
    res.json(await TagModel.find().sort({ name: 1 }))
  } catch (err) {
    next(err)
  }
})

router.post('/', authenticateToken, async (req, res, next) => {
  try {
    const { name } = req.body as { name: string }
    const slug = name.toLowerCase().replace(/\s+/g, '-').replace(/[^a-z0-9-]/g, '')
    const tag = await TagModel.create({ name, slug })
    res.status(201).json(tag)
  } catch (err) {
    next(err)
  }
})

router.delete('/:id', authenticateToken, async (req, res, next) => {
  try {
    const tag = await TagModel.findByIdAndDelete(req.params.id)
    if (!tag) {
      res.status(404).json({ message: 'Tag not found' })
      return
    }
    await PostModel.updateMany({ tags: tag._id as any }, { $pull: { tags: tag._id } })
    res.status(204).send()
  } catch (err) {
    next(err)
  }
})

export default router
