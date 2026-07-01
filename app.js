const DATA_URL = "data/fifa_world_cup_2026_player_performance.csv";

const FORMATIONS = {
  "4-3-3": ["Goalkeeper", "Defender", "Defender", "Defender", "Defender", "Midfielder", "Midfielder", "Midfielder", "Forward", "Forward", "Forward"],
  "4-4-2": ["Goalkeeper", "Defender", "Defender", "Defender", "Defender", "Midfielder", "Midfielder", "Midfielder", "Midfielder", "Forward", "Forward"],
  "3-5-2": ["Goalkeeper", "Defender", "Defender", "Defender", "Midfielder", "Midfielder", "Midfielder", "Midfielder", "Midfielder", "Forward", "Forward"],
  "4-2-3-1": ["Goalkeeper", "Defender", "Defender", "Defender", "Defender", "Midfielder", "Midfielder", "Midfielder", "Midfielder", "Midfielder", "Forward"]
};

const COMPARE_METRICS = [
  { key: "tournament_rating", label: "Tournament rating", max: 10 },
  { key: "player_rating", label: "Player rating", max: 10 },
  { key: "offensive_contribution", label: "Offensive contribution", max: 100 },
  { key: "defensive_contribution", label: "Defensive contribution", max: 100 },
  { key: "creativity_score", label: "Creativity score", max: 100 },
  { key: "consistency_score", label: "Consistency score", max: 100 }
];

const ROLE_METRICS = {
  "Goalkeeper": [
    ["save_percentage", 0.22, true],
    ["clean_sheet", 0.16, true],
    ["saves", 0.10, true],
    ["player_rating", 0.16, true],
    ["pressure_resistance", 0.12, true],
    ["consistency_score", 0.12, true],
    ["defensive_contribution", 0.12, true]
  ],
  "Defender": [
    ["defensive_contribution", 0.24, true],
    ["tackles", 0.14, true],
    ["interceptions", 0.14, true],
    ["recoveries", 0.12, true],
    ["clearances", 0.10, true],
    ["pass_accuracy", 0.12, true],
    ["player_rating", 0.12, true]
  ],
  "Midfielder": [
    ["tournament_rating", 0.18, true],
    ["creativity_score", 0.16, true],
    ["possession_impact", 0.14, true],
    ["pressure_resistance", 0.12, true],
    ["offensive_contribution", 0.12, true],
    ["defensive_contribution", 0.12, true],
    ["consistency_score", 0.16, true]
  ],
  "Forward": [
    ["offensive_contribution", 0.22, true],
    ["goals", 0.18, true],
    ["expected_goals_xg", 0.14, true],
    ["shots_on_target", 0.12, true],
    ["clutch_performance_score", 0.12, true],
    ["tournament_rating", 0.11, true],
    ["consistency_score", 0.11, true]
  ]
};

const state = {
  rows: [],
  players: [],
  teams: [],
  team: "",
  formation: "4-3-3",
  compareA: "",
  compareB: ""
};

const els = {
  loadBundled: document.getElementById("loadBundled"),
  csvInput: document.getElementById("csvInput"),
  teamSelect: document.getElementById("teamSelect"),
  formationSelect: document.getElementById("formationSelect"),
  playerASelect: document.getElementById("playerASelect"),
  playerBSelect: document.getElementById("playerBSelect"),
  statusText: document.getElementById("statusText"),
  kpiXiScore: document.getElementById("kpiXiScore"),
  kpiXiNote: document.getElementById("kpiXiNote"),
  kpiDepth: document.getElementById("kpiDepth"),
  kpiTopPlayer: document.getElementById("kpiTopPlayer"),
  kpiTopNote: document.getElementById("kpiTopNote"),
  kpiAvgRating: document.getElementById("kpiAvgRating"),
  lineupMeta: document.getElementById("lineupMeta"),
  formationBars: document.getElementById("formationBars"),
  lineupGrid: document.getElementById("lineupGrid"),
  compareSummary: document.getElementById("compareSummary"),
  compareBars: document.getElementById("compareBars"),
  rosterTable: document.getElementById("rosterTable")
};

