# StockScanner

Starter stock scanner focused on **multi-factor confluence** and **1:3 risk/reward** setups.

This is a decision-support prototype — not a trading bot. Indicators are logged so you can test them; nothing is assumed to have edge until history says so.

## Features

- Yahoo Finance intraday + daily bars
- Feature snapshots (trend, volume, VWAP, RSI/MACD, Bollinger, gaps, levels, candles, time-of-day, SPY/QQQ relative strength)
- Factor scorecard
- Proposed entry / stop / +1R / +2R / +3R
- Avoid flags (weak market, wide stop, lunch chop, low price, extension)
- Feature log at `data/basic_feature_log.json` for later outcome labeling (`+3R before −1R`)

## Setup

```bash
npm install
npm run dev
```

Open [http://localhost:3000/basic](http://localhost:3000/basic) or:

```bash
curl "http://localhost:3000/api/basic-scan?symbols=AAPL,NVDA,TSLA&limit=10"
```

## Design intent

Objective function: **P(+3R before −1R)** with positive expected value after costs. Out-of-sample validation should come before trusting any weight set.
