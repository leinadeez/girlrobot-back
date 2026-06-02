import express from 'express'
import { getNowLive } from '../services/twitch.js'

const router = express.Router()

router.get('/', async (_req, res) => {
    try {
        if (!process.env.TWITCH_CLIENT_ID) {
            res.json({ live: false })
            return
        }
        res.json(await getNowLive())
    } catch (err) {
        console.error('Twitch error:', err)
        res.json({ live: false })
    }
})

export default router