function parseCsv(text) {
  text = text.replace(/^\uFEFF/, "");
  const rows = [];
  const cells = [];
  let current = "";
  let inQuotes = false;

  const pushCell = () => {
    cells.push(current);
    current = "";
  };

  const pushRow = () => {
    if (cells.length) rows.push([...cells]);
    cells.length = 0;
  };

  for (let i = 0; i < text.length; i += 1) {
    const char = text[i];
    const next = text[i + 1];
    if (char === '"' && inQuotes && next === '"') {
      current += '"';
      i += 1;
      continue;
    }
    if (char === '"') {
      inQuotes = !inQuotes;
      continue;
    }
    if (char === "," && !inQuotes) {
      pushCell();
      continue;
    }
    if ((char === "\n" || char === "\r") && !inQuotes) {
      if (char === "\r" && next === "\n") {
        i += 1;
      }
      pushCell();
      pushRow();
      continue;
    }
    current += char;
  }

  if (current.length || cells.length) {
    pushCell();
    pushRow();
  }

  const headers = rows.shift();
  return rows
    .filter((row) => row.length === headers.length)
    .map((row) => headers.reduce((record, header, index) => {
      record[header] = coerce(row[index]);
      return record;
    }, {}));
}

function coerce(value) {
  const trimmed = String(value ?? "").trim();
  if (trimmed === "") return "";
  const numeric = Number(trimmed);
  return Number.isFinite(numeric) ? numeric : trimmed;
}

function num(value) {
  return Number.isFinite(value) ? value : 0;
}

function avg(values) {
  const clean = values.filter((value) => Number.isFinite(value));
  return clean.length ? clean.reduce((sum, value) => sum + value, 0) / clean.length : 0;
}

function sum(values) {
  return values.reduce((total, value) => total + num(value), 0);
}

function clamp(value, min, max) {
  return Math.max(min, Math.min(max, value));
}

function norm(value, min, max, inverted = false) {
  if (!Number.isFinite(value)) return 50;
  if (max <= min) return 50;
  const scaled = ((value - min) / (max - min)) * 100;
  return inverted ? 100 - clamp(scaled, 0, 100) : clamp(scaled, 0, 100);
}

function normalizePosition(position) {
  const value = String(position || "").toLowerCase();
  if (value.includes("goal")) return "Goalkeeper";
  if (value.includes("def")) return "Defender";
  if (value.includes("mid")) return "Midfielder";
  if (value.includes("for")) return "Forward";
  return "Midfielder";
}

