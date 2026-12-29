import type { GameEvent } from './events'
import { newMedia, followerLabel } from './media'
import { meetSomeone } from './social'
import type { Rng } from './rng'
import type { GameState, Outcome } from './types'
import { addLog, aOrAn, clamp, fmtMoney, people, spouseOrPartner } from './util'

// ---------- Platforms and posts ----------

export type Platform = 'chirp' | 'pixly' | 'cliptok' | 'vidtube' | 'streamr'
export type PostKind = 'selfie' | 'lifestyle' | 'meme' | 'dance' | 'hot_take' | 'vlog' | 'tutorial' | 'prank' | 'stream' | 'charity'

export const PLATFORMS: Record<Platform, { name: string; blurb: string; best: PostKind[]; /** Yearly creator pay per follower once monetized. */ pays: number }> = {
  chirp: { name: 'Chirp', blurb: 'Short posts, news and hot takes.', best: ['hot_take', 'meme', 'charity'], pays: 0.005 },
  pixly: { name: 'Pixly', blurb: 'Photos and stories.', best: ['selfie', 'lifestyle', 'charity'], pays: 0.01 },
  cliptok: { name: 'ClipTok', blurb: 'Short videos that spread fast.', best: ['dance', 'prank', 'meme'], pays: 0.015 },
  vidtube: { name: 'VidTube', blurb: 'Long videos. Pays the best for ads.', best: ['vlog', 'tutorial', 'prank'], pays: 0.05 },
  streamr: { name: 'Streamr', blurb: 'Live streams and paid subscribers.', best: ['stream'], pays: 0.08 },
}

export const POSTS: Record<PostKind, { label: string; /** Stat that makes it land. */ stat?: 'looks' | 'smarts' | 'happiness'; /** Chance of backlash. */ risk: number; /** Image change when it lands. */ image?: number }> = {
  selfie: { label: 'Selfie', stat: 'looks', risk: 0.02 },
  lifestyle: { label: 'Show off your life', risk: 0.05 },
  meme: { label: 'Meme', stat: 'smarts', risk: 0.03 },
  dance: { label: 'Dance video', stat: 'looks', risk: 0.03 },
  hot_take: { label: 'Hot take', stat: 'smarts', risk: 0.3 },
  vlog: { label: 'Vlog your day', stat: 'happiness', risk: 0.04 },
  tutorial: { label: 'How-to video', stat: 'smarts', risk: 0.01, image: 1 },
  prank: { label: 'Prank video', stat: 'happiness', risk: 0.25 },
  stream: { label: 'Go live', stat: 'happiness', risk: 0.08 },
  charity: { label: 'Raise money for a cause', risk: 0.01, image: 3 },
}

export const FEED_MIN_AGE = 13
export const VERIFIED_AT = 100_000
export const MONETIZE_AT = 1_000
export const GEAR_COST = 3_000

export interface Account {
  followers: number
  posts: number
  /** Followers gained this year, for showing growth. */
  growth: number
  /** Posted since the last Age Up. */
  active?: boolean
}

export interface Feed {
  handle: string
  accounts: Partial<Record<Platform, Account>>
  verified: boolean
  /** Good camera and lights: posts land better. */
  gear: boolean
  /** Viral hits, all time. */
  virals: number
  /** Creator pay last year. */
  earned: number
}

export const feedOf = (s: GameState): Feed | undefined => s.feed
export const totalFollowers = (s: GameState) => Object.values(s.feed?.accounts ?? {}).reduce((sum, a) => sum + (a?.followers ?? 0), 0)
export const isInfluencer = (s: GameState) => totalFollowers(s) >= VERIFIED_AT

function ensureFeed(g: GameState): Feed {
  if (!g.feed) {
    const handle = `@${g.character.firstName.toLowerCase()}${g.character.lastName.toLowerCase().slice(0, 4)}${(g.character.birthYear % 100).toString().padStart(2, '0')}`
    g.feed = { handle, accounts: {}, verified: false, gear: false, virals: 0, earned: 0 }
    // Followers from before accounts were tracked one by one move to Chirp.
    const old = g.media?.followers ?? 0
    if (old) g.feed.accounts.chirp = { followers: old, posts: 0, growth: 0 }
  }
  return g.feed
}

