# fleet: the sessions of one computer

An illustrated tutorial of a day with fleet, in a set-up step and seven more, is [index.html](index.html), served at https://petmakris.github.io/fleet/.

Fleet is three things on the computer it runs on. It knows no other computer: no hub, remote shell, machine name, owner,
journal, cache or text index. Nothing leaves the computer.

- **A live session list:** what `claude agents --json` returns.
- **Clusters:** a small record per cluster, plus facts that plain code reads from transcripts.
- **A Ghostty tab opener:** a tab running `claude attach <exact id>`.

The page also has two views of this computer's Claude setup, restored on 12 December 2026 (see
[Profiles and Skills](#profiles-and-skills)): which launch profile each folder uses, and which skills each account gets.

It uses only documented `claude` commands: `agents --json`, `stop`, `rm`, `attach`, `--bg`, `--name`,
`--settings` and `--permission-mode`, and for Profiles and Skills `plugin list --json` and `mcp list`. It never reads under an account folder's `jobs`, `daemon` or `sessions`.
Nothing polls: the hook runs after each answer, and a read happens when someone asks.

## Install

1. In Claude Code: `/plugin marketplace add petmakris/toolhouse-plugins`, then `/plugin install fleet@toolhouse`.
2. Still in Claude Code: `! fleet install`. Claude Code puts a plugin's `bin` on `PATH` only inside its sessions, so a
   plain terminal has no `fleet` until this runs. It writes a small `fleet` into `~/.local/bin` (`FLEET_BIN_DIR`) that
   remembers where the plugin is, adds that folder to `PATH` in `~/.zshrc` or `~/.bashrc` (`FLEET_RC`) when a new
   login shell lacks it, and makes `$FLEET_HOME` private. After a plugin update, the next prompt in any session points
   the command at the new version (the prompt hook, `fleet_doctor.follow_update`); a command whose plugin folder is
   gone asks `claude plugin list --json` where it went and remembers that. It is never pointed at an older version and
   never overwrites another program named `fleet`.
3. Open a new terminal. `fleet doctor` checks Python 3.9+, `claude`, the plugin, the command, `PATH`, `$FLEET_HOME`
   and Ghostty, one line each (`ok`, `fix`, `warn`, `FAIL`), and changes nothing. Exit 0 when nothing is `fix` or
   `FAIL`.

Ghostty is needed only for `fleet open`; everything else works without it.

## Verbs

All verbs act on this computer. TARGET is `<cluster>/<short>` or an exact 8-hex id. Exit codes: 0 done, 1 refused
with one line on stderr, 2 bad arguments.

| Verb | Does |
|---|---|
| `fleet sessions [--json]` | Live rows: `id`, `sessionId`, `name`, `kind` (bg, cli), `state`, `where` (bg, tmux, terminal), `cwd`, `cluster`, `member`. |
| `fleet cluster start <spec.json\|->` | Starts every member, manager first, and saves the record. Prints `short id state` per member. |
| `fleet cluster add <cluster> <short> --folder F [--account DIR] --task T [--ticket K]` | Starts one more member. |
| `fleet cluster list [--json]` | Cluster names with counts by state. |
| `fleet cluster show <cluster> [--json]` | Members, overlaps, who owes, and the manager's answer after the last brief. |
| `fleet cluster brief <cluster> TEXT` | One line to the manager's inbox. Prints `sent to manager (idle\|busy)`. |
| `fleet cluster end <cluster> [--rm]` | `claude stop` per running member. `--rm` also runs `claude rm` and moves the record to `clusters/ended/`. |
| `fleet open TARGET [--print]` | Steps in. `--print` writes the command line and opens nothing. |
| `fleet stop TARGET` | `claude stop <id>` for a background session; an interactive one is refused. |
| `fleet tail TARGET [--turns N] [--json]` | The last N turns of the transcript, read by plain code. |
| `fleet name WORDS` | Run inside a session: its name from its next prompt on (see Names). |
| `fleet ui [url] [--host] [--port]` | Serves the page on loopback (`fleet_page.py`), or prints its sign-in link. |
| `fleet profile ls [--json]` | Every folder sessions ran in, with its launch profile and where that comes from. |
| `fleet profile show [FOLDER] [--json]` | A folder's profile and what it keeps: plugin folders, denied MCP servers, plugins off. |
| `fleet profile set FOLDER NAME\|inherit` | Writes the folder's `.claude-launch`, or removes it so the folder inherits. |
| `fleet doctor` | Checks this computer is ready for fleet; changes nothing (`fleet_doctor.py`). |
| `fleet install` | Fixes what doctor marks `fix`: the `fleet` command, `PATH`, `$FLEET_HOME`. |

## Modules

| File | Role |
|---|---|
| `fleet.py` | The CLI, the session list (`sessions_rows`), `stop_target`, starting a background session, the inbox socket (`post`). |
| `fleet_cluster.py` | The cluster record: `load`, `names`, `start`, `add`, `end`, `brief`, `listing`, the per-account list (`live`). |
| `fleet_watch.py` | The facts files and `show(cluster)`, the `fleet cluster show --json` answer; `turns` for `fleet tail`. |
| `fleet_tab.py` | `open(target)`: resolve, dedupe by tty, open a Ghostty tab. |
| `fleet_hook.py`, `hooks/watch.sh` | The Stop and SessionEnd hook. |
| `fleet_name.py`, `hooks/name.sh` | The UserPromptSubmit hook that names sessions, and `fleet name`. |
| `fleet_page.py`, `ui/` | The local page: Clusters, Sessions, Profiles and Skills views; `fleet profile`. |
| `fleet_profiles.py`, `ui/profiles.js` | Launch profiles: each folder's `.claude-launch`, each profile's `.args` and `.json`, saving a profile. |
| `fleet_start.py`, `ui/start.js` | Where to start: what every start command and profile gives, joined; the Profiles tab's first screen. |
| `fleet_skills.py`, `fleet_skills_ctl.py`, `ui/skills.js` | The skills tree and its cost per account, and the switches, edits, undo and commit the Skills view makes. |
| `fleet_accounts.py`, `ui/accounts.js` | Compare logins: plugins, MCP servers and skills per login, the differences marked, and the clean-ups. |
| `fleet_cleanup.py` | Clean-ups in that view: hide a server in a profile, remove a login's entry and add it back, the suggestions. |
| `fleet_doctor.py` | `fleet doctor` and `fleet install`: the checks, the `fleet` command it writes, the `PATH` line. |

## Profiles and Skills

On 7 December 2026 the sessions redesign cut these views with the other parts that reached other computers. On 12
December 2026 the owner had them back: they are how one sees which profile each folder uses and which tools an
account lacks. They came back for this computer only. Nothing in them asks another computer, and the question about a
row (a headless model call) stayed out.

**Profiles** (`GET /api/start`, `GET /api/profiles`, `POST /api/profiles/folder`, `POST /api/profiles/save`). Since
12 December 2026 (0.7.0) the tab opens on one screen that answers where to start, because the owner kept landing in
a session with the wrong tools and the old screen, a list of folders per profile, did not say why. The rule it
shows: the start command picks the login and may add plugin folders; the folder picks the profile, which adds some
tools and turns others off. The server works that rule out once (`fleet_start.build`, served at `/api/start`) for
every start command and every profile, and the page only shows the answer. From top to bottom:

1. the rule, in one line made from the configured commands;
2. **What do you need?** Tick tools and get one line to paste (`cd <folder> && <command>`), with the other starts
   that work, or the closest start and why each missing tool is missing. Nothing is ticked when the page opens;
3. **Check a folder.** One folder list (most used first, a filter that puts the exact name first) and a start
   command, or a background job and its login, give the sum (the login has, the command adds, the profile adds, the
   profile turns off) and every missing tool, grouped by reason, each with its fix;
4. **Your profiles.** One card per profile with what it adds and turns off and its whole folder tree. Each folder
   row has one "Move to" menu; "Add a folder" takes a listed folder or a typed path. A move is staged: the bar at
   the bottom says what the folder will gain and lose with its new profile's preferred command (else the first), and nothing is written before Save
   (one `POST /api/profiles/folder` per folder). "Edit this profile's switches" opens the switches editor
   described below;
5. the start commands with one sentence each, then the folders without a profile, then the tools that no start
   command and profile can turn on.

One tool is one row: a plugin, a local MCP server and a claude.ai connector of one name are forms of it, and a
result says which form is on. The start commands, the logins background jobs run on, the job profile and the folders
to look under for `.claude-launch` files (so a folder with a profile and no session yet is listed) are machine
settings in `$FLEET_HOME/profiles.json`:

```json
{"commands": [{"name": "@work", "dir": "~/.claude-work", "about": "The work login.", "adds": ["~/projects/kit"]}],
 "jobs": ["@work"], "job_profile": "job", "scan": ["~/projects"], "scan_depth": 2}
```

Two optional keys more: `"prefer": {"office": "@work"}` names the start command to recommend for a profile's folders
(the answer and every fix text put it first, and each start line says why it was chosen), and
`"hints": {"browser-a": "a browser with nothing signed in"}` gives one plain line for a plugin, server or connector by
its name, shown in its chip. A fix text names only a start that was checked to give the tool. A folder without a
profile is suggested one when the listed folders below it that have a profile all use one, when a folder beside it whose name starts
with the same word does, or when its name holds a profile's name; the suggestion is a staged move like any other. A
folder with six or more folders inside that hold nothing further starts closed, as one row. The switches of a profile
also list a plugin the login has installed but switched off once any profile names it: such a plugin is on only
where the profile's own `enabledPlugins` says `true`, and its switch writes exactly that.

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
and the profile's switches apply whatever login the session uses. The Profiles tab says so above the profile cards. A save rewrites those two files, commits only them and pushes when the repository has a remote. The
roots and the locked plugin folders are set in `$FLEET_HOME/profiles.json`; without that file the view says how to
write it:

```json
{"roots": ["~/projects/my-env"], "roots_file": "~/.more-roots", "default_dirs": ["~/projects/my-env/claude"],
 "locked": {"~/projects/my-env/claude": "your skills"}, "hidden": []}
```

**Skills** (`GET /api/skills`, `POST /api/skills/op`). The tree is computer > source > skill > file > section > rule.
Sources: `claude plugin list --json`, the plugin folders the launch profiles name, and the account's own skills
folder. Each skill shows when it is read (every session, name only, typed only, off) and its cost in tokens per
session for the account and launch profile picked. A change is staged, previewed (`op: preview`, with what it does to
every session) and only then written (`op: apply` with the preview's token). It can switch a plugin for an account
(`enabledPlugins`), set a skill's mode (`skillOverrides`, or `disable-model-invocation` in a writable SKILL.md), edit
a description or a skill file, set a plugin setting, undo the last change and commit an edited file. An installed
plugin copy is read only. Every settings change is also kept in `$FLEET_HOME/settings-overrides.json`, so a setup
script that rewrites `settings.json` can apply it again.

**Compare logins** (`GET /api/accounts`, `fleet_accounts.py`; added 12 December 2026 as the Skills tab's second view,
its own tab `#logins` right after Profiles since 0.8.2, because a tester could not find it inside Skills; `#accounts`
and `#compare` open it too). One column per config folder, always: folders that share one `settings.json` are still separate logins with their own `.claude.json`, MCP servers and claude.ai connectors, so each gets its own column, marked "same plugin switches as" the others (12 December 2026) and one row per plugin, MCP
server and skill, so what one account has and another lacks shows at once. The tab has three sections in this order
(19 December 2026): the Comparison, which opens on "Only differences" and shows one kind of tool at a time (MCP
servers, Plugins or Skills, each tab counting its differing rows); Logins, one small card per login (start command,
folder, the profiles whose default start command signs in to it, shared settings, how many MCP servers connect or
need a sign-in; each label sits above its value, so a value has the card's full width); and Clean-ups, one row per login
listing the servers that need a sign-in you do and the ones that can be hidden in its profile, with a separate line for
an entry on several logins. A map of the three sits at the top. The page keeps its last reading in
`accounts-last.json` in the fleet home (`GET /api/accounts/last`) and shows it at once with its age while the live
read runs (on opening the tab, on "Read again" and after a Save; no timer). A live read takes as long as the
slowest login's `claude mcp list`, about 6 s. Fleet runs it with Claude Code's `MCP_TIMEOUT` at 10 s, unless the
environment sets one, so a server that hangs holds a read 10 s instead of Claude Code's 30 s. A config folder whose `.claude.json`
holds no `oauthAccount` has nobody signed in (a tool's own folder named like one) and gets no column; a note names it.
The clean-ups below are its only writes. Above the table a legend says each word in plain words (connected, needs
sign-in, failed, absent, hidden); each column head gives the start command and the plain line `about` from the
config's `commands`. On a narrow screen the name column stays put while the logins scroll sideways, and a line says
the table scrolls. "Removed by Fleet" is always shown, empty or not, so Add back can be found before anything is
removed; a staged removal already shows there, dimmed, as "will be listed here after Save". The count in the card's
head is the rows where the logins differ, and a line says how it differs from "Needs attention" (tools that do not
work somewhere). While the logins are read the legend and a moving skeleton stay on screen with one line saying what
is read; the page runs no timer for it. On a phone the tab bar scrolls sideways and never breaks a label.

| Rows | Words | Read from |
|---|---|---|
| Plugins | on, off, not installed | `claude plugin list --json` with `CLAUDE_CONFIG_DIR` set to the account |
| MCP servers | connected, needs sign-in, failed, denied, absent | `claude mcp list` per account, claude.ai connectors included; `deniedMcpServers` and `mcp__<server>` deny rules in its `settings.json` |
| Skills | every session, name only, typed only, off | the Skills scan above |

The accounts are read at once, one thread each; `claude mcp list` checks every server's health, so a read takes a
few seconds. Only a server's name and status are kept, never its command, address, arguments, environment or
headers. A cell is `unknown` when that account's command failed, and a note says so. When `~/.claude` has both
`~/.claude/.claude.json` and `~/.claude.json`, a note says that a session started with `CLAUDE_CONFIG_DIR=~/.claude`
and one started without it see different user MCP servers; the view reads the first.

**Clean-ups** (`fleet_cleanup.py`, `POST /api/accounts/save`; 0.8.0, 12 December 2026). A "needs sign-in" or "failed"
label is a button. Its menu offers, the recommended one first with a one-line why:

| Action | What Save does | Undo |
|---|---|---|
| Hide in profile *p* | adds `{"serverName": <name>}` to `deniedMcpServers` in the profile's settings file (and the `--settings` line to its `.args` when missing), commits those files in the profile's repository and pushes | the label turns "hidden"; the Hidden filter lists it; Show again drops the line |
| Remove from this login | copies the entry into `$FLEET_HOME/removed-servers.json` (mode 600: an entry can hold a token), then `claude mcp remove <name> -s user` with `CLAUDE_CONFIG_DIR` set to the login | Removed by Fleet lists it; Add back writes the copy into the login's `.claude.json` |
| Sign in… | nothing: it shows the steps (`/mcp` in a session of that login, or claude.ai's Connectors for a connector) | |
| Leave it | nothing: shown first for a server whose address is on this computer, which answers only while its app runs | |

Hiding uses `deniedMcpServers`, never a `permissions.deny` rule: measured with `claude -p --output-format stream-json
--verbose` and `--settings`, the init event still listed a not-signed-in server under `"permissions": {"deny":
["mcp__<server>"]}` (32 servers) and dropped it under `"deniedMcpServers": [{"serverName": "<display name>"}]` (30).
Add back edits `.claude.json` itself (a fresh read, refused when the name is back; an atomic write that keeps the
file's mode) because `claude mcp add-json <name> -` refuses stdin inside a Claude Code session, and an entry on the
command line would show its token to `ps`.

The suggestions card above the table is derived on every read: for each profile whose preferred start command
(`prefer` in profiles.json) uses a login, the servers that need a sign-in there, as a tick list to stage (names in
`cleanup.keep` start unticked, with its `why`); server entries that failed in every login that lists them; and entries
that need a sign-in while another login has a server of the same name (prefix, case and punctuation aside) signed in.
Every change waits in the bar, said in plain words with how to undo it after Save; what it writes where shows under
Details. A staged label or button takes its change back when pressed again; every staged button reads "Staged · undo". On a narrow screen the bar folds to its
count, Revert and Save, and "Show the N changes" opens the list. Nothing is written before Save. Each change in a
Save stands alone, so a refused one is reported and the rest still happen. The page sends only names: a profile, a
login, a server, or a removed entry's id.

    "cleanup": {"keep": {"office": {"names": ["claude.ai Calendar"], "why": "work may need it"}}}

## Clusters

A spec names the cluster, one permission mode and the members; exactly one member has `role: manager`.

```json
{ "name": "today-x", "permission_mode": "auto",
  "members": [
    {"short": "manager", "role": "manager", "folder": "~/a", "task": "..."},
    {"short": "346", "folder": "~/b", "account": "~/.claude-a", "ticket": "ABC-346", "task": "..."} ] }
```

Each member starts as `claude --bg --name <cluster>-<short> --permission-mode <mode> --settings <json>
"<preamble + task>"`, with its folder as the working folder. The account is `CLAUDE_CONFIG_DIR`, except that the
default account `~/.claude` runs with the variable unset (gate G1). The settings are `FLEET_HOME`,
`crossSessionInbound: accept` and `worktree.bgIsolation: none`, because members write to real checkouts. The id is
found by a bounded wait of at most 10 s for that one start.

`cluster start` refuses an existing cluster name, a short name used twice, a folder the account does not trust, a
name a live session already has, and a project that sets `crossSessionInbound: hold`. It checks all of them before
it starts anything. One cluster has one permission mode, because a receiver holds a message from a sender in a
different mode. One cluster stays inside one group of linked account folders.

## State

| Fact | Source |
|---|---|
| Running, state, pid, folder, exact id | `claude agents --json`, run once per account folder the records name and merged by `sessionId` |
| Doing now, files, branch, reports | the member's transcript |
| Its tab | Ghostty's terminals and `ps` |

The list is shared only between account folders whose `jobs` and `sessions` are links, so each distinct folder is
asked. Each account folder runs its own daemon (gate G1), and linked folders list the same sessions.

`$FLEET_HOME/clusters/<name>.json` is the one record: the spec plus `sessionId`, `id` and `started_at` per member.
Only `start`, `add` and `end` write it. `clusters/<name>/<short>.facts.json` holds file paths, the branch, the repo,
times, the byte offset read to and, for the manager only, its inbox socket. It never holds prompt or answer text.
Only the member's own hook writes it, so no lock is needed, and it can be rebuilt from the transcript.
`clusters/<name>/brief.json` holds the time of the last brief.

## Names

A session with no name is hard to find again in `/resume` (12 December 2026). Claude Code keeps a session's name in
`custom-title.json` beside its transcript, with `by` saying who set it: `user` for `/rename`, `hook` for a hook. The
UserPromptSubmit hook (`hooks/name.sh`, `fleet_name.py`) does three things, and never fails or slows a prompt:

1. **Asks.** An interactive session (`CLAUDE_CODE_ENTRYPOINT=cli`) with no name gets a line of context from its 3rd
   prompt asking Claude to run `fleet name "<3 to 6 words>"` that say what the session works on, again every 3
   prompts, at most 3 times. The line gives the plugin's own `bin/fleet` by its full path, because a `fleet` on `PATH`
   can be an older install without `name` (14 December 2026). A title Claude Code made itself (`by: auto`, the first
   prompt cut short, "(Branch)" on a branch) is not a name: such a session is asked at its next prompt, however old.
2. **Hands over.** `fleet name` stores the name in `$FLEET_HOME/names/<session>.json`; the hook returns it as
   `sessionTitle` at the next prompt, and Claude Code saves it with `by: hook`.
3. **Checks again once.** A session named by a hook is asked on its 25th prompt whether the name still fits, because
   work moves. A name the user gave is never touched.

The hook counts prompts in the same file, so it never reads the transcript. Background and headless sessions are
never asked. `FLEET_NO_NAME=1` turns the naming off; the same hook still keeps the `fleet` command on the newest plugin. The old index's naming hook (claude-annotate, 24 November 2026) went with
the index on 9 December; this is its smaller successor.

## Watcher

The Stop and SessionEnd hook reads `session_id`, looks for it in `clusters/*.json`, and exits 0 at once for a
non-member. For a member it starts a detached child that reads only what the transcript gained since the saved
offset, then exits 0. `fleet cluster show` and the page read the same way, on the spot, for members that are
working, without saving.

| Field | How |
|---|---|
| state | `working`/`busy` → working; `blocked`/`waiting` → waiting (on its user); `done`; `failed`; `idle`; in the record but in no list → gone; the list did not answer → unknown |
| quiet | Age of the transcript file while working (`quiet_since`, `quiet_min`) |
| doing | Not stored. The newest tool call's name and target, else the first line of the last answer, cut to 120 characters |
| files | `file_path` of Edit, Write, MultiEdit and NotebookEdit calls, as real paths, with the last time |
| branch | The records' `gitBranch` |
| repo | One `git -C <folder> rev-parse --show-toplevel` in the hook's child |
| ticket | The record's `ticket`, else the first `[A-Z][A-Z0-9]+-\d+` in the branch |
| asked_at | The manager's newest successful SendMessage to `<cluster>-<short>`, or the member's newest message received from the manager |
| reported_at | The member's newest successful SendMessage to the manager's name or to its socket address, or the manager's newest message received from the member |
| owes | `asked_at` is newer than `reported_at` |
| overlaps | Same real file, same ticket, or same repo and branch; each with a one-sentence `what` |
| answer | The manager's newest answer after the last brief, `{at, text}`, read when drawn |

A SendMessage call is `tool_use` with `input.to` (a session name, or `uds:<socket>` when replying to a message). A
received message is a user record holding `<cross-session-message ... from-name="<name>">` (gate G4).

## Manager and broadcast

The manager is an ordinary background member. `skills/fleet/SKILL.md` teaches it five moves: start and end
members, answer from `fleet cluster show --json`, give work with one SendMessage per member, receive reports in
its inbox, and wait with `notify_when_idle`. Each member's first task starts with a three-line preamble.

Broadcast is the manager's own SendMessage, one per member; fleet stores no message. A busy member reads a
message only at its next tool round (measured 6 to 42 s), so a broadcast is not an interrupt. The only plain-code
send is `brief`, through `post()`, to the socket the manager's own Stop hook noted (gate G3).

## Step in

1. **Resolve.** The record gives `sessionId`, account folder and folder. `agents --json` for that account gives the
   exact 8-hex id and the kind. A name is never passed to `attach`, which accepts a name prefix.
2. **Dedupe.** One `osascript` lists every Ghostty terminal's `tty`; `ps -t <tty> -o command=` is searched for
   `claude attach <id>`. On a match: `select tab`, `focus`, `activate window`.
3. **Open.** Otherwise `new tab ... with configuration` (a new window when none is open): `command` is the absolute
   claude path with `attach <id>` (a scripted tab has no PATH), `initial working directory` the member's folder,
   `environment variables` `CLAUDE_CONFIG_DIR=<account folder>`; then the tab's `name override` is
   `<cluster>/<short>`.

`attach` adds a viewer; the background process stays the only writer. Fleet never runs `--resume` on a listed
session.

| Case | Result |
|---|---|
| Interactive, in a Ghostty tab | Focuses that tab, found by the session's tty |
| Interactive elsewhere | Exit 1: "open in another terminal (pid N)", or the tmux attach line |
| In the record, in no list | Exit 1: "not running", plus `claude --resume <full sessionId>` to run by hand |
| `agents --json` did not answer | Exit 1: "cannot read the session list"; never guesses |
| Not macOS, or no Ghostty, or `--print` | Prints the attach line, exit 0 |

## Gates (9 December 2026)

Each gate ran once with scratch sessions on a personal account (`~/.claude-second`, and the default account for
G4's manager), stopped and removed after. Claude Code 2.1.337 on Linux, 2.1.340 and Ghostty 1.4.0 on macOS.

| Gate | Command | Result |
|---|---|---|
| G1 account | `CLAUDE_CONFIG_DIR=~/.claude-second claude --bg --name flg1-probe ...`, then `/proc/<pid>/environ` of the session | Pass. The session process carries `CLAUDE_CONFIG_DIR=~/.claude-second`. Each account folder starts its own daemon, and linked folders list the same sessions. `CLAUDE_CONFIG_DIR=~/.claude` reads `~/.claude/.claude.json`, not `~/.claude.json`, so a trusted folder was refused: the default account runs with the variable unset. |
| G2 Ghostty | `osascript` on a macOS computer: `new tab in front window with configuration` (command `~/.local/bin/claude attach 02eebbb6`, no `CLAUDE_CONFIG_DIR`), `set name override of t`, then a tty match, `select tab`, `focus`, `activate window`, `close tab` | Pass. The tab attached and stayed attached (20 s); `ps -t ttys015` showed `claude attach 02eebbb6`; `select tab` and `focus` made it the selected tab; the name override read back. `attach` did not need `CLAUDE_CONFIG_DIR` (the folders are linked); fleet still sets it. |
| G3 socket | A Stop hook in `--settings` writing `CLAUDE_CODE_MESSAGING_SOCKET` | Pass. The hook saw the session's socket (`/run/user/1001/cc-socks/<pid>.sock`). |
| G4 SendMessage | Manager (default account) and member (second account), both `bypassPermissions`, messaging each other | Pass. The sender's transcript has `tool_use` SendMessage with `input.to` (`flg-m1`, or `uds:<socket>` when it replied); the receiver's has a user record with `<cross-session-message from="uds:..." from-name="flg-manager">`. Messages crossed the two account folders. A send to a name not yet running failed with `success: false`. |
| G5 resume | `claude stop e66fb751`, then `claude --bg --resume <full id> "..."` | Fail. It printed "session e66fb751 is already running in the background, so this started a copy as 5d763847". Restarting a stopped member stays out of scope. `claude agents --json --all` lists a stopped session with no pid. |
| G6 fail open | env's `_resume <sid>` and `_guard` with `CLAUDE_FLEET_PLUGIN_DIR` pointing at an empty folder | Pass. Both exit 0 and print nothing. |
| G7 speed | `fleet_watch.records` and `gain` on the largest personal transcript | Pass. 75,846,939 bytes, 3,863 records, read and folded in 0.27 s; "doing now" in 0.002 s. The largest transcript on the computer is 290 MB, about 1 s at that rate, inside the hook's 5 s even before the detached child. |

Also checked: env's launcher keeps a preset `CLAUDE_CONFIG_DIR` (`libexec/claude/launch:383-401`). Only the pair
`bypassPermissions`/`bypassPermissions` was tried for messaging; a cluster uses one mode, so no other pair occurs.

## Found in the live smoke (9 December 2026)

A two-member scratch cluster was started, shown, printed for `open`, and ended with `--rm` on a computer where
`FLEET_CLAUDE_BIN` is the owner's launcher.

- **`claude stop` must run on the session's own account folder.** Run from a shell set to another account folder,
  the stop reached another daemon, and the session's own daemon started it again as a `--resume` process that no
  list showed. Fleet runs `stop` and `rm` with each member's own `CLAUDE_CONFIG_DIR`; `cluster end` left no process.
- **A launcher in `FLEET_CLAUDE_BIN` may override the permission mode.** The owner's launcher prepends
  `--dangerously-skip-permissions`, so a member asked for `--permission-mode default` ran as `bypassPermissions`.
  Every member goes through the same launcher, so they still share one mode.
- **An owner-guard hook from the old session index blocks a member's first prompt** ("UserPromptSubmit operation
  blocked by hook"). Clusters need that hook removed from the account's settings.
