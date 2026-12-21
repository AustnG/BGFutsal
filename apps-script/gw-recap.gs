/**
 * BG Futsal - Gameweek Broadcast Recap Generator
 *
 * Paste into: BGFutsal.com Database -> Extensions -> Apps Script
 *
 * Features:
 * - On-demand menu workflow: enter weekend scores, click Generate GW Recap, review/edit in
 *   `News_Drafts`, then click Publish Selected Draft to News when ready.
 * - Computes a full cross-tab Matchday Dossier (standings movement, rolling Elo upsets,
 *   active streaks, clean sheets, 1-goal thrillers, all-time rivalries, and next-week preview).
 * - Calls Gemini (gemini-3.5-flash-lite) to write a punchy broadcast-style recap with short
 *   paragraphs and bullet-point highlights (plain text, zero em dashes).
 */

const GEMINI_MODEL = 'gemini-3.5-flash-lite';
const BASE_ELO = 1500;
const ELO_K = 32;
const SEASON_MEAN_REGRESSION = 0.35;
const DRAFTS_SHEET_NAME = 'News_Drafts';

function onOpen() {
  SpreadsheetApp.getUi()
    .createMenu('BG Futsal')
    .addItem('Generate GW Recap (Latest Completed)', 'generateLatestGameweekRecap')
    .addItem('Generate GW Recap (Choose Season & GW)...', 'promptGameweekRecap')
    .addSeparator()
    .addItem('Publish Selected Draft to News', 'publishSelectedDraftToNews')
    .addSeparator()
    .addItem('Set Gemini API Key...', 'promptSetGeminiApiKey')
    .addToUi();
}

/* ============================================================================
 * MENU ACTIONS
 * ========================================================================== */

function promptSetGeminiApiKey() {
  const ui = SpreadsheetApp.getUi();
  const res = ui.prompt(
    'Set Gemini API Key',
    'Paste your Google AI Studio Gemini API key (saved securely in Script Properties, never in sheet cells):',
    ui.ButtonSet.OK_CANCEL
  );
  if (res.getSelectedButton() !== ui.Button.OK) return;
  const key = (res.getResponseText() || '').trim();
  if (!key) {
    ui.alert('No API key entered.');
    return;
  }
  PropertiesService.getScriptProperties().setProperty('GEMINI_API_KEY', key);
  ui.alert('Gemini API key saved.');
}

function generateLatestGameweekRecap() {
  const ui = SpreadsheetApp.getUi();
  const db = loadLeagueDatabase_();
  const currentSeason = getCurrentSeason_(db.seasons);
  if (!currentSeason) {
    ui.alert('Could not find an active/current season in the Seasons tab.');
    return;
  }
  const latestGw = findLatestCompletedGameweek_(db.matches, currentSeason.season_id);
  if (!latestGw) {
    ui.alert('No completed regular-season gameweeks found for ' + currentSeason.name + '.');
    return;
  }
  const result = runRecapPipeline_(db, currentSeason, latestGw);
  ui.alert(
    'Draft Created in ' + DRAFTS_SHEET_NAME,
    'Season: ' + currentSeason.name + ' | GW ' + latestGw + '\nTitle: ' + result.title +
      '\n\nReview and edit row ' + result.rowIndex + ' in ' + DRAFTS_SHEET_NAME +
      ', then select that row and click BG Futsal -> Publish Selected Draft to News.',
    ui.ButtonSet.OK
  );
}

function promptGameweekRecap() {
  const ui = SpreadsheetApp.getUi();
  const db = loadLeagueDatabase_();
  const currentSeason = getCurrentSeason_(db.seasons);
  const defaultSeasonId = currentSeason ? currentSeason.season_id : '';

  const sPrompt = ui.prompt(
    'Choose Season ID',
    'Enter season_id (leave blank for ' + defaultSeasonId + '):',
    ui.ButtonSet.OK_CANCEL
  );
  if (sPrompt.getSelectedButton() !== ui.Button.OK) return;
  const seasonId = (sPrompt.getResponseText() || '').trim() || defaultSeasonId;
  const season = db.seasons.find(function (s) { return s.season_id === seasonId; });
  if (!season) {
    ui.alert('Season ID not found: ' + seasonId);
    return;
  }

  const gwPrompt = ui.prompt(
    'Choose Gameweek',
    'Enter regular-season Gameweek number for ' + season.name + ' (e.g. 1, 2, 3):',
    ui.ButtonSet.OK_CANCEL
  );
  if (gwPrompt.getSelectedButton() !== ui.Button.OK) return;
  const gw = parseInt((gwPrompt.getResponseText() || '').trim(), 10);
  if (isNaN(gw) || gw <= 0) {
    ui.alert('Please enter a valid positive Gameweek number.');
    return;
  }

  const result = runRecapPipeline_(db, season, gw);
  ui.alert(
    'Draft Created in ' + DRAFTS_SHEET_NAME,
    'Season: ' + season.name + ' | GW ' + gw + '\nTitle: ' + result.title +
      '\n\nReview and edit row ' + result.rowIndex + ' in ' + DRAFTS_SHEET_NAME + '.',
    ui.ButtonSet.OK
  );
}