/** Keeps the media module's single follower count in step with your accounts. */
function sync(g: GameState) {
  g.media ??= newMedia()
  g.media.followers = totalFollowers(g)
}

/** Adds followers to your biggest account (or Chirp). Used by posts made from the Media screen. */
export function addFollowers(g: GameState, n: number) {
  const f = ensureFeed(g)
  const best = (Object.keys(f.accounts) as Platform[]).sort((a, b) => f.accounts[b]!.followers - f.accounts[a]!.followers)[0] ?? 'chirp'
  const a = (f.accounts[best] ??= { followers: 0, posts: 0, growth: 0 })
  a.followers = Math.max(0, a.followers + n)
  a.growth += n
  a.active = true
  sync(g)
}

// ---------- Actions ----------

export function joinProblem(s: GameState, p: Platform): string | null {
  if (s.character.age < FEED_MIN_AGE) return `Accounts open at ${FEED_MIN_AGE}`
  if (s.feed?.accounts[p]) return 'Already on it'
  return null
}

export function joinPlatform(s: GameState, p: Platform): Outcome | null {
  if (joinProblem(s, p)) return null
  return {
    text: `You made ${aOrAn(PLATFORMS[p].name)} account.`,
    tone: 'good',
    stats: { happiness: 2 },
    apply: (g) => {
      const f = ensureFeed(g)
      f.accounts[p] = { followers: Math.round(10 + g.renown.fame * 200), posts: 0, growth: 0 }
      sync(g)
    },
  }
}

export function deletePlatform(s: GameState, p: Platform): Outcome | null {
  if (!s.feed?.accounts[p]) return null
  return {
    text: `You deleted your ${PLATFORMS[p].name} account.`,
    tone: 'neutral',
    stats: { happiness: 3 },
    apply: (g) => {
      delete g.feed!.accounts[p]
      sync(g)
    },
  }
}

export function buyGear(s: GameState): Outcome | null {
  if (!s.feed || s.feed.gear || s.money < GEAR_COST) return null
  return { text: `You bought a ring light, a good mic and a camera for ${fmtMoney(GEAR_COST)}.`, tone: 'good', money: -GEAR_COST, apply: (g) => void (g.feed!.gear = true) }
}

export function post(s: GameState, rng: Rng, p: Platform, kind: PostKind): Outcome | null {
  const a = s.feed?.accounts[p]
  if (!a) return null
  if (kind === 'charity' && s.character.age < 16) return null
  const def = POSTS[kind]
  const plat = PLATFORMS[p]
  const fit = plat.best.includes(kind) ? 1.6 : 0.7
  const skill = def.stat ? 0.5 + s.stats[def.stat] / 100 : 1
  const toys = new Set(s.lifestyle.items.map((i) => i.category)).size
  const flex = kind === 'lifestyle' ? (toys ? 1 + toys * 0.4 : 0.3) : 1
  const quality = fit * skill * flex * (s.feed!.gear ? 1.3 : 1) * rng.float(0.6, 1.4)
  const base = 15 + s.renown.fame * 150 + a.followers * 0.08
  const viral = rng.chance(Math.min(0.2, 0.03 + (quality - 1) * 0.05 + (kind === 'prank' || kind === 'hot_take' ? 0.04 : 0)))
  const backlash = rng.chance(def.risk)
  let gain = Math.round(base * quality * (viral ? rng.int(8, 25) : 1))
  const where = plat.name
  const apply = (img: number, fame: number) => (g: GameState) => {
    const acc = ensureFeed(g).accounts[p]!
    acc.followers = Math.max(0, acc.followers + gain)
    acc.growth += gain
    acc.posts += 1
    acc.active = true
    if (viral) g.feed!.virals += 1
    g.renown.image = clamp(g.renown.image + img)
    g.renown.fame = clamp(g.renown.fame + fame)
    if (!g.feed!.verified && totalFollowers(g) >= VERIFIED_AT) {
      g.feed!.verified = true
      addLog(g, `${where} gave you a blue check. You're verified.`, 'good')
    }
    sync(g)
  }
  if (backlash) {
    gain = Math.round(gain * 0.3)
    return {
      text: `Your ${def.label.toLowerCase()} on ${where} backfired. People were furious, and ${followerLabel(gain)} only followed you to watch the fallout.`,
      tone: 'bad',
      stats: { happiness: -6 },
      apply: apply(-8, 2),
      schedule: rng.chance(0.3) ? [{ eventId: 'feed_canceled', inYears: 1 }] : [],
    }
  }
  return {
    text: viral
      ? `Your ${def.label.toLowerCase()} went viral on ${where}! ${followerLabel(gain)} new followers.`
      : gain > 0
        ? `You posted ${aOrAn(def.label.toLowerCase())} on ${where} and gained ${followerLabel(gain)} followers.`
        : `You posted ${aOrAn(def.label.toLowerCase())} on ${where}. Crickets.`,
    tone: viral || gain > 50 ? 'good' : 'neutral',
    stats: { happiness: viral ? 8 : 2 },
    apply: apply((def.image ?? 0) + (viral ? 1 : 0), viral ? 3 : 0),
  }
}

