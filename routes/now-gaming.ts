import express from 'express'
import { getNowGaming } from '../services/steam.js'

const router = express.Router()

router.get('/', async (_req, res) => {
  try {
    if (!process.env.STEAM_API_KEY) {
      res.json({ gaming: false })
      return
    }
    res.json(await getNowGaming())
  } catch (err) {
    console.error('Steam error:', err)
    res.json({ gaming: false })
  }
})

export default router