function aggregatePlayers(rows) {
  const map = new Map();
  for (const row of rows) {
    const key = row.player_id || `${row.team}::${row.player_name}`;
    if (!map.has(key)) {
      map.set(key, { id: key, rows: [] });
    }
    map.get(key).rows.push({
      ...row,
      dateObj: new Date(`${row.match_date}T00:00:00`)
    });
  }

  return [...map.values()].map((entry) => {
    const sorted = entry.rows.sort((a, b) => a.dateObj - b.dateObj);
    const latest = sorted[sorted.length - 1];
    const team = latest.team;
    const position = normalizePosition(latest.position);
    const fields = sorted[0] ? Object.keys(sorted[0]).filter((key) => typeof sorted[0][key] === "number") : [];
    const averages = Object.fromEntries(fields.map((field) => [field, avg(sorted.map((row) => row[field]))]));
    const totals = {
      goals: sum(sorted.map((row) => row.goals)),
      assists: sum(sorted.map((row) => row.assists)),
      shots: sum(sorted.map((row) => row.shots)),
      shots_on_target: sum(sorted.map((row) => row.shots_on_target)),
      key_passes: sum(sorted.map((row) => row.key_passes)),
      successful_passes: sum(sorted.map((row) => row.successful_passes)),
      total_passes: sum(sorted.map((row) => row.total_passes)),
      dribbles_attempted: sum(sorted.map((row) => row.dribbles_attempted)),
      successful_dribbles: sum(sorted.map((row) => row.successful_dribbles)),
      tackles: sum(sorted.map((row) => row.tackles)),
      interceptions: sum(sorted.map((row) => row.interceptions)),
      clearances: sum(sorted.map((row) => row.clearances)),
      blocks: sum(sorted.map((row) => row.blocks)),
      recoveries: sum(sorted.map((row) => row.recoveries)),
      defensive_actions: sum(sorted.map((row) => row.defensive_actions)),
      aerial_duels_won: sum(sorted.map((row) => row.aerial_duels_won)),
      aerial_duels_lost: sum(sorted.map((row) => row.aerial_duels_lost)),
      distance_covered_km: sum(sorted.map((row) => row.distance_covered_km)),
      sprint_distance_km: sum(sorted.map((row) => row.sprint_distance_km)),
      accelerations: sum(sorted.map((row) => row.accelerations)),
      decelerations: sum(sorted.map((row) => row.decelerations)),
      player_of_match_awards: sum(sorted.map((row) => row.player_of_match_awards)),
      clean_sheet: sum(sorted.map((row) => row.clean_sheet)),
      goals_conceded: sum(sorted.map((row) => row.goals_conceded)),
      penalty_saves: sum(sorted.map((row) => row.penalty_saves)),
      saves: sum(sorted.map((row) => row.saves)),
      minutes_played: sum(sorted.map((row) => row.minutes_played))
    };

    return {
      id: entry.id,
      player_id: latest.player_id,
      player_name: latest.player_name,
      team,
      nationality: latest.nationality,
      age: latest.age,
      club_name: latest.club_name,
      jersey_number: latest.jersey_number,
      preferred_foot: latest.preferred_foot,
      position,
      matches: sorted.length,
      latest_match_date: latest.match_date,
      latest_opponent_team: latest.opponent_team,
      latest_stage: latest.tournament_stage,
      latest_result: latest.match_result,
      ...totals,
      pass_accuracy: avg(sorted.map((row) => row.pass_accuracy)),
      save_percentage: avg(sorted.map((row) => row.save_percentage)),
      top_speed_kmh: Math.max(...sorted.map((row) => num(row.top_speed_kmh))),
      stamina_score: avg(sorted.map((row) => row.stamina_score)),
      player_rating: avg(sorted.map((row) => row.player_rating)),
      performance_score: avg(sorted.map((row) => row.performance_score)),
      offensive_contribution: avg(sorted.map((row) => row.offensive_contribution)),
      defensive_contribution: avg(sorted.map((row) => row.defensive_contribution)),
      possession_impact: avg(sorted.map((row) => row.possession_impact)),
      pressure_resistance: avg(sorted.map((row) => row.pressure_resistance)),
      creativity_score: avg(sorted.map((row) => row.creativity_score)),
      consistency_score: avg(sorted.map((row) => row.consistency_score)),
      clutch_performance_score: avg(sorted.map((row) => row.clutch_performance_score)),
      total_goals_tournament: latest.total_goals_tournament,
      total_assists_tournament: latest.total_assists_tournament,
      total_minutes_tournament: latest.total_minutes_tournament,
      player_of_match_awards: latest.player_of_match_awards,
      tournament_rating: avg(sorted.map((row) => row.tournament_rating)),
      latest_row: latest,
      averages,
      totals,
      role: position,
      selectionScore: 0,
      fitNote: ""
    };
  });
}

function scorePlayers(teamPlayers) {
  const grouped = groupBy(teamPlayers, "role");
  const scored = [];

  for (const [role, players] of Object.entries(grouped)) {
    const metrics = ROLE_METRICS[role] || ROLE_METRICS.Midfielder;
    const ranges = {};

    for (const [metric] of metrics) {
      const values = players.map((player) => metricValue(player, metric));
      ranges[metric] = {
        min: Math.min(...values),
        max: Math.max(...values)
      };
    }

    for (const player of players) {
      let score = 0;
      let weightTotal = 0;
      for (const [metric, weight, useNorm] of metrics) {
        const value = metricValue(player, metric);
        const scaled = useNorm
          ? norm(value, ranges[metric].min, ranges[metric].max)
          : norm(value, ranges[metric].min, ranges[metric].max, true);
        score += scaled * weight;
        weightTotal += weight;
      }
      player.selectionScore = Math.round(score / weightTotal);
      player.fitNote = fitNote(player);
      scored.push(player);
    }
  }

  return scored.sort((a, b) => b.selectionScore - a.selectionScore);
}

