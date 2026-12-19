/** What search engines and link previews show for a page. Used by the build and by the app. */
export interface PageMeta {
  /** Path on the site, or null for the "not found" page, which has no address of its own. */
  path: string | null
  title: string
  description: string
  /** 1200 × 630 preview shown when the link is shared. */
  image: string
}

export const SITE_URL = 'https://carlfiler.com'

export const HOME_META = {
  path: '/',
  title: 'Carl Filer — Visual Designer',
  description:
    'Carl Filer is a visual designer crafting impactful, engaging narratives. See product and visual design work for Riot Games and Root Insurance.',
  image: '/images/share-home.jpg',
} satisfies PageMeta

export const VALORANT_HUD_META = {
  path: '/case/valorant-esports-hud',
  title: 'Valorant Esports HUD — Carl Filer',
  description:
    'Case study: designing the Valorant esports observer HUD at Riot Games, which shows player, round and team info in sync with the live broadcast.',
  image: '/images/share-valorant-hud.jpg',
} satisfies PageMeta

export const NOT_FOUND_META: PageMeta = {
  path: null,
  title: 'Page not found — Carl Filer',
  description: 'This page does not exist.',
  image: HOME_META.image,
}

/** Standalone pages in public/. They carry their own head tags, so only their addresses are needed. */
export const EXPERIMENT_PATHS = ['/draw/', '/caesar/', '/pickems/', '/carousel/'] as const
