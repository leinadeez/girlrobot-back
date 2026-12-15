import SettingsModel from '../models/settings.js'
import type { SiteSettings } from '@leinadeez/not-my-types'

const DEFAULTS: SiteSettings = {
  seoTitle: "",
  title: "",
  tagline: "",
  faviconPath: "",
  links: [],
  socials: [],
  rssEnabled: false,
  twitchUsername: '',
  steamId: '',
  wowCharacter: '',
}

export async function getSettings(): Promise<SiteSettings> {
  const doc = await SettingsModel.findOne()
  if (!doc) return SettingsModel.create(DEFAULTS)
  return doc
}

export async function updateSettings(data: Partial<SiteSettings>): Promise<SiteSettings> {
  return SettingsModel.findOneAndUpdate({}, data, { new: true, upsert: true }) as Promise<SiteSettings>
}
