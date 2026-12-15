import express from 'express'
import { getWowCharacter } from '../services/blizzard.js'

const router = express.Router()

router.get('/', async (_req, res) => {
  try {
    if (!process.env.BLIZZARD_CLIENT_ID) {
      res.json({ character: null })
      return
    }
    const { getSettings } = await import('../services/settings.js')
    const settings = await getSettings()
    const slug = settings.wowCharacter?.trim()
    if (!slug) {
      res.json({ character: null })
      return
    }
    res.json(await getWowCharacter(slug))
  } catch (err) {
    console.error('Blizzard error:', err)
    res.json({ character: null })
  }
})

export default router
