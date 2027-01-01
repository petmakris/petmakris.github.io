# sessions: the sessions of one computer

A short reference page is [index.html](index.html), served at https://petmakris.github.io/sessions/.

Sessions is three things on the computer it runs on. It knows no other computer: no hub, remote shell, machine name, owner,
journal, cache or text index. Nothing leaves the computer.

- **A live session list:** what `claude agents --json` returns.
- **Session names:** a prompt hook that gives every unnamed interactive session a name `/resume` can find it by.
- **A Ghostty tab opener:** a tab running `claude attach <exact id>`.

The page also has two views of this computer's Claude setup: which launch profile each folder uses, and which skills each
account gets (see [Profiles and Skills](#profiles-and-skills)).

It uses only documented `claude` commands: `agents --json`, `stop`, `attach`, and for Profiles and Skills
`plugin list --json` and `mcp list`. It never reads under an account folder's `jobs`, `daemon` or `sessions`.
Nothing polls: the hook runs on each prompt, and a read happens when someone asks.

## Install

1. In Claude Code: `/plugin marketplace add petmakris/toolhouse-plugins`, then `/plugin install sessions@toolhouse`.
2. Still in Claude Code: `! sessions install`. Claude Code puts a plugin's `bin` on `PATH` only inside its sessions, so a
   plain terminal has no `sessions` until this runs. It writes a small `sessions` into `~/.local/bin` (`SESSIONS_BIN_DIR`) that
   remembers where the plugin is, adds that folder to `PATH` in `~/.zshrc`, or for bash in `~/.bashrc` and the file a login shell reads (`~/.bash_profile`, else `~/.bash_login`, else `~/.profile`; `SESSIONS_RC` names one file instead) when a new
   login shell lacks it, and makes `$SESSIONS_HOME` private. After a plugin update, the next prompt in any session points
   the command at the new version (the prompt hook, `sessions_doctor.follow_update`); a command whose plugin folder is
   gone asks `claude plugin list --json` where it went and remembers that. It is never pointed at an older version and
   never overwrites another program named `sessions`.
3. Open a new terminal. `sessions doctor` (its `PATH` line starts the user's shell as a login shell and is `FAIL` when `sessions` there is another program) checks Python 3.9+, `claude`, the plugin, the command, `PATH`, `$SESSIONS_HOME`
   and Ghostty, one line each (`ok`, `fix`, `warn`, `FAIL`), and changes nothing. Exit 0 when nothing is `fix` or
   `FAIL`.

Ghostty is needed only for `sessions open`; everything else works without it.

## Verbs

All verbs act on this computer. TARGET is an exact 8-hex id. Exit codes: 0 done, 1 refused
with one line on stderr, 2 bad arguments.

| Verb | Does |
|---|---|
| `sessions sessions [--json]` | Live rows: `id`, `sessionId`, `name`, `kind` (bg, cli), `state`, `where` (bg, tmux, terminal), `cwd`. |
| `sessions open TARGET [--print]` | Steps in. `--print` writes the command line and opens nothing. |
| `sessions stop TARGET` | `claude stop <id>` for a background session; an interactive one is refused. |
| `sessions tail TARGET [--turns N] [--json]` | The last N turns of the transcript, read by plain code. |
| `sessions name WORDS` | Run inside a session: its name from its next prompt on (see Names). |
| `sessions ui [url] [--host] [--port]` | Serves the page on loopback (`sessions_page.py`), or prints its sign-in link. |
| `sessions profile ls [--json]` | Every folder sessions ran in, with its launch profile and where that comes from. |
| `sessions profile show [FOLDER] [--json]` | A folder's profile and what it keeps: plugin folders, denied MCP servers, plugins off. |
| `sessions profile set FOLDER NAME\|inherit` | Writes the folder's `.claude-launch`, or removes it so the folder inherits. |
| `sessions doctor` | Checks this computer is ready for sessions; changes nothing (`sessions_doctor.py`). |
| `sessions install` | Fixes what doctor marks `fix`: the `sessions` command, `PATH`, `$SESSIONS_HOME`. |

## Modules

| File | Role |
|---|---|
| `sessions.py` | The CLI, the session list (`sessions_rows`), `stop_target`. |
| `sessions_live.py` | The account folders (`account_dir`, `account_env`) and the live list per account (`live`). |
| `sessions_tail.py` | The transcript reader behind `sessions tail`. |
| `sessions_tab.py` | `open(target)`: resolve, dedupe by tty, open a Ghostty tab. |
| `sessions_name.py`, `hooks/name.sh` | The UserPromptSubmit hook that names sessions, and `sessions name`. |
| `sessions_page.py`, `ui/` | The local page: Sessions, Profiles, Compare logins and Skills views; `sessions profile`. |
| `sessions_profiles.py`, `ui/grid.js` | Launch profiles: each folder's `.claude-launch`, each profile's `.args` and `.json`, saving a profile. |
| `sessions_start.py` | Where to start: what every start command and profile gives, joined (`/api/start`). |
| `sessions_skills.py`, `sessions_skills_ctl.py`, `ui/skills.js` | The skills tree and its cost per account, and the switches, edits, undo and commit the Skills view makes. |
| `sessions_accounts.py`, `ui/accounts.js` | Compare logins: the grid of plugins, MCP servers and skills per login, and the fix menu of a cell. |
| `sessions_cleanup.py` | The fixes a cell offers: hide a server in a profile, remove a login's entry (kept for add back through the API), the suggestions. |
| `sessions_doctor.py` | `sessions doctor` and `sessions install`: the checks, the `sessions` command it writes, the `PATH` line. |

## Profiles and Skills

On 7 December 2026 the sessions redesign cut these views with the other parts that reached other computers. On 12
December 2026 the owner had them back: they are how one sees which profile each folder uses and which tools an
account lacks. They came back for this computer only. Nothing in them asks another computer, and the question about a
row (a headless model call) stayed out.

**Profiles** (`GET /api/profiles`, `POST /api/profiles/folder`, `POST /api/profiles/save`). Since 1 January 2027
(0.13.0) the tab is one grid: the tools down the side, grouped as Skills, Connectors and Plugins, and the profiles
across the top, the job profile last. A cell shows what the profile does with the tool: adds it (solid), leaves it to
the login (pale) or turns it off (ring). A click moves the cell to its next state; Save sends one
`POST /api/profiles/save` per changed profile, and Undo drops what is not saved. Under each profile's name are its
folders, one chip each (a folder whose own `.claude-launch` names the profile). A chip opens a menu of the other
profiles and "none"; a pick moves the folder at once (`POST /api/profiles/folder`). The + under a profile lists the
folders with no profile, busiest first. The job profile (`job_profile`, below) shows a "jobs" chip for background
jobs and the folders set to it, and has no +. Above the grid, "N folders with none" counts the folders whose sessions
get everything the login has. The menus move by the arrow keys, Home and End; Escape closes one and gives the focus
back to its button, and after a move the focus is on the folder's chip where it is now.

`GET /api/start` (`sessions_start.build`) works out, for every start command and every profile, which tools a
session gets, with one word per form of a tool that says why it is on or off. No screen of the page shows that
answer since 0.13.0; the start commands, `prefer` and `hints` below feed it.

One tool is one row: a plugin, a local MCP server and a claude.ai connector of one name are forms of it, and a
result says which form is on. The start commands, the logins background jobs run on, the job profile and the folders
to look under for `.claude-launch` files (so a folder with a profile and no session yet is listed) are machine
settings in `$SESSIONS_HOME/profiles.json`:

```json
{"commands": [{"name": "@work", "dir": "~/.claude-work", "about": "The work login.", "adds": ["~/projects/kit"]}],
 "jobs": ["@work"], "job_profile": "job", "scan": ["~/projects"], "scan_depth": 2}
```

A command may also name the MCP servers it adds with `--mcp-config`: `"servers": ["notes-next"]` (31 December
2026). Those servers are on in every folder that command starts in, and no other start has them.

Two optional keys more: `"prefer": {"office": "@work"}` names the start command to recommend for a profile's folders,
and `"hints": {"browser-a": "a browser with nothing signed in"}` gives one plain line for a plugin, server or connector
by its name. Both are parts of the `/api/start` answer: each profile carries its `prefer`, and each form of a tool
its `hint`. Each folder without a profile in that answer carries a `suggest`, a profile with the reason for it. A
folder is suggested a profile when the listed folders below it that have a profile all use one, when a folder beside
it whose name starts with the same word does, or when its name holds a profile's name. The grid also lists a plugin
the login has installed but switched off once any profile names it: such a plugin is on only where the profile's own
`enabledPlugins` says `true`, and its cell writes exactly that.

Reading every login takes seconds, so `/api/start` keeps that part for ten minutes; "Read again" (`?refresh=1`)
reads it now. A profile's settings file is read for `permissions.deny`, `deniedMcpServers`,
`env.ENABLE_CLAUDEAI_MCP_SERVERS` and `enabledPlugins` (false turns off, true turns on), and its `--mcp-config`
files for the names of the servers they add, never a command, address, header or variable. The page may set the
profile of a folder it lists or of an existing folder under the `scan` list.

The folders come from the
transcripts of every account folder (`~/.claude` and each `~/.claude-<name>`) and the live sessions. A folder's
profile is the nearest `.claude-launch` up from it. A file that holds one `profile <name>` line, with only comments
and `root` lines around it, is standard; any other file is shown as hand-written and is never rewritten. A profile is
`<root>/claude/profiles/<name>.args` (plugin folders, one `--settings` file) and its `<name>.json` (MCP servers denied,
plugins off). It belongs to folders, not to a login: the start command picks the login, the folder picks the profile,
and the profile's switches apply whatever login the session uses. A profile that never had a locked plugin folder can still save other changes; removing a locked folder the profile has is refused. A Save that holds several profiles posts each one: a refused profile is named in the message and stays staged, the others are saved. A save rewrites those two files, commits only them and pushes when the repository has a remote; the page says so in red when the push failed. A plugin the login already has on has two states, from the login and off; only a plugin the login has off can be added. A folder with a hand-written or inherited `.claude-launch` is listed above the grid as set by hand, and its chip does not move. The
roots and the locked plugin folders are set in `$SESSIONS_HOME/profiles.json`; without that file the view says how to
write it. A file that is there but is not a JSON object is named with its error instead (`notConfigured` of
`GET /api/profiles`, the one line `sessions profile` prints), so a typo is never reported as "not set up". A folder
the person cannot write is refused in one line (409 on `POST /api/profiles/folder`, exit 1 for `sessions profile
set`). `GET /api/profiles` also gives `jobProfile`: the profile `job_profile` names, else a profile called `job`, else
empty.

```json
{"roots": ["~/projects/my-env"], "roots_file": "~/.more-roots", "default_dirs": ["~/projects/my-env/claude"],
 "locked": {"~/projects/my-env/claude": "your skills"}, "hidden": []}
```

**Skills** (`GET /api/skills`, `POST /api/skills/op`). The tree is computer > source > skill > file > section > rule.
Sources: `claude plugin list --json`, the plugin folders the launch profiles name, and the account's own skills
folder. Each skill shows when it is read (every session, name only, typed only, off) and its cost in tokens per
session for the account and launch profile picked; a source the launch profile does not load, and its skills, say
"Not in launch <name>" and cost nothing. A change is staged, previewed (`op: preview`, with what it does to
every session) and only then written (`op: apply` with the preview's token). It can switch a plugin for an account
(`enabledPlugins`), set a skill's mode (`skillOverrides`, or `disable-model-invocation` in a writable SKILL.md), edit
a description or a skill file, set a plugin setting, undo the last change and commit an edited file. An installed
plugin copy is read only. Every settings change is also kept in `$SESSIONS_HOME/settings-overrides.json`, so a setup
script that rewrites `settings.json` can apply it again.

**Compare logins** (`GET /api/accounts`, `sessions_accounts.py`; added 12 December 2026 as the Skills tab's second view,
its own tab `#logins` right after Profiles since 0.8.2, because a tester could not find it inside Skills; `#accounts`
and `#compare` open it too). One column per config folder, always: folders that share one `settings.json` are still separate logins with their own `.claude.json`, MCP servers and claude.ai connectors, so each gets its own column, marked "same plugin switches as" the others (12 December 2026) and one row per plugin, MCP
server and skill, so what one account has and another lacks shows at once. Since 19 December 2026 the tab is the grid
and its filters only: one purpose per screen, and no helper text (the owner's rule). The head holds the kind of tool
(MCP servers, Plugins, Skills, each with a badge counting its differing rows), the rows shown (Needs attention, Hidden,
Differences, All, the first two with a count) and a refresh icon. A column head is the start command alone; the folder,
the `about` line, the profiles and the shared settings are its tooltip. A cell is an icon in the state's colour, and
its word is the tooltip and the accessible name: a check (on, connected, every session), a dotted circle (name only,
typed only), a sign-in arrow (needs sign-in), a crossed circle (failed), a question mark (unknown), a ban sign (off,
denied), a dash (absent, not installed), a crossed eye (hidden). Rows are tinted only under All, where they mark the
rows that differ. An empty result is a large check. The page keeps its last reading in `accounts-last.json` in the
sessions home (`GET /api/accounts/last`) and shows it at once while the live read runs, with the refresh icon spinning
(on opening the tab, on refresh and after a Save; no timer). A live read takes as long as the slowest login's
`claude mcp list`, about 6 s. Sessions runs it with Claude Code's `MCP_TIMEOUT` at 10 s, unless the environment sets one,
so a server that hangs holds a read 10 s instead of Claude Code's 30 s. A config folder whose `.claude.json` holds no
`oauthAccount` has nobody signed in (a tool's own folder named like one) and gets no column. On a narrow screen the name
column stays put while the logins scroll sideways, and a fade on the right edge shows there is more. A read error is
the one sentence the tab shows. On a phone the tab bar scrolls sideways and never breaks a label.

| Rows | Words | Read from |
|---|---|---|
| Plugins | on, off, not installed | `claude plugin list --json` with `CLAUDE_CONFIG_DIR` set to the account |
| MCP servers | connected, needs sign-in, failed, denied, absent | `claude mcp list` per account, claude.ai connectors included; `deniedMcpServers` and `mcp__<server>` deny rules in its `settings.json` |
| Skills | every session, name only, typed only, off | the Skills scan above |

The accounts are read at once, one thread each; `claude mcp list` checks every server's health, so a read takes a
few seconds. Only a server's name and status are kept, never its command, address, arguments, environment or
headers. A cell is `unknown` when that account's command failed: its tooltip and the login's column head say so and that Read again may help. The last reading shows with a line that gives its age, and a failed live read keeps that line, with the error, through every filter click. When `~/.claude` has both `~/.claude/.claude.json`
and `~/.claude.json`, the view reads the first; the answer's `notes` say so, and the page does not show them.

**Clean-ups** (`sessions_cleanup.py`, `POST /api/accounts/save`; 0.8.0, 12 December 2026). A "needs sign-in" or "failed"
or "hidden" cell is a button. Its menu offers actions by name, the recommended one first with a badge whose tooltip says why:

| Action | What Save does | Undo |
|---|---|---|
| Hide in profile *p* | adds `{"serverName": <name>}` to `deniedMcpServers` in the profile's settings file (and the `--settings` line to its `.args` when missing), commits those files in the profile's repository and pushes | the label turns "hidden"; the Hidden filter lists it; Show again drops the line |
| Remove from this login | copies the entry into `$SESSIONS_HOME/removed-servers.json` (mode 600: an entry can hold a token), then `claude mcp remove <name> -s user` with `CLAUDE_CONFIG_DIR` set to the login | the page has no Add back since 19 December 2026; the copy stays in that file, and `POST /api/accounts/save` still takes `{"kind": "addback", "id": ...}` |
| Sign in… | nothing: it shows the steps (`/mcp` in a session of that login, or claude.ai's Connectors for a connector) | |
| (a note) | nothing: shown first for a server whose address is on this computer, which answers only while its app runs | |

Hiding uses `deniedMcpServers`, never a `permissions.deny` rule: measured with `claude -p --output-format stream-json
--verbose` and `--settings`, the init event still listed a not-signed-in server under `"permissions": {"deny":
["mcp__<server>"]}` (32 servers) and dropped it under `"deniedMcpServers": [{"serverName": "<display name>"}]` (30).
Add back edits `.claude.json` itself (a fresh read, refused when the name is back; an atomic write that keeps the
file's mode) because `claude mcp add-json <name> -` refuses stdin inside a Claude Code session, and an entry on the
command line would show its token to `ps`.

`sessions_cleanup.suggest` still derives suggestions on every read (sign-ins, hides for a profile's preferred login,
entries that fail everywhere); the page uses them only for the recommended badge and its tooltip. Every change waits
in the bar: its count, one line per change, Show or Hide for the list, Revert and Save. A staged cell takes its change
back when pressed again. A hide marks, staged and after Save, the cells of the logins the profile reaches. A profile
reaches the login its preferred start command uses. A profile that names no login reaches every login that no profile
prefers. In a cell's menu a staged hide is ticked, and picking it again takes it back. Nothing is written before Save. Each change in a Save stands alone, so a refused one is
reported and the rest still happen. The page sends only names: a profile, a login, a server.

    "cleanup": {"keep": {"office": {"names": ["claude.ai Calendar"], "why": "work may need it"}}}

## State

| Fact | Source |
|---|---|
| Running, state, pid, folder, exact id | `claude agents --json` for `~/.claude` and every `~/.claude-*` folder that holds a `settings.json` or `.claude.json`, merged by `sessionId` |
| A session's last turns | its transcript, read by plain code (`sessions tail`) |
| Its tab | Ghostty's terminals and `ps` |

`$SESSIONS_HOME` (default `~/.claude/sessions-tool`, mode 0700; `~/.claude/sessions` is Claude Code's own folder) holds `ui.json` (the page's token and hosts), `hooks.log`,
`names/<session>.json` and the Profiles and Skills files.

## Names

A session with no name is hard to find again in `/resume` (12 December 2026). Claude Code keeps a session's name in
`custom-title.json` beside its transcript, with `by` saying who set it: `user` for `/rename`, `hook` for a hook. The
UserPromptSubmit hook (`hooks/name.sh`, `sessions_name.py`) does three things, and never fails or slows a prompt:

1. **Asks.** An interactive session (`CLAUDE_CODE_ENTRYPOINT=cli`) with no name gets a line of context from its 3rd
   prompt asking Claude to run `sessions name "<3 to 6 words>"` that say what the session works on, again every 3
   prompts, at most 3 times. The line gives the plugin's own `bin/sessions` by its full path, because a `sessions` on `PATH`
   can be an older install without `name` (14 December 2026). A title Claude Code made itself (`by: auto`, the first
   prompt cut short, "(Branch)" on a branch) is not a name: such a session is asked at its next prompt, however old.
2. **Hands over.** `sessions name` stores the name in `$SESSIONS_HOME/names/<session>.json`; the hook returns it as
   `sessionTitle` at the next prompt, and Claude Code saves it with `by: hook`.
3. **Checks again once.** A session named by a hook is asked on its 25th prompt whether the name still fits, because
   work moves. A name the user gave is never touched.

The hook counts prompts in the same file, so it never reads the transcript. Background and headless sessions are
never asked. `SESSIONS_NO_NAME=1` turns the naming off, and `sessions name` then says so and stores nothing; the same hook still keeps the `sessions` command on the newest plugin. The old index's naming hook (claude-annotate, 24 November 2026) went with
the index on 9 December; this is its smaller successor.

## Step in

1. **Resolve.** `agents --json` gives the session id, the folder, the exact 8-hex id and the kind. A name is never
   passed to `attach`, which accepts a name prefix.
2. **Dedupe.** One `osascript` lists every Ghostty terminal's `tty`; `ps -t <tty> -o command=` is searched for
   `claude attach <id>`. On a match: `select tab`, `focus`, `activate window`.
3. **Open.** Otherwise `new tab ... with configuration` (a new window when none is open): `command` is the absolute
   claude path with `attach <id>` (a scripted tab has no PATH), `initial working directory` the session's folder,
   `environment variables` `CLAUDE_CONFIG_DIR=<account folder>` for an account other than the default; then the tab's
   `name override` is the session's name.

`attach` adds a viewer; the background process stays the only writer. Sessions never runs `--resume` on a listed
session.

| Case | Result |
|---|---|
| Interactive, in a Ghostty tab | Focuses that tab, found by the session's tty |
| Interactive elsewhere | Exit 1: "open in another terminal (pid N)", or the tmux attach line |
| In no list | Exit 1: "no running session" |
| `agents --json` did not answer | Exit 1: "cannot read the session list"; never guesses |
| Not macOS, or no Ghostty, or `--print` | Prints the attach line, exit 0 |

The page's Open says which of these it did: the tab it opened, the tab it focused, or the attach line to run by hand.
The button is busy until the server answers, so a second press sends no second open.

## Gates (9 December 2026)

Run once on Claude Code 2.1.340 and Ghostty 1.4.0 on macOS.

| Gate | Result |
|---|---|
| Account | `CLAUDE_CONFIG_DIR=~/.claude` reads `~/.claude/.claude.json`, not `~/.claude.json`, so a trusted folder was refused: the default account runs with the variable unset. |
| Ghostty | `osascript`: `new tab in front window with configuration` (command `claude attach <id>`), `set name override of t`, then a tty match, `select tab`, `focus`, `activate window`. The tab attached and stayed attached; `ps -t <tty>` showed `claude attach <id>`; the name override read back. |