export type FeedAction =
  | { type: 'feed_join'; platform: Platform }
  | { type: 'feed_delete'; platform: Platform }
  | { type: 'feed_post'; platform: Platform; kind: PostKind }
  | { type: 'feed_gear' }

export function feedAction(s: GameState, rng: Rng, a: FeedAction): Outcome | null {
  switch (a.type) {
    case 'feed_join':
      return joinPlatform(s, a.platform)
    case 'feed_delete':
      return deletePlatform(s, a.platform)
    case 'feed_post':
      return post(s, rng, a.platform, a.kind)
    case 'feed_gear':
      return buyGear(s)
  }
}

export const feedKey = (a: FeedAction): string | null => (a.type === 'feed_post' ? `feed_post:${a.platform}` : null)

// ---------- Yearly ----------

/** Followers drift away from quiet accounts and grow with fame. Monetized accounts pay. */
export function feedTick(s: GameState, rng: Rng): { income: number; expenses: number } {
  // Older saves kept one follower count in the media module.
  if (!s.feed && (s.media?.followers ?? 0) > 0) ensureFeed(s)
  const f = s.feed
  if (!f) return { income: 0, expenses: 0 }
  let income = 0
  for (const p of Object.keys(f.accounts) as Platform[]) {
    const a = f.accounts[p]!
    const before = a.followers
    a.followers = Math.round(a.followers * (a.active ? 1 + rng.float(0, 0.05) : 0.9) * (1 + (s.renown.fame - 30) / 1500))
    if (!a.active) a.growth = a.followers - before
    else a.growth += a.followers - before
    delete a.active
    if (a.followers >= MONETIZE_AT && s.character.age >= 16) income += Math.round(a.followers * PLATFORMS[p].pays * (0.5 + s.renown.image / 100))
  }
  f.earned = income
  sync(s)
  // Growth is counted for one year at a time.
  const growth = Object.values(f.accounts).reduce((sum, a) => sum + (a?.growth ?? 0), 0)
  if (growth >= 1_000_000) addLog(s, `You gained ${followerLabel(growth)} followers this year.`, 'good')
  if (s.media) s.media.growth = growth
  for (const a of Object.values(f.accounts)) if (a) a.growth = 0
  return { income, expenses: 0 }
}

/** Fame from your follower count (also counted by the media module's fame). */
export const feedFame = (s: GameState) => (totalFollowers(s) > 1000 ? Math.min(40, (Math.log10(totalFollowers(s)) - 3) * 9) : 0)

// ---------- Events ----------

const hasFeed = (min = 0) => (s: GameState) => !!s.feed && totalFollowers(s) >= min
const grow = (n: number) => (g: GameState) => addFollowers(g, n)

