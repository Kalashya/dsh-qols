# QoLs

Quality-of-life extras for [DeepSeek Harness](https://github.com/deepseek-ai):

- **Usage** — one card for today's spend, wallet balance, the day's peak/off-peak rail, the current session cost in the sidebar footer and a per-turn cost line under every finished answer.
- **DSH release notes** — the official DeepSeek Harness changelog in **Settings → QoLs**, compared with the installed version.
- **Prompt Studio** — edits skills, commands, rules, agent presets and the global `AGENTS.md`.
- **Diagnostics** — shows which features loaded and why one failed.
- **Liked plugins** — a short, curated list of compatible third-party plugins.

Everything runs locally except the opt-in release notes check (GitHub API) and the DSH plugin
manager's own package operations when Liked plugins installs or updates a plugin. The plugin adds a few small HTTP routes and four UI surfaces: the Prompt Studio row in
the sidebar, the Usage card and per-turn cost line, and the Settings → QoLs page.

## Requirements

- DeepSeek Harness `^0.4.0-alpha.1`.
- Node.js 22+ only if you run the test suites from source.

## Install

```bash
# from npm (recommended; DSH checks the registry for updates)
dsh plugin --profile desktop add dsh-qols

# from GitHub
dsh plugin --profile desktop add github:Kalashya/dsh-qols

# from a release tarball
dsh plugin --profile desktop add https://github.com/Kalashya/dsh-qols/releases/download/1.3.0/dsh-qols-1.3.0.tgz
```

A registry install shows **Version information** (with **Check again** and **Update**) on the
plugin's page in the built-in Plugin Manager; link, Git and tarball installs are not checked against
the registry. Restart DSH afterwards — host modules are loaded at startup. The plugin appears as the
`qols` profile layer and as **Settings → QoLs**.

**Discover:** the plugin appears there only after an index source lists it. See
[docs/market-submission.md](docs/market-submission.md).

## Usage

Usage is one feature and one **Settings → QoLs → Usage** card. The sidebar footer shows today's spend
and the wallet balance (topped-up wallet first, otherwise the grant), with a warning below the
threshold. The day rail shows peak and off-peak spans, the current time and a chip such as
`Off-peak · Peak in 9h 50m`. Weekends and Chinese public holidays are off-peak all day. Both money
rows can be hidden together in that card; the rail and chip stay. The same Usage card owns the
session cost and per-turn line settings; there is no separate Session cost module or dialog.

Each finished turn adds a tail line with its own cost, token split and model calls, keyed by the
harness turn number so it survives a reload. While a turn runs, a composer chip counts it
(`≈ $0.0042 · 3 calls`). Prices use the official USD per-million table; peak windows are
01:00–04:00 and 06:00–10:00 UTC. The balance comes from the signed-in account through the harness;
the token never reaches the client. The ledger stores model, token buckets, cost, session id and turn
number — never prompt text.

If `dsh-cost-meter` is installed, its footer card and turn-cost line are hidden while QoLs' usage
card is enabled.

## DSH release notes

**Settings → QoLs → DSH release notes** lists the official releases of
[`deepseek-ai/deepseek-harness`](https://github.com/deepseek-ai/deepseek-harness/releases) from the
GitHub API, newest first. The card shows the installed DSH version, the latest published release and
when the list was last refreshed. A **Release** dropdown selects one release (newest by default), and
its notes (English and Chinese when both are published) appear in a single bounded pane with links
back to GitHub, so the card stays compact however many releases exist. The selected release is marked
**Current** / **Newer** / **Pre-release** as applicable.

The list is cached at `storages/qols/releases/cache.json` for six hours and refreshed on the next
open of the card. **Check again** forces a refresh; if GitHub is unreachable or rate-limited, the
cached releases stay visible with an error notice. Nothing is fetched when DSH starts or when the
plugin loads — only when this card is shown or refreshed. Release bodies are rendered as React
elements from a small safe markdown subset (no `innerHTML`, only `http`/`https` links).

## Startup

The plugin keeps startup work small: route and slot registration is synchronous and cheap, the usage
ledger is read lazily on first use and warmed on a deferred timer, and the always-apply rules section
is cached by file signature at `storages/qols/studio/rules-cache.json` so unchanged rule roots do not
re-read and re-render every `.md` file on each launch. Release notes are never fetched at startup.

## Prompt Studio

Open it from the Prompt Studio row above Workspaces. It is an overlay
above the app frame; the conversation stays mounted behind it. Escape or the close button closes it.

| Tab | What it edits |
|---|---|
| Skills | `SKILL.md` bundles under the project's `.dsh/skills` and `.agents/skills`, plus `<DSH_HOME>/skills` and `~/.agents/skills` |
| Commands | the slash-command registry in `storages/qols/studio/commands.json` |
| Rules | always-apply markdown rules in `<DSH_HOME>/rules` and the project's `.dsh/rules` |
| Agents | lists DSH agent presets, creates and edits managed expert agents live (stored in `storages/qols/studio/agents.json`), and copies a preset as a validated YAML snippet |
| Global AGENTS.md | `<DSH_HOME>/AGENTS.md`, with reload/save and a byte counter |

The `.agents` roots are read-only because DSH owns them. Prompt Studio writes only inside the skill
and rule roots, the global `AGENTS.md`, and the plugin's own storage under `storages/qols/studio`;
names are validated as kebab-case, so `../` cannot escape a root. Saved skills, rules and managed
agents apply to the next session (or the agent roster refreshes live), not to the open conversation.

## Diagnostics

**Settings → QoLs → Diagnostics** shows each feature as `working`, `degraded`, `failed` or
`not registered`, with the error text. **Check again** refetches; **Copy report** copies JSON for a
bug report. The report contains ids, booleans, short details and a clipped error — no tokens,
prompts or message text.

## Liked plugins

**Settings → Liked plugins** is a curated list of third-party plugins that work with QoLs. Rows show
installed state, version, repository link and the same Install / Update / toggle / Remove controls
for every entry. The list seeds **billion-context**, **Better Sidebar**, **Windows MCP**,
**Manage Session** and **DSH Market**. There is no special "Core" row: every row is
self-contained and works without DSH Market being installed. QoLs' own host routes call the
profile's `pluginManager` service directly — the same operations as the Plugins page and the
`plugin_manager` tool: `GET /api/dsh-qols/liked/status`, `GET /api/dsh-qols/liked/updates`, and
`POST /api/dsh-qols/liked/{install,update,toggle,remove,repair}`. No `/dsh-market/*` route or direct pnpm
spawn is involved. These plugins are not built by the QoLs author — all credit belongs to their
authors. Mutations ask for a DSH restart when the plugin manager reports `restart-required`.

**Manage Session** (`dsh-manage-session`) 2.x renders most of its manager UI without passing the
active DSH locale to its translate helpers, so those strings fall back to Chinese regardless of the
DSH language setting. Once Manage Session is installed, its Liked plugins row exposes **Fix
language**: `POST /api/dsh-qols/liked/repair` with `{"name":"dsh-manage-session"}` patches the
installed `lib/client.js` in the active profile, keeps the original under
`storages/qols/backups/manage-session/`, and asks for a DSH restart. The repair is idempotent and
refuses unknown or incompatible bundles without touching them. The embedded script can also run
directly:

```bash
node features/liked/manage-session-fix.js --dry-run   # report the target without writing
node features/liked/manage-session-fix.js             # back up and patch the installed bundle
```

## Configuration

The loader row accepts one option:

```yaml
- id: qols
  name: dsh-qols
  config:
    updates:
      enabled: false   # default: true
```

`updates.enabled: false` disables the mutating Liked plugins routes
(`POST /api/dsh-qols/liked/{install,update,toggle,remove,repair}`); `status` and `updates` stay readable.
Diagnostics then reports the liked feature as degraded; everything else works. Use it when the
profile is managed outside DSH.

## Data and privacy

| What | Where |
|---|---|
| Usage settings | `storages/qols/usage/settings.json` |
| Usage ledger | `storages/qols/usage/ledger.jsonl` |
| Studio commands | `storages/qols/studio/commands.json` |
| Studio managed agents | `storages/qols/studio/agents.json` |
| Studio rules cache | `storages/qols/studio/rules-cache.json` |
| DSH release notes cache | `storages/qols/releases/cache.json` |
| Manage Session repair backups | `storages/qols/backups/manage-session/` |

`storages/` is inside your DSH home, usually `~/.dsh`. QoLs adds no telemetry. Its routes are local;
the outbound traffic is the DSH plugin manager's package operations (pnpm/registry or Git) when
Liked plugins installs or updates a plugin, and requests to
`https://api.github.com/repos/deepseek-ai/deepseek-harness/releases?per_page=20` when the DSH
release notes card is opened or refreshed (at most once per six hours unless **Check again** is
pressed). The Manage Session repair is local only: it patches that plugin's installed client file in
the current DSH profile and writes a backup under `storages/qols/`. The plugin bundles no
third-party brand artwork; `icon.svg` is its own mark.

## Development

```bash
git clone https://github.com/Kalashya/dsh-qols
cd dsh-qols
npm ci            # one runtime dependency: @deepseek-ai/schemastery
npm run verify    # bundle checks + all headless suites + pack check
npm test          # suites only
```

Link a working copy into a profile:

```bash
dsh plugin --profile desktop add link:C:/path/to/dsh-qols
```

| Path | Contents |
|---|---|
| `index.js` | plugin entry: `name` / `inject` / `Config` / `apply` |
| `client.js` | browser bundle: Prompt Studio, Usage card, settings UI |
| `features/` | one module per capability: usage, studio, liked, release-notes, health |
| `scripts/` | `verify.mjs` and `bundle-check.mjs` |
| `test/`, `suites/` | headless suites run by `node --test` |
| `cordis.patch.yml` | the bundle's single loader row |

Host and client changes both need a DSH restart; the web shell is a custom protocol page, so
`Ctrl+R` and `location.reload()` do not reload it.

### Project memory

Maintainers keep decisions and session history in `.dsh/` in a working checkout. It is git-ignored
and is not part of a clone; [`AGENTS.md`](AGENTS.md) defines the bookkeeping rules. The public record
is this README and [`CHANGELOG.md`](CHANGELOG.md).

## Uninstall

1. Remove the `qols` row (or the whole `- insert:` block) from the profile's `cordis.patch.yml`.
2. Run `pnpm remove dsh-qols` in the profile and drop it from `dsh.profile.bundles` if listed.
3. Delete `storages/qols/` from the DSH home if you no longer want the data.
4. Restart DSH.

Those three places — `cordis.patch.yml`, the profile package files and `storages/qols/` — are the
only things the plugin touches.

## Troubleshooting

| Symptom | Fix |
|---|---|
| No card in Settings → QoLs | the plugin did not load; check the Desktop log for `[qols] feature failed`, then restart |
| One feature stopped working | open **Settings → QoLs → Diagnostics**; the failing feature and error are listed |
| A previously saved tier command is not listed | Auto model and its `tier` command action were removed; create a `prompt` or `say` command instead |

## Releasing

Run `npm ci && npm run verify`, then tag and push. The release workflow attaches the `.tgz` to the
tag and publishes to npm when `NPM_TOKEN` is set; the first publish of the package name needs the
maintainer's approval in npm's staged publishing. After the version is live, run
`npm run market:index` to refresh `market/index.json` from the registry publish time. For
catalogue/index details, see [docs/market-submission.md](docs/market-submission.md).

## License

MIT — see [LICENSE](LICENSE).

---

## По-русски

QoLs — небольшие удобства для DeepSeek Harness: расходы и **Prompt Studio** для навыков,
команд, правил, пресетов агентов и глобального `AGENTS.md`.

- **Расходы** — одна карточка в **Настройки → QoLs → Расходы**: карточка в футере сайдбара с
  расходом за сегодня, балансом и пиковыми/off-peak часами, а также стоимость текущей сессии и
  строка стоимости каждого завершённого хода. Отдельного модуля Session cost и отдельной карточки
  Auto больше нет. Текст задач не сохраняется.
- **DSH Release notes** — карточка в **Настройки → QoLs**: релизы DeepSeek Harness из официального
  GitHub, выпадающий список **Релиз** для выбора заметок одного релиза, отметка установленной
  версии, кэш на 6 часов и кнопка **Проверить снова**.
- **Prompt Studio** — оверлей из списка панелей в сайдбаре: навыки, команды,
  правила, пресеты и глобальный `AGENTS.md`.
- **Диагностика** — внизу **Настройки → QoLs**: статус каждой фичи и текст ошибки.
- **Liked plugins** — короткий список совместимых сторонних плагинов (billion-context, Better
  Sidebar, Windows MCP, Manage Session, DSH Market); каждая строка самодостаточна:
  установка, обновление, включение и удаление идут через собственные маршруты QoLs
  `/api/dsh-qols/liked/*` и сервис `pluginManager` (как на странице Plugins и в инструменте
  `plugin_manager`), без зависимости от DSH Market и без метки Core. У установленного Manage
  Session есть кнопка **Починить язык**: скрипт внутри плагина исправляет язык его интерфейса
  (резервная копия — в `storages/qols/backups/manage-session/`) и просит перезапустить DSH.

Установка:

```bash
dsh plugin --profile desktop add dsh-qols
```

Установленный из npm плагин получает официальную проверку обновлений **Version information** в
плагин-менеджере DSH; установки из Git или архива обновлениями из реестра не управляются. Затем
перезапустить DSH. Discover показывает плагин только после добавления источника индекса.
Данные лежат в `storages/qols/` внутри DSH home. Лицензия MIT; сторонних логотипов в плагине нет.