/**
 * Copies the currently selected row from News_Drafts into the live News tab.
 */
function publishSelectedDraftToNews() {
  const ui = SpreadsheetApp.getUi();
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const activeSheet = ss.getActiveSheet();

  if (activeSheet.getName() !== DRAFTS_SHEET_NAME) {
    ui.alert('Please switch to the "' + DRAFTS_SHEET_NAME + '" tab and select the draft row you want to publish.');
    return;
  }

  const rowIdx = activeSheet.getActiveRange().getRow();
  if (rowIdx <= 1) {
    ui.alert('Select a draft row below the header row.');
    return;
  }

  const draftHeaders = activeSheet.getRange(1, 1, 1, activeSheet.getLastColumn()).getValues()[0];
  const draftRow = activeSheet.getRange(rowIdx, 1, 1, activeSheet.getLastColumn()).getValues()[0];
  const draft = rowToObject_(draftHeaders, draftRow);

  if (!draft.title) {
    ui.alert('Selected row has no title.');
    return;
  }
  if (String(draft.draft_status || '').toUpperCase() === 'PUBLISHED') {
    const confirm = ui.alert(
      'Already Published',
      'This draft is already marked PUBLISHED. Publish another copy to News anyway?',
      ui.ButtonSet.YES_NO
    );
    if (confirm !== ui.Button.YES) return;
  }

  const newsSheet = ss.getSheetByName('News');
  if (!newsSheet) {
    ui.alert('Could not find the "News" tab.');
    return;
  }

  const nextId = getNextNewsId_(newsSheet);
  const newsHeaders = newsSheet.getRange(1, 1, 1, newsSheet.getLastColumn()).getValues()[0];
  const outRow = newsHeaders.map(function (h) {
    const key = String(h || '').trim().toLowerCase();
    if (key === 'news_id') return nextId;
    if (key === 'date') return draft.date || Utilities.formatDate(new Date(), Session.getScriptTimeZone(), 'yyyy-MM-dd');
    if (key === 'title') return stripEmDashes_(draft.title);
    if (key === 'category') return draft.category || 'Matchday Recap';
    if (key === 'pinned') return String(draft.pinned || 'FALSE').toUpperCase() === 'TRUE' ? 'TRUE' : 'FALSE';
    if (key === 'author') return draft.author || 'League Office';
    if (key === 'summary') return stripEmDashes_(draft.summary || '');
    if (key === 'content') return stripEmDashes_(draft.content || '');
    if (key === 'cta_url') return draft.cta_url || 'https://www.bgfutsal.com/#/seasons';
    if (key === 'image_url') return draft.image_url || '';
    return '';
  });

  newsSheet.appendRow(outRow);

  // Mark draft row as PUBLISHED
  const statusColIdx = draftHeaders.indexOf('draft_status') + 1;
  if (statusColIdx > 0) {
    activeSheet.getRange(rowIdx, statusColIdx).setValue('PUBLISHED (' + nextId + ')');
  }

  ui.alert('Published to News as ' + nextId + '!\nThe live site will pick it up on next sync.');
}

/* ============================================================================
 * CORE PIPELINE: MATCHDAY DOSSIER -> GEMINI -> NEWS_DRAFTS
 * ========================================================================== */

function runRecapPipeline_(db, season, gw) {
  const dossier = buildMatchdayDossier_(db, season, gw);
  if (dossier.totalMatches === 0) {
    throw new Error('No final regular-season matches found for ' + season.name + ' GW ' + gw);
  }

  const article = callGeminiRecapWriter_(dossier);
  const sheet = ensureDraftsSheet_();
  const todayStr = dossier.matchDate || Utilities.formatDate(new Date(), Session.getScriptTimeZone(), 'yyyy-MM-dd');
  const nowStamp = Utilities.formatDate(new Date(), Session.getScriptTimeZone(), 'yyyy-MM-dd HH:mm');

  const rowValues = [
    'DRAFT',
    season.season_id,
    gw,
    todayStr,
    stripEmDashes_(article.title),
    'Matchday Recap',
    'FALSE',
    'League Office',
    stripEmDashes_(article.summary),
    stripEmDashes_(article.content),
    'https://www.bgfutsal.com/#/seasons',
    '',
    nowStamp,
    dossier.metaSummary,
  ];

  sheet.appendRow(rowValues);
  const rowIndex = sheet.getLastRow();
  sheet.getRange(rowIndex, 1, 1, rowValues.length).setVerticalAlignment('top').setWrap(true);

  return {
    rowIndex: rowIndex,
    title: stripEmDashes_(article.title),
    summary: stripEmDashes_(article.summary),
  };
}

