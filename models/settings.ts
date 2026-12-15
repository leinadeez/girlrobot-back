import mongoose from 'mongoose'
import type { SiteSettings } from '@leinadeez/not-my-types'

export type { SiteLink, SiteSettings } from '@leinadeez/not-my-types'

const settingsSchema = new mongoose.Schema<SiteSettings>({
  seoTitle: { type: String, default: "" },
  title: { type: String, default: "" },
  tagline: { type: String, default: "" },
  faviconPath: { type: String, default: "" },
  links: [{
    label: { type: String, required: true },
    url: { type: String, required: true },
    lang: { type: String, default: "" },
  }],
  socials: [{
    label: { type: String, required: true },
    url: { type: String, required: true },
    lang: { type: String, default: "" },
  }],
  rssEnabled: { type: Boolean, default: false },
  twitchUsername: { type: String, default: '' },
  steamId: { type: String, default: '' },
  wowCharacter: { type: String, default: '' },
  recommendations: [{
    name: { type: String, required: true },
    url: { type: String, required: true },
    description: { type: String, default: '' },
  }],
}, {
  toJSON: {
    transform: (_: unknown, ret: Record<string, unknown>) => {
      delete ret._id
      delete ret.__v
      return ret
    }
  }
})

export default mongoose.model<SiteSettings>('Settings', settingsSchema)