export const FEED_EVENTS: GameEvent[] = [
  {
    id: 'feed_fan_dm',
    minAge: 18,
    cooldown: 3,
    weight: 0.8,
    when: (s) => hasFeed(1_000)(s) && !spouseOrPartner(s),
    text: () => 'Someone cute slid into your DMs. They say they love your posts.',
    choices: [
      { label: 'Reply and flirt', resolve: (s, rng) => meetSomeone(s, rng, 'date') ?? { text: 'They stopped replying.', tone: 'neutral' } },
      { label: 'Leave them on read', resolve: () => ({ text: 'You left them on read.', tone: 'neutral' }) },
    ],
  },
  {
    id: 'feed_troll',
    minAge: 13,
    cooldown: 3,
    when: hasFeed(500),
    text: () => 'A troll has been leaving nasty comments on everything you post.',
    choices: [
      { label: 'Block them', resolve: () => ({ text: 'You blocked the troll. Peace and quiet.', tone: 'good', stats: { happiness: 2 } }) },
      {
        label: 'Clap back publicly',
        resolve: (s, rng) =>
          rng.chance(0.55)
            ? { text: 'Your comeback was so good it went viral.', tone: 'good', stats: { happiness: 5 }, apply: grow(Math.round(500 + totalFollowers(s) * 0.1)) }
            : { text: 'The fight got ugly and you looked petty.', tone: 'bad', stats: { happiness: -5 }, apply: (g) => void (g.renown.image = clamp(g.renown.image - 4)) },
      },
      { label: 'Let it get to you', resolve: () => ({ text: 'You read every comment. It ruined your week.', tone: 'bad', stats: { happiness: -8 } }) },
    ],
  },
  {
    id: 'feed_canceled',
    minAge: 15,
    cooldown: 8,
    weight: 0.4,
    when: hasFeed(20_000),
    text: () => 'Someone dug up an old post of yours. You are trending, and not in a good way.',
    choices: [
      {
        label: 'Post a sincere apology',
        resolve: (_s, rng) =>
          rng.chance(0.6)
            ? { text: 'Your apology landed. Most people moved on.', tone: 'neutral', apply: (g) => void (g.renown.image = clamp(g.renown.image - 2)) }
            : { text: 'People called your apology fake.', tone: 'bad', stats: { happiness: -6 }, apply: (g) => void (g.renown.image = clamp(g.renown.image - 8)) },
      },
      {
        label: 'Double down',
        resolve: (s) => ({ text: 'You doubled down. Half the internet hates you; the other half loves you.', tone: 'neutral', apply: (g) => { g.renown.image = clamp(g.renown.image - 10); g.renown.fame = clamp(g.renown.fame + 4); addFollowers(g, Math.round(totalFollowers(s) * 0.15)) } }),
      },
      { label: 'Go dark for a while', resolve: (s) => ({ text: 'You logged off for a few months. You lost followers but kept your sanity.', tone: 'neutral', stats: { happiness: 3 }, apply: grow(-Math.round(totalFollowers(s) * 0.2)) }) },
    ],
  },
  {
    id: 'feed_sponsor',
    minAge: 16,
    cooldown: 2,
    when: hasFeed(5_000),
    text: (s) => `A brand wants to pay you ${fmtMoney(sponsorFee(s))} for one sponsored post.`,
    choices: [
      { label: 'Take the deal', resolve: (s) => ({ text: `You posted the ad and banked ${fmtMoney(sponsorFee(s))}.`, tone: 'good', money: sponsorFee(s), apply: (g) => void (g.renown.image = clamp(g.renown.image - 1)) }) },
      {
        label: 'Ask for double',
        resolve: (s, rng) =>
          rng.chance(0.4) ? { text: `They agreed. You made ${fmtMoney(sponsorFee(s) * 2)}.`, tone: 'good', money: sponsorFee(s) * 2 } : { text: 'They went with someone else.', tone: 'bad' },
      },
      { label: 'Turn it down', resolve: () => ({ text: 'You turned the deal down to keep your feed real.', tone: 'neutral', apply: (g) => void (g.renown.image = clamp(g.renown.image + 1)) }) },
    ],
  },
  {
    id: 'feed_crypto_promo',
    minAge: 18,
    cooldown: 6,
    weight: 0.5,
    when: hasFeed(50_000),
    text: (s) => `A shady crypto coin offers ${fmtMoney(sponsorFee(s) * 4)} for you to hype it.`,
    choices: [
      {
        label: 'Hype the coin',
        resolve: (s, rng) => ({
          text: `You hyped the coin and got paid ${fmtMoney(sponsorFee(s) * 4)}.`,
          tone: 'neutral',
          money: sponsorFee(s) * 4,
          schedule: rng.chance(0.6) ? [{ eventId: 'feed_rug_pull', inYears: 1 }] : [],
        }),
      },
      { label: 'Pass', resolve: () => ({ text: 'You passed on the coin.', tone: 'good' }) },
    ],
  },
  {
    id: 'feed_rug_pull',
    scheduledOnly: true,
    text: () => '',
    resolve: () => ({
      text: 'The coin you promoted collapsed. Fans lost their savings and they blame you. A lawyer wants to talk.',
      tone: 'bad',
      stats: { happiness: -10 },
      apply: (g) => void (g.renown.image = clamp(g.renown.image - 12)),
      schedule: [{ eventId: 'sued_by_fans', inYears: 1 }],
    }),
  },
  {
    id: 'feed_collab',
    minAge: 14,
    cooldown: 4,
    when: hasFeed(2_000),
    text: () => 'A creator with way more followers wants to do a collab video with you.',
    choices: [
      { label: "Let's do it", resolve: (s, rng) => ({ text: 'The collab was a hit. Their fans found you.', tone: 'good', stats: { happiness: 5 }, apply: grow(Math.round(1_000 + totalFollowers(s) * rng.float(0.1, 0.5))) }) },
      { label: 'Not interested', resolve: () => ({ text: 'You passed on the collab.', tone: 'neutral' }) },
    ],
  },
  {
    id: 'feed_parents_find',
    minAge: 13,
    maxAge: 17,
    cooldown: 3,
    weight: 0.8,
    when: (s) => !!s.feed && people(s, 'mother', 'father').length > 0,
    text: () => 'Your parents found your account and scrolled through every post.',
    choices: [
      { label: 'Let them follow you', resolve: () => ({ text: 'Your mom comments "so proud!!" on everything now.', tone: 'good', closeness: { mother: 4, father: 4 }, stats: { happiness: -1 } }) },
      { label: 'Make a secret second account', resolve: () => ({ text: 'You made a secret account your parents will never find. Probably.', tone: 'neutral', stats: { happiness: 3 }, closeness: { mother: -2, father: -2 } }) },
      { label: 'Argue about privacy', resolve: () => ({ text: 'You had a huge fight about privacy.', tone: 'bad', closeness: { mother: -6, father: -6 } }) },
    ],
  },
  {
    id: 'feed_doomscroll',
    minAge: 13,
    cooldown: 5,
    when: hasFeed(),
    text: () => "You've been on your phone eight hours a day. Your eyes hurt.",
    choices: [
      { label: 'Take a digital detox', resolve: () => ({ text: 'You put the phone away for a month and felt amazing.', tone: 'good', stats: { happiness: 6, health: 2 } }) },
      { label: 'Keep scrolling', resolve: () => ({ text: 'You kept scrolling. You feel worse and are not sure why.', tone: 'bad', stats: { happiness: -5, smarts: -1 } }) },
    ],
  },
  {
    id: 'feed_hacked',
    minAge: 13,
    cooldown: 10,
    weight: 0.4,
    when: hasFeed(1_000),
    text: () => 'Your account got hacked and is posting scam links.',
    choices: [
      { label: 'Pay someone to recover it ($500)', resolve: () => ({ text: 'You got your account back.', tone: 'neutral', money: -500 }) },
      { label: 'Fight with support for weeks', resolve: (s, rng) => (rng.chance(0.5) ? { text: 'Support finally restored your account.', tone: 'neutral', stats: { happiness: -3 } } : { text: 'You never got it back and lost a lot of followers.', tone: 'bad', stats: { happiness: -6 }, apply: grow(-Math.round(totalFollowers(s) * 0.3)) }) },
    ],
  },
]

export const sponsorFee = (s: GameState) => Math.max(100, Math.round(totalFollowers(s) * 0.02 * (0.5 + s.renown.image / 100)))