function callGeminiRecapWriter_(dossier) {
  const apiKey = PropertiesService.getScriptProperties().getProperty('GEMINI_API_KEY');
  if (!apiKey) {
    throw new Error('Missing GEMINI_API_KEY. Run BG Futsal -> Set Gemini API Key first.');
  }

  const systemInstruction = [
    'You are the lead broadcast recap writer for BG Futsal (Bowling Green Futsal League).',
    'Write an energetic, punchy weekly Matchday Recap in a broadcast desk style.',
    'STRICT FORMATTING RULES:',
    '1. Return valid JSON with exactly three string keys: "title", "summary", "content".',
    '2. NEVER use em dashes (U+2014) anywhere. Use hyphens, commas, or periods instead.',
    '3. Output PLAIN TEXT ONLY inside "content" (no markdown **bold**, no # headings, no backticks).',
    '4. Structure "content" with:',
    '   - One short, punchy 2-sentence opening paragraph capturing the biggest headline of the weekend.',
    '   - Short ALL-CAPS section headers separated by blank lines (e.g. DIVISION A HIGHLIGHTS, DIVISION B HIGHLIGHTS, MATCHDAY NUMBERS, NEXT WEEK TO WATCH).',
    '   - Concise bullet points starting with "• " under each section.',
    '   - Keep total content around 220-320 words so it reads fast on mobile.',
    '5. "summary" must be 1-2 crisp sentences (max 210 characters) for the news card preview.',
    '6. "title" must be punchy and specific (max 72 characters), mentioning the Gameweek number.',
    '7. ONLY use facts, scores, standings, streaks, Elo upsets, and rivalries from the provided JSON dossier. Never invent player names or unverified stats.',
  ].join('\n');

  const userPrompt =
    'Write the broadcast Matchday Recap from this verified Matchday Dossier JSON:\n\n' +
    JSON.stringify(dossier, null, 2);

  const url =
    'https://generativelanguage.googleapis.com/v1beta/models/' +
    GEMINI_MODEL +
    ':generateContent?key=' +
    encodeURIComponent(apiKey);

  const payload = {
    system_instruction: { parts: [{ text: systemInstruction }] },
    contents: [{ role: 'user', parts: [{ text: userPrompt }] }],
    generationConfig: {
      temperature: 0.55,
      responseMimeType: 'application/json',
      responseSchema: {
        type: 'OBJECT',
        properties: {
          title: { type: 'STRING' },
          summary: { type: 'STRING' },
          content: { type: 'STRING' },
        },
        required: ['title', 'summary', 'content'],
      },
    },
  };

  const resp = UrlFetchApp.fetch(url, {
    method: 'post',
    contentType: 'application/json',
    payload: JSON.stringify(payload),
    muteHttpExceptions: true,
  });

  const code = resp.getResponseCode();
  const body = resp.getContentText();
  if (code < 200 || code >= 300) {
    throw new Error('Gemini API error (' + code + '): ' + body.slice(0, 400));
  }

  const parsed = JSON.parse(body);
  const text =
    parsed &&
    parsed.candidates &&
    parsed.candidates[0] &&
    parsed.candidates[0].content &&
    parsed.candidates[0].content.parts &&
    parsed.candidates[0].content.parts[0] &&
    parsed.candidates[0].content.parts[0].text;

  if (!text) {
    throw new Error('Gemini returned an empty response.');
  }

  return JSON.parse(text);
}

/* ============================================================================
 * MATCHDAY DOSSIER BUILDER (STANDINGS + ELO + STREAKS + RIVALRIES + PREVIEW)
 * ========================================================================== */

