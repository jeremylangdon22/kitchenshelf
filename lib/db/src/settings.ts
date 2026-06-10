export type SettingOwner = 'admin' | 'chef' | 'both'

export type SettingDef = {
  key: string
  owner: SettingOwner
  default: string
  validValues: string[]
  description: string
}

export const CHEF_SETTINGS: SettingDef[] = [
  {
    key: 'log_level',
    owner: 'admin',
    default: 'normal',
    validValues: ['normal', 'verbose'],
    description: 'Controls how much activity is logged for this chef. Verbose logs all pantry changes.',
  },
  {
    key: 'dominant_hand',
    owner: 'admin',
    default: 'right',
    validValues: ['right', 'left'],
    description: 'Controls button placement in the pantry. Right puts the battery icon on the right for easier thumb reach.',
  },
]

export const CHEF_SETTINGS_MAP: Record<string, SettingDef> =
  Object.fromEntries(CHEF_SETTINGS.map(s => [s.key, s]))
