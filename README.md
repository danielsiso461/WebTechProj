# SW-BOT

SW-BOT is a multilingual academic planning assistant for students and administrators at Braude College of Engineering. It brings course discovery, study planning, progress, academic resources, and announcements into one interface. Its recommendations use the student's program, the public academic yearbook, and the student's stated goals and progress.

The interface supports Hebrew and Arabic with right-to-left layouts and English with a left-to-right layout. Switching the language keeps the current route and session. The responsive interface uses a shared blue design and the local SW-BOT logo.

## Start the application

1. Install **Node.js 24.5 or later in the 24 LTS line**, with npm. The submission was tested on Node.js 24.22.3.
2. Open a terminal in the project folder containing `package.json`. Run:

   ```sh
   npm install
   npm run build
   npm start
   ```

   `npm install` installs the manifest dependencies and synchronizes `package-lock.json`. After the lockfile is refreshed, use `npm ci` for reproducible installs.

3. Open `http://127.0.0.1:4173/` in a browser. Use the supplied server for the built frontend, catalog refresh, and optional Gemini integration.

For frontend development, keep the backend running with `npm start` and run `npm run dev` in a second terminal. Vite serves the React app on `http://127.0.0.1:5173/` and proxies API requests to the backend.

### Storage modes

Without a database configuration, the server returns an explicit demo mode. Use fictitious student data in the shared login and registration forms. The demo administrator is reserved. A failed session check shows a retry screen rather than switching to demo mode.

For persistent local use, run MongoDB on loopback with access restricted to the developer machine. In PowerShell use the following commands in the application folder after installing dependencies and building.

~~~powershell
$env:SWBOT_MONGODB = '1'
npm start
~~~

The default local database is swbot on 127.0.0.1 port 27017. MONGODB_URI can override the connection at server startup. SWBOT_MONGODB_DATABASE selects the database. Keep settings outside Git. Use synthetic accounts until deployment, access controls, privacy and retention have been reviewed. The operator can run **node backend/provision-admin.mjs registered_username** against a local database only, then sign in again. Remote deployment requires separate administration.

With MongoDB enabled the server persists student profiles, academic progress and preferences, grades, schedule selections, chat and topic feedback. Administrator changes to announcements, FAQ and forms use versioned writes. The server also stores feedback and aggregate usage. Login uses an HTTP-only cookie. Wait for the save indicator before closing. A conflict requires reloading the current version and reconciling edits. Demo data is not migrated.

Use **node scripts/mongo-smoke.mjs** with mongod on PATH, or supply an absolute mongod executable path as the final argument. The script uses a temporary database in .local on a separate loopback port. It checks two synthetic accounts, revision conflicts, isolation, feedback, administrator permissions and recovery after an application server restart.

## Student features

- **Courses and profile.** Browse the catalog by program, curriculum year, semester, and course type. Search by course code, localized name, or known lecturer, and view available requirements, credits, hours, and sources. The profile records progress, preferred credits, and interests separately from practice grades and timetable selections.
- **ChatBot and recommendations.** Ask follow-up questions about academic topics, courses, prerequisites, and credit limits. The chatbot uses the semester named in the current question, then the active topic's semester, then the profile or administrator-selected semester. It asks for clarification when needed. A credit limit carries into follow-up requests. Recommendation cards identify catalog sources and flag missing requirements or uncertain eligibility. The administrator can select a department and semester in ChatBot without a student profile.
- **Grades and timetable.** Add courses independently to each view. Grades shows a credit-weighted estimate and excludes entries without a grade or a valid credit value. Zero is a valid grade. Timetable checks overlapping meetings, supports manual entries, and opens a print view for PDF export.
- **Resources and feedback.** View published FAQs and academic form links. Department and publication status determine which announcements appear. Students can mark answers helpful or unhelpful, add an optional comment, and submit a one- to five-star topic rating.

## Administration

| View | Workflow |
| --- | --- |
| Overview | Review activity, feedback, publications, and catalog coverage. |
| Announcements | Draft, target, schedule, publish, edit, and remove announcements. |
| FAQ and Forms | Manage localized content and publication status. Forms store validated HTTPS links. The chatbot and Academic Resources use the same published FAQ collection. |
| Academic data | Inspect yearbooks, course records, verification status, and retrieval dates. Refresh one or all supported programs when configured. |
| Student feedback | Review submitted reactions, ratings, and comments. Filter by date, department, topic, and response source. |
| Analytics | Explore eight SVG charts covering activity over time, topics, ratings, reactions, reply sources, department activity, catalog coverage, and topics needing attention. Open exact values or download a populated chart as PNG. |
| Reports | Export eight UTF-8 CSV reports for activity, feedback, ratings, topics, department activity, announcements, FAQs, and catalog coverage. Print or save a graphical usage report as PDF. |

