# MyAboki Naira Rates

Live black market Naira rates from [Aboki Forex](https://abokiforex.app/api), shown in a card board with a converter.

```
public/index.html   the page (no build step)
api/rates.js        serverless function at /api/rates (holds your API key, caches the rates)
vercel.json         tells Vercel to serve /public
.env.example        the one variable you need
```

## Deploy on Vercel

1. Subscribe to the Aboki Forex rates API and copy your API key.
2. Put this folder in a GitHub repo, then import it at vercel.com/new. Or run `npx vercel` inside the folder.
3. In the Vercel project, open Settings, then Environment Variables, and add:
   - Name: `ABOKI_API_KEY`
   - Value: your key
   - Environments: Production and Preview
4. Redeploy so the variable takes effect.
5. Open `https://your-project.vercel.app/api/rates`. You should see JSON with a `rates` object. Then open the main URL.

## Run it on your computer

```
cp .env.example .env.local     # then put your key in .env.local
npx vercel dev
```

Open the address it prints (usually http://localhost:3000).

On a Node host that is not Vercel:

```
ABOKI_API_KEY=your-key npm start
```

That serves `public/` and `/api/rates` on port 3000, or on `PORT` if it is set. Without a key, `/api/rates` returns labeled sample rates so the page still loads.

## How the quota is protected

Aboki updates once an hour and allows 100 requests a day per key.

- The function keeps the last response in memory for 55 minutes, so most calls never reach Aboki.
- Vercel's CDN also caches `/api/rates` for 15 minutes, so page loads and the Refresh button mostly never reach the function either.
- If Aboki is down or you run out of quota, the function keeps serving the last good rates for up to 24 hours. The page then shows a "Delayed" tag.

Expect roughly 24 to 60 upstream calls a day, even with many visitors.

## Good to know

- Buy is what dealers pay you for foreign cash. Sell is what dealers charge you. The converter follows this: foreign to Naira uses Buy, Naira to foreign uses Sell.
- The API gives current rates only. The trend lines and change figures are built from the hourly updates each visitor's browser has seen, so they start empty and fill in over time.
- Never put the API key in `index.html`. Anyone could read it. If it ever leaks, ask Aboki for a new one and update the Vercel variable.
