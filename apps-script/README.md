# BG Futsal Gameweek Recap Generator (Google Sheets Apps Script)

This script lives inside `BGFutsal.com Database` and generates punchy, broadcast-style Matchday Recaps on demand after you finish entering weekend scores.

## 5-Minute Setup

1. Open **BGFutsal.com Database** in Google Sheets.
2. Go to **Extensions -> Apps Script**.
3. Delete any placeholder code in `Code.gs` and paste the full contents of [gw-recap.gs](./gw-recap.gs).
4. Click **Save** (Cmd/Ctrl + S), then refresh the Google Sheet tab.
5. A new **BG Futsal** menu appears at the top of the sheet.
6. Get a free Gemini API key from [Google AI Studio](https://aistudio.google.com/apikey), then click **BG Futsal -> Set Gemini API Key...** and paste it in (stored securely in Script Properties, never in sheet cells).

## Weekly Workflow

1. Enter the weekend's final scores in the `Matches` tab as usual.
2. Click **BG Futsal -> Generate GW Recap (Latest Completed)** (or **Choose Season & GW...** for any specific week).
3. The script computes the Matchday Dossier across all tabs and adds a draft row to the **`News_Drafts`** tab (invisible to the live site).
4. Review and edit the draft row in `News_Drafts` (tweak headlines, highlight the stories fans care about most, or drop in a `image_url`).
5. Select that row and click **BG Futsal -> Publish Selected Draft to News**. It copies the row into `News` with the next `n-XX` ID and goes live on BGFutsal.com on the next sync.

## What the Matchday Dossier Computes Before Calling Gemini
- **Standings Movement:** Before vs. after table ranks per division, biggest riser, and clubs moving into or out of the Top-8 playoff line.
- **Rolling Elo Upsets:** Exact same Elo formula as `src/utils/elo.ts` (1500 base, K=32, 35% offseason regression, capped +/-5 GD multiplier) to flag underdog wins with pre-match win odds.
- **Matchday Storylines:** Active 3+ match win/unbeaten streaks, clean sheets, 1-goal thrillers, highest-scoring shootout, and renewed all-time rivalries (4+ meetings).
- **Next Week Preview:** Top marquee matchup from `GW + 1` by highest combined Elo.
- **Formatting Guardrails:** Plain text only (matches `StoryModal.tsx`), short paragraphs + `• ` bullets, and zero em dashes.