function metricValue(player, metric) {
  return num(player[metric]);
}

function fitNote(player) {
  if (player.role === "Goalkeeper") {
    return "Shot-stopping and stability";
  }
  if (player.role === "Defender") {
    return "Ball winning and recovery";
  }
  if (player.role === "Midfielder") {
    return "Control, passing, and creation";
  }
  return "Chance creation and finishing";
}

function buildLineup(players, formation) {
  const slots = FORMATIONS[formation] || FORMATIONS["4-3-3"];
  const used = new Set();
  return slots.map((slotRole, index) => {
    const pool = players.filter((player) => player.role === slotRole && !used.has(player.id));
    const fallback = players.filter((player) => !used.has(player.id));
    const player = pool[0] || fallback[0] || null;
    if (player) used.add(player.id);
    return {
      slot: index + 1,
      role: slotRole,
      player
    };
  });
}

function groupBy(items, key) {
  return items.reduce((groups, item) => {
    const value = item[key];
    groups[value] ||= [];
    groups[value].push(item);
    return groups;
  }, {});
}

function positionSummary(players) {
  const grouped = groupBy(players, "role");
  return ["Goalkeeper", "Defender", "Midfielder", "Forward"].map((role) => {
    const group = grouped[role] || [];
    return {
      role,
      count: group.length,
      average: group.length ? avg(group.map((player) => player.selectionScore)) : 0,
      leader: group[0] || null
    };
  });
}

function renderTeamOptions() {
  const teams = [...new Set(state.players.map((player) => player.team))].sort((a, b) => a.localeCompare(b));
  state.teams = teams;
  const current = teams.includes(state.team) ? state.team : teams[0] || "";
  state.team = current;
  els.teamSelect.innerHTML = teams.map((team) => `<option value="${escapeHtml(team)}">${escapeHtml(team)}</option>`).join("");
  els.teamSelect.value = current;
}

function renderPlayerOptions(players) {
  const options = players
    .slice()
    .sort((a, b) => b.selectionScore - a.selectionScore)
    .map((player) => `<option value="${escapeHtml(player.id)}">${escapeHtml(player.player_name)} - ${player.role}</option>`)
    .join("");
  els.playerASelect.innerHTML = options;
  els.playerBSelect.innerHTML = options;

  if (!state.compareA || !players.some((player) => player.id === state.compareA)) {
    state.compareA = players[0] ? players[0].id : "";
  }
  if (!state.compareB || state.compareB === state.compareA || !players.some((player) => player.id === state.compareB)) {
    state.compareB = players[1] ? players[1].id : state.compareA;
  }

  els.playerASelect.value = state.compareA;
  els.playerBSelect.value = state.compareB;
}

function renderPositionBars(summary) {
  const max = Math.max(1, ...summary.map((entry) => entry.average));
  els.formationBars.innerHTML = summary.map((entry) => `
    <div class="position-bar">
      <div>
        <strong>${entry.role}</strong><br>
        <span class="slot-meta">${entry.count} players</span>
      </div>
      <div class="bar-track" aria-hidden="true">
        <div class="bar-fill" style="width:${(entry.average / max) * 100}%"></div>
      </div>
      <div class="slot-score">${entry.average.toFixed(1)}</div>
    </div>
  `).join("");
}

function renderLineup(lineup) {
  els.lineupGrid.innerHTML = lineup.map((entry) => {
    if (!entry.player) {
      return `
        <article class="slot-card">
          <div class="slot-top">
            <span class="slot-role">${entry.role}</span>
            <span class="slot-score">N/A</span>
          </div>
          <span class="slot-name">No player available</span>
          <div class="slot-meta">Dataset did not provide enough players for this role.</div>
        </article>
      `;
    }
    return `
      <article class="slot-card">
        <div class="slot-top">
          <span class="slot-role">${entry.slot}. ${entry.role}</span>
          <span class="slot-score">${entry.player.selectionScore}</span>
        </div>
        <span class="slot-name">${escapeHtml(entry.player.player_name)}</span>
        <div class="slot-meta">${escapeHtml(entry.player.club_name)} | ${entry.player.matches} matches</div>
        <div class="slot-meta">Rating ${entry.player.player_rating.toFixed(1)} | ${entry.player.fitNote}</div>
      </article>
    `;
  }).join("");
}