function buildMatchdayDossier_(db, season, targetGw) {
  const teamIndex = buildTeamIndex_(db.teams);
  const eloResult = computeRollingElo_(db, teamIndex);
  const seasonDivs = db.divisions
    .filter(function (d) { return d.season_id === season.season_id; })
    .sort(function (a, b) { return (a.tier || 2) - (b.tier || 2); });

  const gwMatches = db.matches
    .filter(function (m) {
      return (
        m.season_id === season.season_id &&
        m.stage === 'regular' &&
        m.gameweek === targetGw &&
        m.status === 'final' &&
        m.home_score !== null &&
        m.away_score !== null
      );
    })
    .sort(compareMatchesChronological_);

  let totalGoals = 0;
  let oneGoalThrillers = [];
  let cleanSheets = [];
  let highestScoring = null;
  let biggestMargin = null;
  let latestDate = '';

  gwMatches.forEach(function (m) {
    const hs = m.home_score;
    const as = m.away_score;
    const combined = hs + as;
    const margin = Math.abs(hs - as);
    totalGoals += combined;
    if (m.date && m.date > latestDate) latestDate = m.date;

    const label = m.home_team + ' ' + hs + '-' + as + ' ' + m.away_team;
    if (margin === 1) oneGoalThrillers.push(label);
    if (as === 0 && m.forfeit === 'none') cleanSheets.push(m.home_team + ' (' + hs + '-0 vs ' + m.away_team + ')');
    if (hs === 0 && m.forfeit === 'none') cleanSheets.push(m.away_team + ' (' + as + '-0 vs ' + m.home_team + ')');
    if (!highestScoring || combined > highestScoring.goals) {
      highestScoring = { match: label, goals: combined };
    }
    if (!biggestMargin || margin > biggestMargin.margin) {
      biggestMargin = { match: label, margin: margin };
    }
  });

  // Division-by-division results, standings before vs. after, and playoff-line movement
  const divisionsSummary = seasonDivs.map(function (div) {
    const divGwMatches = gwMatches.filter(function (m) { return m.division_id === div.division_id; });
    const beforeTable = computeStandingsUpToGw_(db, teamIndex, div, targetGw - 1);
    const afterTable = computeStandingsUpToGw_(db, teamIndex, div, targetGw);

    const beforeRankMap = {};
    beforeTable.forEach(function (r) { beforeRankMap[r.key] = r.rank; });

    const movers = afterTable
      .map(function (r) {
        const prev = beforeRankMap[r.key] || r.rank;
        return {
          team: r.teamName,
          rank: r.rank,
          prevRank: prev,
          delta: prev - r.rank, // positive = climbed
          points: r.points,
          record: r.wins + '-' + r.draws + '-' + r.losses,
          gd: r.gd,
        };
      });

    const biggestRiser = movers
      .filter(function (x) { return x.delta > 0; })
      .sort(function (a, b) { return b.delta - a.delta || a.rank - b.rank; })[0] || null;

    const playoffSpots = div.playoff_spots || 8;
    const movedIntoPlayoffs =
      targetGw > 1
        ? movers
            .filter(function (x) { return x.rank <= playoffSpots && x.prevRank > playoffSpots; })
            .map(function (x) { return x.team + ' (#' + x.prevRank + ' -> #' + x.rank + ')'; })
        : [];
    const droppedOutOfPlayoffs =
      targetGw > 1
        ? movers
            .filter(function (x) { return x.rank > playoffSpots && x.prevRank <= playoffSpots; })
            .map(function (x) { return x.team + ' (#' + x.prevRank + ' -> #' + x.rank + ')'; })
        : [];

    // Next week marquee scheduled matchup in this division
    const nextWeekScheduled = db.matches.filter(function (m) {
      return (
        m.season_id === season.season_id &&
        m.division_id === div.division_id &&
        m.stage === 'regular' &&
        m.gameweek === targetGw + 1 &&
        m.status === 'scheduled'
      );
    });
    const marqueeNext = nextWeekScheduled
      .map(function (m) {
        const hk = canonicalKey_(teamIndex, m.home_team).key;
        const ak = canonicalKey_(teamIndex, m.away_team).key;
        const hElo = Math.round(eloResult.currentElo[hk] || BASE_ELO);
        const aElo = Math.round(eloResult.currentElo[ak] || BASE_ELO);
        return {
          matchup: m.home_team + ' vs ' + m.away_team,
          date: m.date,
          time: m.time,
          combinedElo: hElo + aElo,
          eloGap: Math.abs(hElo - aElo),
        };
      })
      .sort(function (a, b) { return b.combinedElo - a.combinedElo; })[0] || null;

    return {
      division: div.name,
      playoffSpots: playoffSpots,
      results: divGwMatches.map(function (m) {
        return {
          scoreline: m.home_team + ' ' + m.home_score + '-' + m.away_score + ' ' + m.away_team,
          forfeit: m.forfeit !== 'none' ? m.forfeit : undefined,
        };
      }),
      topStandings: afterTable.slice(0, 4).map(function (r) {
        return '#' + r.rank + ' ' + r.teamName + ' (' + r.wins + '-' + r.draws + '-' + r.losses + ', ' + r.points + ' pts, GD ' + (r.gd >= 0 ? '+' + r.gd : r.gd) + ')';
      }),
      biggestRiser: biggestRiser
        ? biggestRiser.team + ' (#' + biggestRiser.prevRank + ' -> #' + biggestRiser.rank + ', ' + biggestRiser.record + ')'
        : null,
      movedIntoPlayoffs: movedIntoPlayoffs,
      droppedOutOfPlayoffs: droppedOutOfPlayoffs,
      nextWeekMarquee: marqueeNext ? marqueeNext.matchup + (marqueeNext.date ? ' (' + marqueeNext.date + ')' : '') : null,
    };
  });

  // Elo upsets specifically in this GW
  const gwUpsets = eloResult.allUpsets
    .filter(function (u) { return u.seasonId === season.season_id && u.gameweek === targetGw; })
    .slice(0, 3)
    .map(function (u) {
      return u.winnerName + ' def. ' + u.loserName + ' ' + u.score + ' (' + u.divisionName + ', ' + u.winProbPct + '% pre-match odds, -' + u.eloGap + ' Elo underdog)';
    });

  // Active win/unbeaten streaks (>= 3) as of this GW
  const activeStreaks = computeActiveStreaksUpToGw_(db, teamIndex, season.season_id, targetGw);

  // Historic rivalries renewed in this GW (4+ all-time meetings)
  const rivalriesRenewed = computeRenewedRivalries_(db, teamIndex, gwMatches);

  const avgGpg = gwMatches.length > 0 ? (totalGoals / gwMatches.length).toFixed(1) : '0.0';
  return {
    season: season.name,
    gameweek: targetGw,
    matchDate: latestDate,
    totalMatches: gwMatches.length,
    totalGoals: totalGoals,
    goalsPerMatch: Number(avgGpg),
    highestScoringMatch: highestScoring,
    biggestMarginMatch: biggestMargin,
    oneGoalThrillers: oneGoalThrillers,
    cleanSheets: cleanSheets,
    eloUpsetsOfTheWeek: gwUpsets,
    activeStreaks: activeStreaks,
    rivalriesRenewed: rivalriesRenewed,
    divisions: divisionsSummary,
    metaSummary:
      gwMatches.length + ' matches, ' + totalGoals + ' goals (' + avgGpg + '/gm), ' +
      gwUpsets.length + ' Elo upset(s), ' + oneGoalThrillers.length + ' one-goal thriller(s)',
  };
}

