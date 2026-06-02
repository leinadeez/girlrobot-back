import express from 'express'
import jwt from 'jsonwebtoken'
import { authenticateToken } from '../services/login.js'
import config from '../config.js'
import PageModel from '../models/page.js'

function hasValidToken(req: express.Request): boolean {
  const token = req.headers['authorization']?.split(' ')[1]
  if (!token) return false
  try { jwt.verify(token, config.jwtSecret); return true } catch { return false }
}

const router = express.Router()

// Public: list all published pages sorted by navOrder (admins see all)
router.get('/', async (req, res, next) => {
  try {
    const filter = hasValidToken(req) ? {} : { published: true }
    const pages = await PageModel.find(filter).sort({ navOrder: 1, title: 1 })
    res.json(pages)
  } catch (err) {
    next(err)
  }
})

// Public: get one page by slug
router.get('/:slug', async (req, res, next) => {
  try {
    const filter = hasValidToken(req)
      ? { slug: req.params.slug }
      : { slug: req.params.slug, published: true }
    const page = await PageModel.findOne(filter)
    if (!page) { res.status(404).json({ message: 'Page not found' }); return }
    res.json(page)
  } catch (err) {
    next(err)
  }
})

router.post('/', authenticateToken, async (req, res, next) => {
  try {
    const page = await PageModel.create(req.body)
    res.status(201).json(page)
  } catch (err) {
    next(err)
  }
})

router.put('/:slug', authenticateToken, async (req, res, next) => {
  try {
    const page = await PageModel.findOneAndUpdate(
      { slug: req.params.slug },
      req.body,
      { new: true, runValidators: true }
    )
    if (!page) { res.status(404).json({ message: 'Page not found' }); return }
    res.json(page)
  } catch (err) {
    next(err)
  }
})

router.delete('/:slug', authenticateToken, async (req, res, next) => {
  try {
    const page = await PageModel.findOneAndDelete({ slug: req.params.slug })
    if (!page) { res.status(404).json({ message: 'Page not found' }); return }
    res.sendStatus(204)
  } catch (err) {
    next(err)
  }
})

export default router