function renderKpis(teamPlayers, lineup) {
  const teamAvgRating = avg(teamPlayers.map((player) => player.tournament_rating));
  const selectedSlots = lineup.filter((entry) => entry.player);
  const xiScore = selectedSlots.length ? avg(selectedSlots.map((entry) => entry.player.selectionScore)) : 0;
  const depth = teamPlayers.filter((player) => player.selectionScore >= 70).length;
  const topPlayer = teamPlayers[0] || null;

  els.kpiXiScore.textContent = xiScore.toFixed(1);
  els.kpiXiNote.textContent = `${selectedSlots.length} selected slots`;
  els.kpiDepth.textContent = String(depth);
  els.kpiTopPlayer.textContent = topPlayer ? topPlayer.player_name : "-";
  els.kpiTopNote.textContent = topPlayer ? `${topPlayer.role} | ${topPlayer.selectionScore} score` : "No data loaded";
  els.kpiAvgRating.textContent = teamAvgRating.toFixed(1);
}

function renderCompare(players) {
  const a = players.find((player) => player.id === state.compareA) || players[0];
  const b = players.find((player) => player.id === state.compareB) || players[1] || players[0];

  if (!a || !b) {
    els.compareSummary.innerHTML = `<div class="compare-chip">Load a team to compare players.</div>`;
    els.compareBars.innerHTML = "";
    return;
  }

  const winner = a.selectionScore === b.selectionScore ? "Even" : a.selectionScore > b.selectionScore ? a.player_name : b.player_name;
  els.compareSummary.innerHTML = `
    <div class="compare-chip">
      <strong>${escapeHtml(a.player_name)}</strong>
      ${escapeHtml(a.role)} | score ${a.selectionScore} | rating ${a.player_rating.toFixed(1)}
    </div>
    <div class="compare-chip">
      <strong>${escapeHtml(b.player_name)}</strong>
      ${escapeHtml(b.role)} | score ${b.selectionScore} | rating ${b.player_rating.toFixed(1)}
    </div>
    <div class="compare-chip">
      <strong>Selection edge</strong>
      ${winner === "Even" ? "Both players are very close in selection value." : `${escapeHtml(winner)} fits the current team slightly better.`}
    </div>
  `;

  els.compareBars.innerHTML = COMPARE_METRICS.map((metric) => {
    const aValue = metricValue(a, metric.key);
    const bValue = metricValue(b, metric.key);
    const max = Math.max(metric.max, aValue, bValue, 1);
    const aWidth = (aValue / max) * 100;
    const bWidth = (bValue / max) * 100;
    const lead = aValue === bValue ? "Even" : aValue > bValue ? a.player_name : b.player_name;
    return `
      <div class="compare-row">
        <div class="compare-row-head">
          <span>${metric.label}</span>
          <span>${lead}</span>
        </div>
        <div class="compare-track">
          <div class="compare-fill a" style="width:${aWidth}%"></div>
          <div class="compare-fill b" style="width:${bWidth}%"></div>
        </div>
        <div class="compare-caption">${escapeHtml(a.player_name)} ${formatMetric(aValue)} vs ${escapeHtml(b.player_name)} ${formatMetric(bValue)}</div>
      </div>
    `;
  }).join("");
}

function renderRoster(players) {
  els.rosterTable.innerHTML = players.map((player) => `
    <tr>
      <td><strong>${escapeHtml(player.player_name)}</strong></td>
      <td>${player.role}</td>
      <td>${escapeHtml(player.club_name)}</td>
      <td>${player.matches}</td>
      <td>${player.goals}</td>
      <td>${player.assists}</td>
      <td>${player.player_rating.toFixed(1)}</td>
      <td><span class="badge ${badgeClass(player.selectionScore)}">${player.selectionScore}</span></td>
      <td>${escapeHtml(player.fitNote)}</td>
    </tr>
  `).join("");
}