/* ============================================================================
 * DATA LOADING, STANDINGS, STREAKS, RIVALRIES & ROLLING ELO
 * ========================================================================== */

function loadLeagueDatabase_() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const seasons = readTabObjects_(ss.getSheetByName('Seasons')).map(function (r) {
    return {
      season_id: String(r.season_id || '').trim(),
      name: String(r.name || '').trim(),
      status: String(r.status || '').trim().toLowerCase(),
      is_current: String(r.is_current || '').trim().toUpperCase() === 'TRUE',
    };
  }).filter(function (s) { return s.season_id; });

  const divisions = readTabObjects_(ss.getSheetByName('Divisions')).map(function (r) {
    return {
      division_id: String(r.division_id || '').trim(),
      season_id: String(r.season_id || '').trim(),
      name: String(r.name || '').trim(),
      tier: parseInt(r.tier, 10) || 2,
      playoff_spots: parseInt(r.playoff_spots, 10) || 8,
    };
  }).filter(function (d) { return d.division_id; });

  const teams = readTabObjects_(ss.getSheetByName('Teams')).map(function (r) {
    return {
      team_id: String(r.team_id || '').trim(),
      name: String(r.name || '').trim(),
      former_names: String(r.former_names || '')
        .split(/[|;,]/)
        .map(function (s) { return s.trim(); })
        .filter(Boolean),
    };
  }).filter(function (t) { return t.team_id || t.name; });

  const seasonTeams = readTabObjects_(ss.getSheetByName('Season_Teams')).map(function (r) {
    return {
      season_id: String(r.season_id || '').trim(),
      division_id: String(r.division_id || '').trim(),
      team_id: String(r.team_id || '').trim(),
      team_name: String(r.team_name || '').trim(),
      points_adjustment: parseInt(r.points_adjustment, 10) || 0,
    };
  });

  const matches = readTabObjects_(ss.getSheetByName('Matches')).map(function (r) {
    const stage = String(r.stage || 'regular').trim().toLowerCase() === 'playoff' ? 'playoff' : 'regular';
    const roundStr = String(r.round || '').trim();
    const hs = r.home_score === '' || r.home_score === null ? null : parseInt(r.home_score, 10);
    const as = r.away_score === '' || r.away_score === null ? null : parseInt(r.away_score, 10);
    return {
      match_id: String(r.match_id || '').trim(),
      season_id: String(r.season_id || '').trim(),
      division_id: String(r.division_id || '').trim(),
      stage: stage,
      gameweek: stage === 'regular' ? (parseInt(roundStr, 10) || 0) : 0,
      date: formatCellDate_(r.date),
      time: String(r.time || '').trim(),
      home_team: String(r.home_team || '').trim(),
      away_team: String(r.away_team || '').trim(),
      home_score: isNaN(hs) ? null : hs,
      away_score: isNaN(as) ? null : as,
      status: String(r.status || 'scheduled').trim().toLowerCase(),
      forfeit: String(r.forfeit || 'none').trim().toLowerCase(),
    };
  }).filter(function (m) { return m.match_id; });

  return { seasons: seasons, divisions: divisions, teams: teams, seasonTeams: seasonTeams, matches: matches };
}

