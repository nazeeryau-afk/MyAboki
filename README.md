# Naira Market Rates

Official market Naira rates from [ExchangeRate-API](https://www.exchangerate-api.com), shown in a card board with a converter. No API key is required.

```
public/index.html   the page (no build step)
api/rates.js        serverless function at /api/rates (fetches and caches the rates)
server.js           Node server for hosts that are not Vercel
vercel.json         tells Vercel to serve /public, plus the old-host redirect
.env.example        no secrets are required
```

## Deploy on Vercel

1. Put this folder in a GitHub repo, then import it at vercel.com/new. Or run `npx vercel` inside the folder.
2. Open `https://your-project.vercel.app/api/rates`. You should see JSON with a `rates` object and `"source": "ExchangeRate-API (official/market rates)"`. Then open the main URL.

## Run it on your computer

```
npx vercel dev
```

Open the address it prints (usually http://localhost:3000).

On a Node host that is not Vercel:

```
npm start
```

That serves `public/` and `/api/rates` on port 3000, or on `PORT` if it is set.

## How the rates are fetched

ExchangeRate-API's open endpoint updates once a day and needs no key.

- `/api/rates` reads `https://open.er-api.com/v6/latest/USD` and converts each listed currency to Naira: `rates.NGN / rates[code]`.
- Buy and sell are the same official rate. The site does not invent a spread.
- The function keeps the last response in memory for 6 hours, so most calls never reach ExchangeRate-API.
- Vercel's CDN also caches `/api/rates` for 3 hours, so page loads and the Refresh button mostly never reach the function either.
- If the source is down, the function keeps serving the last good rates for up to 48 hours. The page then shows a "Delayed" tag.

## Good to know

- These are official market rates.
- The converter uses the same rate in both directions.
- The API gives current rates only. The trend lines and change figures are built from the daily updates each visitor's browser has seen, so they start empty and fill in over time.
- Pages that show these rates include the required attribution: [Rates by ExchangeRate-API](https://www.exchangerate-api.com).
