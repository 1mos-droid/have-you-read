<div align="center">

<img src="public/icon.svg" width="84" height="84" alt="">

# Have You Read?

**The church reads one passage a day. The pastor sees who really has.**

[Try the demo](https://have-you-read.vercel.app/demo) &nbsp;·&nbsp; [Phone video](https://have-you-read.vercel.app/videos/phone.mp4) &nbsp;·&nbsp; [Laptop video](https://have-you-read.vercel.app/videos/laptop.mp4) &nbsp;·&nbsp; [Put it online](#put-it-online)

</div>

<br>

<a href="https://have-you-read.vercel.app/videos/phone.mp4"><img src="public/videos/phone.gif" width="340" align="right" alt="A phone: someone reads Psalm 121, writes a name and answers three questions. The first answer is wrong, so the page shows the verse. Then the name appears on the pastor’s page."></a>

A pastor asks his church to read the Bible every day, and wants to know who really has. This was made for him. He sends one link to the church’s WhatsApp group. Each person reads the day’s passage and answers three short questions about it, and his private page fills up with names.

## See it on a phone and a laptop

Both videos were made with **[Showrun](https://github.com/1mos-droid/showrun)**, from the live demo. Every name in them is made up. Click a video to open it full size.

### The church, on a phone

**Read.** One link opens today’s passage. There is no password, and nothing to download from an app store.

**Say who you are.** A name is all it asks for, and only the first time.

**Answer.** Three short questions. A wrong answer shows the verse, and they try again.

That’s all they have to do. The pastor sees it straight away.

**Come back tomorrow.** The app asks to be put on their phone screen, and one tap does it. From then on it opens from its own icon like any other app, without going through the browser.

<br clear="right">

### The pastor, on a laptop

His page shows who has read and who hasn’t yet, and which questions people found hard. One button writes a reminder for WhatsApp. The next readings are already chosen, and he can change any of them to another passage with his own questions. His page asks for its own icon on his phone too.

<a href="https://have-you-read.vercel.app/videos/laptop.mp4"><img src="public/videos/laptop.gif" width="100%" alt="A laptop: the pastor’s page lists who has read and who hasn’t. The pastor opens a coming day, changes it to Psalm 23 and writes a question for it."></a>

## The pages

| Page | Who it’s for |
|---|---|
| `/` | The church. Read today’s passage, answer, done. |
| `/pastor#…` | The pastor. The part after `#` is the key, so this link is private. |
| `/start` | Used once, to make the pastor’s page. |
| [`/demo`](https://have-you-read.vercel.app/demo) | Anyone. The same app with made-up names, kept in the visitor’s own browser. |

## Put it online

1. In Vercel, import this repository as a new project and deploy it. The settings are already in `vercel.json`.
2. In the project’s **Storage** tab, add **Upstash** for Redis (the free plan is enough) and connect it. The one called just “Redis” won’t work, because the app talks to its database over HTTPS.
3. Redeploy, so the app can see the database.
4. Open `/start`, write what the church calls its pastor, and send the pastor the private link.

## Good to know

- **Readings.** Psalm 121 on 31 December 2026, then the Gospel of Mark through January 2027, one part a day. The pastor can change any coming day, and chooses the readings after that.
- **On the phone screen.** The app is a PWA, and it asks to be installed by itself. On Android, one tap on “Install” opens the phone’s own question. Apple lets no page do that, so an iPhone shows the steps once the person has finished, and the new icon asks for their name once more. “Not now” is kept for a week. Without a connection the app still opens and says so. Answers given then are kept on the phone, and sent when it’s back.
- **What is kept.** Each person’s name, the day they joined, and when and how they answered. No phone numbers or email addresses.
- **A lost private link.** Only a scrambled copy of the key is stored, so it can’t be looked up. In the database’s console run `DEL hyr:church`, then open `/start` again. The names and answers stay.
- **Trust.** Anyone with the church’s link can write any name, and someone who reads the page’s code can find the answers. It is made for people who know each other.

## Work on it

There is nothing to install. `npm test` needs Node 22 and `redis-server`, and `npm run dev` runs the whole app at http://localhost:4321 with a temporary database.

| Path | What it does |
|---|---|
| `public/js/church.js` | The rules: joining, answering, the pastor’s list, changing a reading. Runs on the server, and in the browser for the demo |
| `public/js/plan.js` | The readings and their questions |
| `public/js/read.js`, `pastor.js`, `start.js`, `demo.js` | One file for each page |
| `public/js/install.js`, `public/sw.js`, `public/*.webmanifest`, `public/icons/` | The icon on the phone screen, and opening without a connection |
| `public/bible/` | The World English Bible, one file per chapter, made by `tools/make-bible.mjs` |
| `api/`, `lib/` | The server: five small functions and the database connection |
| `public/videos/` | The two videos |

## Words and pictures

The Bible text is the World English Bible, which is [in the public domain](https://ebible.org/web/copyright.htm). The NKJV is under copyright, so the app links to it instead of copying it. The fonts are Besley and Atkinson Hyperlegible (SIL Open Font License, in `public/fonts/`). The wood is drawn by code, and the videos were made with [Showrun](https://github.com/1mos-droid/showrun).

<br>

<div align="center">
<sub>Made with Claude for Challenge 3, <i>Built for One</i>, Claude Builders Club.</sub>
</div>