function buildTeamIndex_(teams) {
  const byId = {};
  const byNorm = {};
  teams.forEach(function (t) {
    if (t.team_id) byId[t.team_id] = t.name;
    if (t.name) byNorm[normalizeName_(t.name)] = t.team_id || normalizeName_(t.name);
    t.former_names.forEach(function (fn) {
      byNorm[normalizeName_(fn)] = t.team_id || normalizeName_(t.name);
    });
  });
  return { byId: byId, byNorm: byNorm };
}

function canonicalKey_(teamIndex, rawName) {
  const norm = normalizeName_(rawName);
  const key = teamIndex.byNorm[norm] || norm;
  const name = teamIndex.byId[key] || rawName;
  return { key: key, name: name };
}

function computeStandingsUpToGw_(db, teamIndex, div, maxGw) {
  const map = {};
  const ensure = function (rawName, ptsAdj) {
    const c = canonicalKey_(teamIndex, rawName);
    if (!map[c.key]) {
      map[c.key] = {
        key: c.key,
        teamName: c.name,
        gp: 0,
        wins: 0,
        draws: 0,
        losses: 0,
        gf: 0,
        ga: 0,
        gd: 0,
        points: ptsAdj || 0,
      };
    }
    return map[c.key];
  };

  db.seasonTeams
    .filter(function (st) { return st.division_id === div.division_id; })
    .forEach(function (st) { ensure(st.team_name, st.points_adjustment); });

  db.matches
    .filter(function (m) {
      return (
        m.division_id === div.division_id &&
        m.stage === 'regular' &&
        m.gameweek > 0 &&
        m.gameweek <= maxGw &&
        m.status === 'final' &&
        m.home_score !== null &&
        m.away_score !== null
      );
    })
    .forEach(function (m) {
      const h = ensure(m.home_team, 0);
      const a = ensure(m.away_team, 0);
      h.gp += 1;
      a.gp += 1;
      h.gf += m.home_score;
      h.ga += m.away_score;
      a.gf += m.away_score;
      a.ga += m.home_score;
      if (m.home_score > m.away_score) {
        h.wins += 1;
        h.points += 3;
        a.losses += 1;
      } else if (m.away_score > m.home_score) {
        a.wins += 1;
        a.points += 3;
        h.losses += 1;
      } else {
        h.draws += 1;
        a.draws += 1;
        h.points += 1;
        a.points += 1;
      }
    });

  const rows = Object.keys(map).map(function (k) {
    const r = map[k];
    r.gd = r.gf - r.ga;
    return r;
  });

  rows.sort(function (a, b) {
    if (b.points !== a.points) return b.points - a.points;
    if (b.gd !== a.gd) return b.gd - a.gd;
    if (b.gf !== a.gf) return b.gf - a.gf;
    return a.teamName.localeCompare(b.teamName);
  });

  rows.forEach(function (r, idx) { r.rank = idx + 1; });
  return rows;
}

function computeRollingElo_(db, teamIndex) {
  const currentElo = {};
  const allUpsets = [];
  const divNameById = {};
  db.divisions.forEach(function (d) { divNameById[d.division_id] = d.name; });

  db.seasons.forEach(function (season) {
    const sDivs = db.divisions.filter(function (d) { return d.season_id === season.season_id; });
    sDivs.forEach(function (div) {
      const regMatches = db.matches
        .filter(function (m) {
          return (
            m.division_id === div.division_id &&
            m.stage === 'regular' &&
            m.status === 'final' &&
            m.home_score !== null &&
            m.away_score !== null
          );
        })
        .sort(compareMatchesChronological_);

      const divKeys = {};
      db.seasonTeams
        .filter(function (st) { return st.division_id === div.division_id; })
        .forEach(function (st) { divKeys[canonicalKey_(teamIndex, st.team_name).key] = true; });
      regMatches.forEach(function (m) {
        divKeys[canonicalKey_(teamIndex, m.home_team).key] = true;
        divKeys[canonicalKey_(teamIndex, m.away_team).key] = true;
      });

      Object.keys(divKeys).forEach(function (key) {
        const prev = currentElo[key];
        currentElo[key] =
          prev !== undefined
            ? BASE_ELO + (1 - SEASON_MEAN_REGRESSION) * (prev - BASE_ELO)
            : BASE_ELO;
      });

      regMatches.forEach(function (m) {
        const hc = canonicalKey_(teamIndex, m.home_team);
        const ac = canonicalKey_(teamIndex, m.away_team);
        const hBefore = currentElo[hc.key] !== undefined ? currentElo[hc.key] : BASE_ELO;
        const aBefore = currentElo[ac.key] !== undefined ? currentElo[ac.key] : BASE_ELO;
        const hs = m.home_score;
        const as = m.away_score;
        const isForfeit = m.forfeit !== 'none';

        let delta = 0;
        if (!isForfeit) {
          const expH = 1 / (1 + Math.pow(10, (aBefore - hBefore) / 400));
          const actH = hs > as ? 1 : hs === as ? 0.5 : 0;
          const gdCap = Math.min(Math.abs(hs - as), 5);
          delta = ELO_K * (1 + 0.15 * gdCap) * (actH - expH);
        }

        currentElo[hc.key] = hBefore + delta;
        currentElo[ac.key] = aBefore - delta;

        if (!isForfeit && hs !== as) {
          const homeWon = hs > as;
          const winElo = homeWon ? hBefore : aBefore;
          const loseElo = homeWon ? aBefore : hBefore;
          if (loseElo - winElo >= 15) {
            const winProb = 1 / (1 + Math.pow(10, (loseElo - winElo) / 400));
            allUpsets.push({
              seasonId: season.season_id,
              divisionName: divNameById[div.division_id] || div.name,
              gameweek: m.gameweek,
              winnerName: homeWon ? hc.name : ac.name,
              loserName: homeWon ? ac.name : hc.name,
              score: homeWon ? hs + '-' + as : as + '-' + hs,
              eloGap: Math.round(loseElo - winElo),
              winProbPct: Math.round(winProb * 100),
            });
          }
        }
      });
    });
  });

  allUpsets.sort(function (a, b) { return b.eloGap - a.eloGap; });
  return { currentElo: currentElo, allUpsets: allUpsets };
}

