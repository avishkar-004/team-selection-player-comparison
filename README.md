# Team Selection & Player Comparison

This is a working prototype for the AQX Sports Analytics Data Bowl 2.0. It uses the FIFA World Cup 2026 player performance dataset to build a best XI, compare players head to head, and surface role-fit recommendations for a selected national team.

## What it does

- Selects a national team and formation
- Scores players by role using tournament performance data
- Builds a recommended starting XI
- Compares any two players from the selected roster
- Lists the full team board ranked by selection score

## Dataset

Primary dataset:

- `data/fifa_world_cup_2026_player_performance.csv`

The app can load that file in two ways:

1. Click `Load bundled FIFA CSV` when the page is served from a web server.
2. Click `Import CSV` and select the local file directly if the page is opened from disk.

## Run locally

Open `index.html` in a browser. No build step is required.

## Submission summary

This project fits the hackathon requirements because it is a sports analytics web application built around player performance data and produces actionable team-selection insight for coaches, analysts, and fans.