Analytics uses question counts and submitted feedback from the active storage mode. Date and department filters apply to historical aggregates. Topic and response-source combinations apply to completed questions recorded with both fields. Feedback type filters ratings and reactions. The current catalog coverage is independent of the reporting period.

## Configure Gemini (optional)

The ChatBot works with the local catalog and academic rules by default. To enable Gemini:

1. Keep an existing `.env` file. For a new setup, create `.env` at the project root using `.env.example` as the template.
2. Set `GEMINI_API_KEY` to a Google AI Studio key. Set `GEMINI_MODEL` only to override the default, `gemini-4-hydrogen`.
3. Restart `npm start`. In ChatBot, enable Gemini assistance. The server needs outbound HTTPS access to `generativelanguage.googleapis.com`.

The key stays on the server. With consent, Gemini can interpret the current question and explain matching public catalog records using limited academic context. The local engine validates course references and applies eligibility and semester rules. If the provider is unavailable, the local response remains available. The administrator's diagnostics show the configured model, the last verified provider response in the server session, and a sanitized failure reason. Availability and quota depend on the Google project and region. [Google AI Studio](https://aistudio.google.com/app/apikey) · [Gemini troubleshooting](https://ai.google.dev/gemini-api/docs/troubleshooting)

## Academic data sources

The app includes a partial cache of Braude's public 2026–2027 yearbooks. A course code can have distinct records by program and year. The cached source material dates to November 5, 2026. The Software Engineering catalog also retains 73 electives whose individual retrieval dates were not recorded.

