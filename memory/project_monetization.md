---
name: Monetization model
description: Freemium pricing model — limits, paid tier, and strategic rationale
type: project
---

Gourmise will use a **freemium model** at a lower price point (~$10/month) to maximize addressable market. The goal is "painful but not useless" — free users get a real taste of every feature, then hit a consistent cliff as they grow into the app.

| Feature | Free | Paid |
|---|---|---|
| Recipes | 10-15 | Unlimited |
| References/inbox | 10-15 | Unlimited |
| Pantry items | 10-15 | Unlimited |
| Recipe import (PDF/URL) | 3-5/month | Unlimited |
| Grocery lists | 1 active list | Unlimited |

**Why uniform limits:** hitting walls across all features simultaneously feels like "I've outgrown free" rather than "this one thing is blocked" — cleaner upgrade motivation.

**Key conversion hooks:**
- Recipe import cap hits mid-flow (viscerally frustrating, hardest feature to replicate elsewhere)
- Pantry limit hits on a grocery run (situational frustration converts well)
- Grocery lists are in free tier because that's how users understand the app's value — limit is 1 active list, not zero

**Target user:** serious home cooks and professionals. ~$10/month is an impulse buy for this audience; higher price points narrow the market too much.

**How to apply:** when building any feature, consider whether it maps to a limitable resource. Limits should be enforced server-side.
