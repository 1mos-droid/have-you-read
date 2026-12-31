# Have You Read?

Entry for Challenge 3, *Built for One*, Claude Builders Club.

A pastor asks his church to read the Bible every day, and wants to know who really has. He sends one link to the church's WhatsApp group. Each person reads the day's passage and answers three short questions about it. His private page shows who has read, who hasn't yet, and which questions people found hard.

To try both sides without joining a real church, open the [demo](https://have-you-read.vercel.app/demo).

| Page | Who it's for |
|---|---|
| `/` | The church. Read today's passage, answer, done. |
| `/pastor#…` | The pastor. The part after `#` is the key, so this link is private. |
| `/start` | Used once, to make the pastor's page. |
| `/demo` | Anyone. The same app with made-up names, kept in the visitor's own browser. |

## Put it online
1. In Vercel, import this repository as a new project and deploy it. The settings are already in `vercel.json`.
2. In the project's **Storage** tab, add **Upstash** for Redis (the free plan is enough) and connect it. The one called just "Redis" won't work, because the app talks to its database over HTTPS.
3. Redeploy, so the app can see the database.
4. Open `/start`, write what the church calls its pastor, and send the pastor the private link.

## Good to know
- **Readings.** Psalm 121 on 31 December 2026, then the Gospel of Mark through January 2027, one part a day. The pastor can change any coming day, and chooses the readings after that.
- **What is kept.** Each person's name, the day they joined, and when and how they answered. No phone numbers or email addresses.
- **A lost private link.** Only a scrambled copy of the key is stored, so it can't be looked up. In the database's console run `DEL hyr:church`, then open `/start` again. The names and answers stay.
- **Trust.** Anyone with the church's link can write any name, and someone who reads the page's code can find the answers. It is made for people who know each other.

## Work on it
There is nothing to install. `npm test` needs Node 22 and `redis-server`; `npm run dev` runs the whole app at http://localhost:4321 with a temporary database.

| Path | What it does |
|---|---|
| `public/js/church.js` | The rules: joining, answering, the pastor's list, changing a reading. Runs on the server, and in the browser for the demo |
| `public/js/plan.js` | The readings and their questions |
| `public/js/read.js`, `pastor.js`, `start.js`, `demo.js` | One file for each page |
| `public/bible/` | The World English Bible, one file per chapter, made by `tools/make-bible.mjs` |
| `api/`, `lib/` | The server: five small functions and the database connection |

## Words and pictures
The Bible text is the World English Bible, which is [in the public domain](https://ebible.org/web/copyright.htm). The NKJV is under copyright, so the app links to it instead of copying it. The fonts are Besley and Atkinson Hyperlegible (SIL Open Font License, in `public/fonts/`). The wood is drawn by code.
