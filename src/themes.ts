export interface WorkspaceTheme {
  id: string;
  name: string;
  mode: 'light' | 'dark';
  bg: string;
  surface: string;
  text: string;
  muted: string;
  border: string;
  accent: string;
  accentFg: string;
}

export const WORKSPACE_THEMES: WorkspaceTheme[] = [
  { id: 'editorial-obsidian', name: '01. Editorial Obsidian', mode: 'light', bg: '#FAFAFA', surface: '#FFFFFF', text: '#0A0A0A', muted: '#737373', border: '#E5E5E5', accent: '#0A0A0A', accentFg: '#FFFFFF' },
  { id: 'nordic-slate', name: '02. Nordic Slate', mode: 'light', bg: '#F4F6F8', surface: '#FFFFFF', text: '#0F172A', muted: '#64748B', border: '#E2E8F0', accent: '#0F172A', accentFg: '#FFFFFF' },
  { id: 'cobalt-studio', name: '03. Cobalt Studio', mode: 'light', bg: '#F5F8FF', surface: '#FFFFFF', text: '#0B193D', muted: '#5B6B8C', border: '#DCE5F7', accent: '#1D4ED8', accentFg: '#FFFFFF' },
  { id: 'emerald-ledger', name: '04. Emerald Ledger', mode: 'light', bg: '#F3FAF7', surface: '#FFFFFF', text: '#06281E', muted: '#4D7366', border: '#D4EAE0', accent: '#047857', accentFg: '#FFFFFF' },
  { id: 'warm-alabaster', name: '05. Warm Alabaster', mode: 'light', bg: '#FAF8F5', surface: '#FFFFFF', text: '#1C1917', muted: '#78716C', border: '#E7E2DA', accent: '#292524', accentFg: '#FFFFFF' },
  { id: 'terracotta-craft', name: '06. Terracotta Craft', mode: 'light', bg: '#FDF7F4', surface: '#FFFFFF', text: '#2A140D', muted: '#856257', border: '#F0DFD8', accent: '#C2410C', accentFg: '#FFFFFF' },
  { id: 'indigo-architect', name: '07. Indigo Architect', mode: 'light', bg: '#F6F6FE', surface: '#FFFFFF', text: '#16143A', muted: '#63618A', border: '#E0DFF5', accent: '#4338CA', accentFg: '#FFFFFF' },
  { id: 'crimson-minimal', name: '08. Crimson Minimal', mode: 'light', bg: '#FDF6F7', surface: '#FFFFFF', text: '#270B10', muted: '#845860', border: '#F2DCE0', accent: '#BE123C', accentFg: '#FFFFFF' },
  { id: 'amber-atelier', name: '09. Amber Atelier', mode: 'light', bg: '#FEFBF3', surface: '#FFFFFF', text: '#271A06', muted: '#806D4D', border: '#EFE4CA', accent: '#B45309', accentFg: '#FFFFFF' },
  { id: 'teal-horizon', name: '10. Teal Horizon', mode: 'light', bg: '#F2FAFA', surface: '#FFFFFF', text: '#08292B', muted: '#4F777A', border: '#D1EAEA', accent: '#0F766E', accentFg: '#FFFFFF' },
  { id: 'sage-paper', name: '11. Sage Paper', mode: 'light', bg: '#F5F7F4', surface: '#FFFFFF', text: '#1A2419', muted: '#637361', border: '#DDE3DA', accent: '#3F6212', accentFg: '#FFFFFF' },
  { id: 'plum-editorial', name: '12. Plum Editorial', mode: 'light', bg: '#FAF5FB', surface: '#FFFFFF', text: '#260E2C', muted: '#7A5982', border: '#EBDDF0', accent: '#7E22CE', accentFg: '#FFFFFF' },
  { id: 'graphite-steel', name: '13. Graphite Steel', mode: 'light', bg: '#F1F2F4', surface: '#FFFFFF', text: '#18181B', muted: '#71717A', border: '#D4D4D8', accent: '#3F3F46', accentFg: '#FFFFFF' },
  { id: 'midnight-carbon', name: '14. Midnight Carbon', mode: 'dark', bg: '#09090B', surface: '#141417', text: '#FAFAFA', muted: '#A1A1AA', border: '#27272A', accent: '#FAFAFA', accentFg: '#09090B' },
  { id: 'cyber-emerald', name: '15. Cyber Emerald', mode: 'dark', bg: '#06120E', surface: '#0D1F19', text: '#ECFDF5', muted: '#86B8A5', border: '#1B3B2F', accent: '#10B981', accentFg: '#042218' },
  { id: 'deep-cobalt', name: '16. Deep Cobalt', mode: 'dark', bg: '#070D1F', surface: '#0F1833', text: '#F0F6FF', muted: '#8FA6CC', border: '#1E2D54', accent: '#3B82F6', accentFg: '#FFFFFF' },
  { id: 'obsidian-gold', name: '17. Obsidian Gold', mode: 'dark', bg: '#0C0B09', surface: '#171511', text: '#FAF7F0', muted: '#A89F8D', border: '#2C271E', accent: '#F59E0B', accentFg: '#140E02' },
  { id: 'void-violet', name: '18. Void Violet', mode: 'dark', bg: '#0D0916', surface: '#161124', text: '#F5F3FF', muted: '#A398BF', border: '#2B2242', accent: '#8B5CF6', accentFg: '#FFFFFF' },
  { id: 'crimson-noir', name: '19. Crimson Noir', mode: 'dark', bg: '#12080A', surface: '#1E1013', text: '#FFF1F2', muted: '#B88D94', border: '#381D23', accent: '#F43F5E', accentFg: '#FFFFFF' },
  { id: 'oceanic-abyss', name: '20. Oceanic Abyss', mode: 'dark', bg: '#051317', surface: '#0B2026', text: '#ECFEFF', muted: '#7FAAB5', border: '#163B45', accent: '#06B6D4', accentFg: '#041C21' },
];

export function getThemeById(id?: string): WorkspaceTheme {
  return WORKSPACE_THEMES.find((t) => t.id === id) ?? WORKSPACE_THEMES[0];
}