function computeActiveStreaksUpToGw_(db, teamIndex, seasonId, maxGw) {
  const matches = db.matches
    .filter(function (m) {
      return (
        m.season_id === seasonId &&
        m.stage === 'regular' &&
        m.gameweek > 0 &&
        m.gameweek <= maxGw &&
        m.status === 'final' &&
        m.home_score !== null &&
        m.away_score !== null
      );
    })
    .sort(compareMatchesChronological_);

  const stats = {};
  const ensure = function (rawName) {
    const c = canonicalKey_(teamIndex, rawName);
    if (!stats[c.key]) stats[c.key] = { name: c.name, winStreak: 0, unbeaten: 0 };
    return stats[c.key];
  };

  matches.forEach(function (m) {
    const h = ensure(m.home_team);
    const a = ensure(m.away_team);
    if (m.home_score > m.away_score) {
      h.winStreak += 1;
      h.unbeaten += 1;
      a.winStreak = 0;
      a.unbeaten = 0;
    } else if (m.away_score > m.home_score) {
      a.winStreak += 1;
      a.unbeaten += 1;
      h.winStreak = 0;
      h.unbeaten = 0;
    } else {
      h.winStreak = 0;
      a.winStreak = 0;
      h.unbeaten += 1;
      a.unbeaten += 1;
    }
  });

  return Object.keys(stats)
    .map(function (k) { return stats[k]; })
    .filter(function (s) { return s.unbeaten >= 3; })
    .sort(function (a, b) { return b.winStreak - a.winStreak || b.unbeaten - a.unbeaten; })
    .slice(0, 4)
    .map(function (s) {
      return s.winStreak >= 3
        ? s.name + ' (' + s.winStreak + ' straight wins)'
        : s.name + ' (' + s.unbeaten + ' matches unbeaten)';
    });
}

function computeRenewedRivalries_(db, teamIndex, gwMatches) {
  const gwPairs = {};
  gwMatches.forEach(function (m) {
    const hc = canonicalKey_(teamIndex, m.home_team);
    const ac = canonicalKey_(teamIndex, m.away_team);
    const pairKey = hc.key < ac.key ? hc.key + '::' + ac.key : ac.key + '::' + hc.key;
    gwPairs[pairKey] = true;
  });

  const hist = {};
  db.matches
    .filter(function (m) {
      return m.status === 'final' && m.home_score !== null && m.away_score !== null;
    })
    .forEach(function (m) {
      const hc = canonicalKey_(teamIndex, m.home_team);
      const ac = canonicalKey_(teamIndex, m.away_team);
      const homeFirst = hc.key < ac.key;
      const pairKey = homeFirst ? hc.key + '::' + ac.key : ac.key + '::' + hc.key;
      if (!gwPairs[pairKey]) return;

      if (!hist[pairKey]) {
        hist[pairKey] = {
          aName: homeFirst ? hc.name : ac.name,
          bName: homeFirst ? ac.name : hc.name,
          meetings: 0,
          aWins: 0,
          bWins: 0,
          draws: 0,
        };
      }
      const h = hist[pairKey];
      h.meetings += 1;
      if (m.home_score === m.away_score) h.draws += 1;
      else if ((homeFirst && m.home_score > m.away_score) || (!homeFirst && m.away_score > m.home_score)) {
        h.aWins += 1;
      } else {
        h.bWins += 1;
      }
    });

  return Object.keys(hist)
    .map(function (k) { return hist[k]; })
    .filter(function (r) { return r.meetings >= 4; })
    .sort(function (a, b) { return b.meetings - a.meetings; })
    .slice(0, 3)
    .map(function (r) {
      return r.aName + ' vs ' + r.bName + ' (all-time series now ' + r.aWins + '-' + r.draws + '-' + r.bWins + ' across ' + r.meetings + ' meetings)';
    });
}

