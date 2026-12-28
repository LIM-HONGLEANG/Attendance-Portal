Attendance Portal

A mobile-friendly attendance portal for multi-teacher classrooms, backed by Google Sheets and Google Apps Script.

Built by student developers for classroom use, with AI assistance for drafting, UI iteration, and debugging.

Features

Teacher login & class isolation: Authenticates against Teachers and loads rosters from the tab matching class_name.

Daily lock & local date: Uses getLocalToday() and locks submissions after saving (Already Saved ✓ / បានរក្សាទុករួចហើយ ✓).

Roster & history controls: Filters inactive students (active: Yes/No) without deleting history, with calendar review, EN/KH toggle, and dark/light mode.

Setup

Create Teacher Attendance DB in Google Sheets with Teachers (full_name, username, password, class_name, status), Attendance, and class tabs matching class_name.

Deploy Code.gs as a Google Apps Script Web App and paste its /exec URL into API_URL in script.js.

Host index.html, style.css, script.js, logo.png, and README.md on GitHub Pages or Netlify.
