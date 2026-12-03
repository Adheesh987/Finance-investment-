# Invest Desk

**Private site: link shared by the owner only. Not listed in search engines.**

A free, self-updating stock research desk with verdicts, analysis and a paper-trading simulator, covering:

- **US**: S&P 500, Nasdaq 100, Dow 30 and popular names
- **Singapore**: STI 30 and popular SGX names
- **Japan**: Nikkei 225
- **Hong Kong**: Hang Seng
- **China**: SSE 50 and Shenzhen leaders
- **Other assets**: world indices, bond yields, FX, 20 commodities, crypto and ETFs

## What you get

- **Today**: an analyst note, your moves for the day, what's moving and what to do, most traded, top picks by market, strategy shelves (value, momentum, quality, blue chip, dividend, magic formula, Piotroski) and what to avoid.
- **Every stock**: a verdict (Strong Buy to Strong Sell) with confidence, then:
  - a candlestick chart
  - reasons for and against
  - comparison with its index and peers
  - risk and money flow
  - earnings reports (beat or miss), how it makes money, valuation and a financial health check
  - news
- **Sectors & industries**: a heatmap and pie chart per market, with returns, breadth, valuations and Buy/Sell counts. Drill down from sector to industry to stocks.
- **Compare**: up to 4 stocks side by side, with a verdict on which wins.
- **Simulator**: US$1M of paper money with one-tap idea orders and an autopilot that buys and sells for you.
- **News**: CNBC, MarketWatch, Yahoo Finance, Business Times, Straits Times, CNA, Nikkei Asia, SCMP, the Fed and more, tagged by company and topic.

## How it stays fresh (free)

A GitHub Action runs at 05:40 SGT (after the US close) and 17:40 SGT (after the Asian closes) on weekdays, plus Saturday morning. It downloads prices, fundamentals, earnings and news, rescores everything and publishes to GitHub Pages. GitHub Actions and Pages are free for public repositories, and no API keys are needed.

## How the verdicts are made

| Part | Weight |
|---|---|
| Fundamentals: value, quality (incl. Piotroski F-score), growth, ranked within sector | 45% |
| Machine-learning price models predicting 3-month relative returns, validated walk-forward on survivorship-bias-free S&P 500 history since 2005 and retrained weekly | 25% |
| Analyst consensus and target upside | 15% |
| Stability (lower volatility) | 15% |

## Run it yourself

```bash
pip install -r requirements.txt
python scripts/build.py           # writes site/data/
cd site && python -m http.server  # open http://localhost:8000
```

Educational tool. Not financial advice.

## Accounts (optional, free)

People can sign up with a username, email and password to keep their own favourites, simulator portfolio and investor profile, synced across devices.

- Passwords are handled by Supabase Auth (hashed with bcrypt). This site never sees or stores them.
- Each person's data sits in one database row that only they can read or change (row-level security, see `supabase/setup.sql`).
- Email confirmation, password reset and rate limiting on login attempts come from Supabase.
- The page runs under a strict Content-Security-Policy and loads the login library from this repo, not a CDN.

Setup (about 5 minutes):
1. Create a free project at supabase.com.
2. SQL Editor → paste `supabase/setup.sql` → Run.
3. Authentication → URL Configuration → Site URL and Redirect URL: your GitHub Pages address.
4. Authentication → Providers → Email: keep "Confirm email" on; set minimum password length to 10.
5. Project Settings → API: copy the Project URL and the `anon` `public` key into `site/config.js`. Never use the `service_role` key.

Leave `site/config.js` blank and the site works as before, saving everything on the device.