/* ============================================================================
 * SHEET & STRING UTILITIES
 * ========================================================================== */

function ensureDraftsSheet_() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  let sheet = ss.getSheetByName(DRAFTS_SHEET_NAME);
  if (!sheet) {
    sheet = ss.insertSheet(DRAFTS_SHEET_NAME);
    const headers = [
      'draft_status',
      'season_id',
      'gameweek',
      'date',
      'title',
      'category',
      'pinned',
      'author',
      'summary',
      'content',
      'cta_url',
      'image_url',
      'generated_at',
      'dossier_notes',
    ];
    sheet.getRange(1, 1, 1, headers.length).setValues([headers]);
    sheet.getRange(1, 1, 1, headers.length).setFontWeight('bold').setBackground('#0A1526').setFontColor('#FFFFFF');
    sheet.setFrozenRows(1);
    sheet.setColumnWidth(5, 260);
    sheet.setColumnWidth(9, 320);
    sheet.setColumnWidth(10, 520);
  }
  return sheet;
}

function getCurrentSeason_(seasons) {
  const marked = seasons.find(function (s) { return s.is_current; });
  if (marked) return marked;
  const active = seasons.find(function (s) { return s.status === 'active'; });
  return active || seasons[seasons.length - 1] || null;
}

function findLatestCompletedGameweek_(matches, seasonId) {
  const gws = findAllFullyCompletedGameweeks_(matches, seasonId);
  if (gws.length > 0) return gws[gws.length - 1];
  // Fallback: highest GW that has at least 1 final match
  let maxGw = 0;
  matches.forEach(function (m) {
    if (m.season_id === seasonId && m.stage === 'regular' && m.status === 'final' && m.gameweek > maxGw) {
      maxGw = m.gameweek;
    }
  });
  return maxGw || null;
}

function findAllFullyCompletedGameweeks_(matches, seasonId) {
  const stats = {};
  matches.forEach(function (m) {
    if (m.season_id !== seasonId || m.stage !== 'regular' || m.gameweek <= 0) return;
    if (m.status === 'cancelled') return;
    if (!stats[m.gameweek]) stats[m.gameweek] = { total: 0, finalCount: 0 };
    stats[m.gameweek].total += 1;
    if (m.status === 'final' && m.home_score !== null && m.away_score !== null) {
      stats[m.gameweek].finalCount += 1;
    }
  });
  return Object.keys(stats)
    .map(function (k) { return parseInt(k, 10); })
    .filter(function (gw) { return stats[gw].total > 0 && stats[gw].finalCount === stats[gw].total; })
    .sort(function (a, b) { return a - b; });
}

function getNextNewsId_(newsSheet) {
  const lastRow = newsSheet.getLastRow();
  if (lastRow <= 1) return 'n-01';
  const ids = newsSheet.getRange(2, 1, lastRow - 1, 1).getValues();
  let maxNum = 0;
  ids.forEach(function (r) {
    const m = String(r[0] || '').match(/n-(\d+)/i);
    if (m) {
      const n = parseInt(m[1], 10);
      if (n > maxNum) maxNum = n;
    }
  });
  const next = maxNum + 1;
  return 'n-' + (next < 10 ? '0' + next : String(next));
}

function readTabObjects_(sheet) {
  if (!sheet || sheet.getLastRow() <= 1) return [];
  const data = sheet.getDataRange().getValues();
  const headers = data[0].map(function (h) { return String(h || '').trim().toLowerCase(); });
  const out = [];
  for (let i = 1; i < data.length; i++) {
    out.push(rowToObject_(headers, data[i]));
  }
  return out;
}

function rowToObject_(headers, row) {
  const obj = {};
  for (let i = 0; i < headers.length; i++) {
    const k = String(headers[i] || '').trim().toLowerCase();
    if (k) obj[k] = row[i];
  }
  return obj;
}

function compareMatchesChronological_(a, b) {
  if (a.date !== b.date) return a.date < b.date ? -1 : 1;
  if (a.time !== b.time) return a.time < b.time ? -1 : 1;
  return a.match_id < b.match_id ? -1 : 1;
}

function formatCellDate_(val) {
  if (!val) return '';
  if (val instanceof Date) {
    return Utilities.formatDate(val, Session.getScriptTimeZone(), 'yyyy-MM-dd');
  }
  return String(val).trim();
}

function normalizeName_(name) {
  return String(name || '')
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '');
}

function stripEmDashes_(str) {
  return String(str || '').replace(/\u2014/g, ' - ').replace(/\u2013/g, '-');
}