| Program | Official source | Cached program records |
| --- | --- | ---: |
| Software Engineering | [Public yearbook](https://w3.braude.ac.il/shnaton-26-27/bsc/software/) | 117 |
| Computer Science | [Public yearbook](https://w3.braude.ac.il/shnaton-26-27/bsc/computer-science/) | 26 |
| Information Systems | [Public yearbook](https://w3.braude.ac.il/shnaton-26-27/bsc/sys) | 45 |

The public timetable snapshot includes 35 read-only historical sections for five Software Engineering courses. These are visible for reference and excluded from group selection. Arabic and English course names are application translations. [Braude public timetable](https://info.braude.ac.il/yedion/fireflyweb.aspx?prgname=Enter_Search)

To enable refresh from **Administration → Academic data**, set `SWBOT_CATALOG_ADMIN_PASSWORD` in the ignored `.env` and restart. Use a separate randomly generated password with 24–128 letters, digits, underscores, or hyphens. Select a program, choose **Refresh course catalog**, and confirm the password. The server validates the origin, password, and new records before replacing the catalog. A failed request keeps the last valid cache. The optional `SWBOT_CATALOG_REFRESH_TOKEN` remains supported for existing local bearer-authenticated clients.

Developers can validate the public source from the project root. Use a program ID shown below or `all`. Add `--apply` to write validated data after inspecting the source.

```sh
node --use-env-proxy --use-system-ca scripts/fetch-academic-courses.mjs softwareEngineering
node --use-env-proxy --use-system-ca scripts/fetch-academic-courses.mjs computerScience
node --use-env-proxy --use-system-ca scripts/fetch-academic-courses.mjs informationSystems
```

## Technology and architecture

The frontend uses React functional JSX components, CSS, and Tailwind CSS. Vite builds the frontend bundle; the Node.js server serves the built assets and handles Gemini and official catalog refresh requests. Business services remain plain JavaScript. OfflineCache subscribes to the existing event bus and passes state to React consumers via context. SessionGate checks server state before mounting App.

The approved feature-based architecture keeps views and rules in the feature that owns them. Shared modules handle events, controls, localization, data access, and session state. Feature-to-feature actions use existing interfaces, such as the Grades and Schedule actions on recommendation cards.

```text
SW-BOT/
├── assets/                   Local logo and favicon
├── backend/                  Node server, Gemini, and catalog refresh
├── Components/               React functional JSX components by feature
│   ├── AcademicResources/    FAQ, forms, and resource management
│   ├── Administration/      Dashboard, catalog, charts, and reports
│   ├── Announcements/        Bulletin and publishing workflows
│   ├── ChatBot/              Conversation, recommendations, and feedback
│   ├── Courses/              Catalog search, list, and details
│   ├── DataAccess/           API and offline-cache providers
│   ├── Grades/               Grade entry and weighted average
│   ├── Home/                 Academic overview
│   ├── Localization/         Language selection and translation provider
│   ├── Schedule/             Timetable, groups, and print export
│   ├── UserManagement/       Login, registration, and profile
│   └── services/             Business rules, chart geometry, and CSV helpers
├── js/
│   ├── DataAccess/           Existing data and storage services
│   ├── Localization/         Message dictionaries and translation data
│   └── ...                   Existing feature business services and test compatibility
├── scripts/                  Catalog importer and Gemini diagnostic
├── styles/                   Shared blue theme, feature CSS, and compiled CSS
├── dist/                     Vite production output (generated by the build)
├── test/                     Automated tests
├── .env.example              Optional local configuration template
├── .gitignore
├── index.html
├── package.json
├── package-lock.json
└── README.md
```

## Test and rebuild

```sh
npm test
npm run build
```

The automated suite covers localization, authentication, separate grade and timetable state, recommendations and context, catalog import and refresh, AI fallback, management records, feedback, and exports. The build compiles the Tailwind stylesheet and bundles the React app. Rebuild after changing JSX Tailwind classes or `styles/tailwind.css`.

For a real provider check with your local setup, run `npm run test:gemini`. It reports the configured model, any HTTP status, and a sanitized result. Automated tests use controlled responses. The current suite does not make live Gemini calls. A separate single-course explanation succeeded on an earlier local server and does not validate the newer year-aware API.

## Known limitations

- Demo accounts are temporary. Only the MongoDB mode persists student work across sessions. No hosting or public deployment is implied.
- The yearbook cache may lag current enrollment. Coverage, prerequisites, descriptions, instructor assignments, and availability can be incomplete. Demonstration and manual timetable groups carry their own labels. The weighted average is an estimate and institutional rules for repeats or exemptions may differ.
## Curriculum grounding and planning

The local index groups official curriculum cache records by course, program and academic year. Both AI endpoints require an explicit academicYear such as 2026-2027. Student Profile supplies the year. Admin chat has a year selector when multiple editions exist. A blank selection works only with a single verified edition. Missing or duplicate matches stop lookup. Refresh builds the replacement index before swapping snapshots.

Gemini interprets questions and explains selected records after opt-in. The deterministic planner starts with the recommended semester, defers downstream failures, considers timed retakes and respects an explicit cap. In React chat select a teaching term. A study semester number does not imply a term. Only published meeting rows with matching year, code, title, day and positive duration count. Manual or demo groups cannot establish a verified load. Results report the 16–24 target, shortfall, overage or missing evidence. This target is a project setting, not a college regulation. A provisional load is not proof of eligibility, available seats, or a conflict-free combination.

### Public timetable coverage

**node --use-system-ca --use-env-proxy scripts/timetable.mjs all** checks the public search for every catalog code. Replace all with a code for a single course. Add **--apply** only when updating the cache with the application stopped. Rebuild and restart afterwards. Yearbook refresh is separate. Validate the next source year before expanding the current 2026–2027 mapping.

The December 28, 2026 cache has 128 unique course codes. 58 have 193 timed section observations in term A. The UI maps only recognized activity types. No confirmed B or summer meeting times in this snapshot means unknown, not canceled. Requirements evidence covers 51 codes across 85 program records. Evidence is section-specific. A missing table or ambiguous alternative stays unknown. Historical observations and demo groups do not prove availability. This is a scoped catalog lookup, not full-site coverage or vector search. Check exceptions with the [department office](https://w3.braude.ac.il/department/software/staff/).

### Course architecture and review

The React interface retains eleven functional areas. Shared API, cache and translation contexts separate rendering from data access. Some domain services still use SWBOT directly. The React route suite checks 20 role and screen combinations in Hebrew, Arabic and English. Static rendering does not exercise all browser interactions. The feedback screen has a temporary SUS calculator for ten integer ratings, separate from saved chatbot feedback. It does not store survey answers.

## Administrator course changes and quarterly updates

Use a MongoDB-backed administrator account under Administration → Academic data. The demo role cannot publish changes. Select a specific program and academic year. The course code and scope are fixed during editing so an identity change requires creating the replacement and separately reviewing deletion of the old record. Blank prerequisites mean unknown. A dash means explicitly none.

Review the before/after dialog before saving any create, edit or delete operation. If the catalog changes in the meantime, reopen the course. Changes are stored separately in MongoDB under courseChanges. Unchanged source fields can refresh. Deletions stay scoped and manual overrides take precedence. Admin records are excluded from official AI evidence. Reload the page or refocus it to pick up another user's changes.

The production Node entry point checks on startup and hourly for an update due after three calendar months, initially based on the oldest program snapshot. Keep the server running with write access to js/DataAccess and outbound access to the two public Braude sources. It checks all configured programs and the general timetable, validates the replacement index before publishing, and records the last success in the catalog file. On failure the previous snapshot remains and another attempt is scheduled in 24 hours. This is an in-process scheduler for a single server. Vite alone does not run it. The reviewed timetable mapping is for 2026–2027 only. A new source year or incompatible site layout requires review. The quarterly path has been tested with fixtures, not a complete live quarterly run.
