import express from 'express'
import { getNowPlaying } from '../services/spotify.js'

const router = express.Router()

router.get('/', async (req, res) => {
  try {
    if (!process.env.SPOTIFY_CLIENT_ID) {
      res.json({ playing: false })
      return
    }
    res.json(await getNowPlaying())
  } catch (err) {
    console.error('Spotify error:', err)
    res.json({ playing: false })
  }
})

export default router