function badgeClass(score) {
  if (score >= 80) return "high";
  if (score >= 60) return "watch";
  return "low";
}

function formatMetric(value) {
  if (!Number.isFinite(value)) return "0";
  return value >= 10 ? value.toFixed(0) : value.toFixed(1);
}

function escapeHtml(value) {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function updateStatus(message) {
  els.statusText.textContent = message;
}

function render() {
  if (!state.players.length) {
    els.teamSelect.innerHTML = "";
    els.playerASelect.innerHTML = "";
    els.playerBSelect.innerHTML = "";
    els.kpiXiScore.textContent = "0.0";
    els.kpiDepth.textContent = "0";
    els.kpiTopPlayer.textContent = "-";
    els.kpiAvgRating.textContent = "0.0";
    els.kpiXiNote.textContent = "Selection score";
    els.kpiTopNote.textContent = "No data loaded";
    els.lineupGrid.innerHTML = `<div class="slot-card">Load the FIFA CSV to generate a team.</div>`;
    els.formationBars.innerHTML = "";
    els.compareSummary.innerHTML = `<div class="compare-chip">Load a team to compare players.</div>`;
    els.compareBars.innerHTML = "";
    els.rosterTable.innerHTML = "";
    return;
  }

  const teamPlayers = scorePlayers(state.players.filter((player) => player.team === state.team));
  const summary = positionSummary(teamPlayers);
  const lineup = buildLineup(teamPlayers, state.formation);

  renderTeamOptions();
  renderPlayerOptions(teamPlayers);
  renderPositionBars(summary);
  renderLineup(lineup);
  renderKpis(teamPlayers, lineup);
  renderCompare(teamPlayers);
  renderRoster(teamPlayers);

  const top = teamPlayers[0];
  updateStatus(`${state.team} loaded from the FIFA dataset. Top selection: ${top ? top.player_name : "n/a"}.`);
  els.lineupMeta.textContent = `${state.team} in ${state.formation}: ${lineup.filter((entry) => entry.player).length} selected slots from ${teamPlayers.length} available players.`;
}

function setDataset(text, sourceLabel) {
  const rows = parseCsv(text);
  state.rows = rows;
  state.players = aggregatePlayers(rows);
  state.team = state.players[0] ? state.players[0].team : "";
  state.compareA = "";
  state.compareB = "";
  updateStatus(`${sourceLabel} loaded. ${state.players.length} players across ${new Set(state.players.map((player) => player.team)).size} teams.`);
  render();
}

async function loadBundledDataset() {
  try {
    const response = await fetch(DATA_URL, { cache: "no-store" });
    if (!response.ok) {
      throw new Error(`HTTP ${response.status}`);
    }
    const text = await response.text();
    setDataset(text, "Bundled FIFA CSV");
  } catch (error) {
    updateStatus("Bundled dataset could not be loaded from this browser path. Use Import CSV and select data/fifa_world_cup_2026_player_performance.csv.");
  }
}

els.loadBundled.addEventListener("click", loadBundledDataset);

els.csvInput.addEventListener("change", (event) => {
  const [file] = event.target.files;
  if (!file) return;
  const reader = new FileReader();
  reader.onload = () => setDataset(String(reader.result), file.name);
  reader.readAsText(file);
});

els.teamSelect.addEventListener("change", (event) => {
  state.team = event.target.value;
  state.compareA = "";
  state.compareB = "";
  render();
});

els.formationSelect.addEventListener("change", (event) => {
  state.formation = event.target.value;
  render();
});

els.playerASelect.addEventListener("change", (event) => {
  state.compareA = event.target.value;
  renderCompare(scorePlayers(state.players.filter((player) => player.team === state.team)));
});

els.playerBSelect.addEventListener("change", (event) => {
  state.compareB = event.target.value;
  renderCompare(scorePlayers(state.players.filter((player) => player.team === state.team)));
});

loadBundledDataset();
