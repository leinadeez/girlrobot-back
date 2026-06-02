import PostModel from '../models/post.js'

export function startScheduler() {
  setInterval(async () => {
    // YYYY-MM-DDTHH:mm in UTC — matches the format stored from the CMS
    const now = new Date().toISOString().slice(0, 16)
    try {
      await PostModel.updateMany(
        { published: { $ne: true }, publishAt: { $exists: true, $lte: now } },
        { $set: { published: true } }
      )
      await PostModel.updateMany(
        { published: true, unpublishAt: { $exists: true, $ne: null, $lte: now } },
        { $set: { published: false } }
      )
    } catch (err) {
      console.error('Scheduler error:', err)
    }
  }, 60_000)
}
