import express from 'express'
import * as settings from '../services/settings.js'
import { authenticateToken } from '../services/login.js'

const router = express.Router()

router.get('/', async (req, res, next) => {
  try {
    res.json(await settings.getSettings())
  } catch (err) {
    next(err)
  }
})

router.put('/', authenticateToken, async (req, res, next) => {
  try {
    res.json(await settings.updateSettings(req.body))
  } catch (err) {
    next(err)
  }
})

export default router
