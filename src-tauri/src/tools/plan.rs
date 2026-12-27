//! Builds the one command that installs, updates or removes a tool.
//!
//! A command is made here from an allowlisted tool, an action and what was found
//! on the target. It never contains text from the UI or from release data. The
//! text shown to the user is rendered from the command that runs, so the two
//! cannot differ.
//!
//! Update and uninstall always use the way the copy was installed. When that is
//! not proven there is no command: another package manager would change another copy.
//!
//! The facts about each tool, with their sources, are in `catalog.rs`.

use super::catalog::{github_releases, Brew, ByHand, Tool, ToolGroup};
use super::latest::Source;
use super::version::{parse_version, SemVer};
use super::{InstallMethod, ToolActionKind, ToolActionPlan, ToolActionPlans, ToolId};

mod install;
mod origin;

use install::*;
pub use origin::*;

pub const BEADS_INSTALL_SCRIPT: &str = "set -o pipefail; curl -fsSL https://raw.githubusercontent.com/gastownhall/beads/main/scripts/install.sh | bash";
/// The commands of https://openspec.dev/docs/installation. They need no Node.js.
pub const OPENSPEC_INSTALL_SCRIPT: &str =
    "set -o pipefail; curl -fsSL https://openspec.dev/cli/install.sh | sh";
const OPENSPEC_INSTALL_POWERSHELL: &str = "irm https://openspec.dev/cli/install.ps1 | iex";

/// Unpacks Node.js into `~/.local`, from where `npm install -g` also works without an
/// administrator. The new copy has to run before the old one is replaced. In the index, the
/// tenth column names the versions with long-term support.
pub const NODE_INSTALL_SCRIPT: &str = r#"set -euo pipefail
case "$(uname -s)" in Darwin) os=darwin ;; *) os=linux ;; esac
case "$(uname -m)" in
  x86_64 | amd64) cpu=x64 ;;
  arm64 | aarch64) cpu=arm64 ;;
  *) echo "nodejs.org has no download for this processor." >&2; exit 1 ;;
esac
work=$(mktemp -d)
trap 'rm -rf "$work"' EXIT
cd "$work"
site=https://nodejs.org/dist
curl -fsSL "$site/index.tab" -o index
version=$(awk -F '\t' '$1 ~ /^v[0-9]/ && $10 != "-" && !done { print $1; done = 1 }' index)
name=node-$version-$os-$cpu
curl -fsSLO "$site/$version/$name.tar.gz"
curl -fsSL "$site/$version/SHASUMS256.txt" -o sums
grep " $name.tar.gz\$" sums >sum
if command -v sha256sum >/dev/null; then sha256sum -c sum; else shasum -a 256 -c sum; fi
tar -xzf "$name.tar.gz"
"$name/bin/node" --version
mkdir -p "$HOME/.local"
rm -rf "$HOME/.local/lib/node_modules/npm"
(cd "$name" && tar -cf - bin include lib share) | tar -xf - -C "$HOME/.local""#;

/// Homebrew's own command. On Linux it needs a compiler and a few programs first.
const BREW_INSTALL: &str = r#"/bin/bash -c "$(curl -fsSL https://raw.githubusercontent.com/Homebrew/install/HEAD/install.sh)""#;

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum TargetOs {
    Linux,
    MacOs,
    Windows,
}

impl TargetOs {
    pub fn as_str(self) -> &'static str {
        match self {
            Self::Linux => "linux",
            Self::MacOs => "macos",
            Self::Windows => "windows",
        }
    }

    pub fn display_name(self) -> &'static str {
        match self {
            Self::Linux => "Linux",
            Self::MacOs => "macOS",
            Self::Windows => "Windows",
        }
    }
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub struct TargetPlatform {
    pub os: TargetOs,
    pub arch: String,
    /// Commands run as the administrator there, so that packages of the distribution need no
    /// password. Homebrew refuses to run like this.
    pub root: bool,
    pub home: Option<String>,
    /// The version of the Node.js that runs tools from npm. `None` when it is not known.
    pub node: Option<SemVer>,
    /// Where `npm install -g` puts tools. `None` when it is not known.
    pub npm: Option<NpmFolder>,
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub struct NpmFolder {
    pub path: String,
    pub writable: bool,
}

/// Where commands are planned for, and the package managers that are there.
#[derive(Debug, Clone)]
pub struct ToolSet {
    pub platform: TargetPlatform,
    pub managers: Vec<String>,
}

impl TargetPlatform {
    pub fn new(os: TargetOs, arch: &str) -> Self {
        Self {
            os,
            arch: arch.into(),
            root: false,
            home: None,
            node: None,
            npm: None,
        }
    }

    /// Where npm can put a new tool when it may not write to its own folder, as with the
    /// Node.js of a Linux distribution. BeadSpec+ looks for tools there on every computer.
    fn other_npm_folder(&self) -> Option<String> {
        let npm = self.npm.as_ref()?;
        let home = self.home.as_deref()?;
        let is_plain = home.starts_with('/') && !home.chars().any(char::is_control);
        (!npm.writable && is_plain).then(|| format!("{}/.local", home.trim_end_matches('/')))
    }

    /// Why this Node.js cannot run the tool.
    pub fn node_problem(&self, tool: &Tool) -> Option<String> {
        let (needs, node) = (tool.node.as_ref()?, self.node.as_ref()?);
        (!needs.fits(node)).then(|| {
            format!(
                "{} needs Node.js {}. The one found here is {node}.",
                tool.name, needs.text
            )
        })
    }
}

/// The copy of a tool that was found on the target.
#[derive(Debug, Clone, Copy, Default)]
pub struct InstalledCopy<'a> {
    /// Where the shell finds it.
    pub path: &'a str,
    /// The file behind any links, when it could be resolved.
    pub real_path: Option<&'a str>,
    /// The file behind links to its folder. On Windows it can be a small file that starts
    /// `real_path`.
    pub start_path: Option<&'a str>,
    /// The distribution package that owns the file, as `apt:gh` or `dnf:gh`, and the
    /// addresses of the repositories that offer it.
    pub owner: Option<&'a str>,
    pub version: Option<&'a str>,
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub enum ExecutablePlan {
    /// A program with literal arguments; no shell reads them.
    Argv { program: String, args: Vec<String> },
    /// A fixed script for `bash -c`.
    Bash { script: &'static str },
    /// Nothing to run here. `command` is what the maker documents, for the user to copy.
    Unsupported {
        reason: String,
        command: Option<String>,
    },
}

impl ExecutablePlan {
    /// The command as a person would type it.
    pub fn preview(&self) -> String {
        match self {
            Self::Argv { program, args } => std::iter::once(program)
                .chain(args)
                .map(|part| quote_if_needed(part))
                .collect::<Vec<_>>()
                .join(" "),
            Self::Bash { script } => (*script).into(),
            Self::Unsupported { .. } => String::new(),
        }
    }
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub struct BuiltPlan {
    pub plan: ToolActionPlan,
    pub executable: ExecutablePlan,
}

fn quote_if_needed(value: &str) -> String {
    let plain = |c: u8| c.is_ascii_alphanumeric() || b"/._-@:=+".contains(&c);
    // Windows shells take a backslash as it is.
    let windows_path = value.as_bytes().get(1..3) == Some(b":\\");
    if !value.is_empty()
        && value
            .bytes()
            .all(|c| plain(c) || (windows_path && c == b'\\'))
    {
        value.into()
    } else {
        crate::wsl::quote_posix(value)
    }
}

fn has_pm(package_managers: &[String], name: &str) -> bool {
    package_managers.iter().any(|pm| pm == name)
}

pub(super) fn method_label(method: InstallMethod) -> &'static str {
    match method {
        InstallMethod::Homebrew => "Homebrew",
        InstallMethod::Npm => "npm",
        InstallMethod::Bun => "Bun",
        InstallMethod::Pnpm => "pnpm",
        InstallMethod::Yarn => "Yarn",
        InstallMethod::Winget => "winget",
        InstallMethod::Scoop => "Scoop",
        InstallMethod::Apt => "apt",
        InstallMethod::Dnf => "dnf",
        InstallMethod::Own => "Its own update command",
        InstallMethod::Go => "Go",
        InstallMethod::Binary => "Direct download",
        InstallMethod::Unknown => "By hand",
    }
}

/// These can install any version again.
pub fn can_go_back(method: InstallMethod) -> bool {
    matches!(
        method,
        InstallMethod::Npm | InstallMethod::Bun | InstallMethod::Pnpm | InstallMethod::Yarn
    )
}

fn argv(program: &str, args: &[&str]) -> ExecutablePlan {
    ExecutablePlan::Argv {
        program: program.into(),
        args: args.iter().map(|arg| (*arg).into()).collect(),
    }
}

fn unsupported(reason: impl Into<String>) -> ExecutablePlan {
    ExecutablePlan::Unsupported {
        reason: reason.into(),
        command: None,
    }
}

pub fn build_all_plans(
    tool: ToolId,
    platform: &TargetPlatform,
    package_managers: &[String],
    copy: Option<InstalledCopy>,
    previous: Option<&str>,
) -> ToolActionPlans {
    let plan = |action| build_plan(tool, action, platform, package_managers, copy, previous).plan;
    let mut installs = install_plans(tool, platform, package_managers)
        .into_iter()
        .map(|built| built.plan);
    ToolActionPlans {
        install: installs
            .next()
            .unwrap_or_else(|| plan(ToolActionKind::Install)),
        other_installs: installs.collect(),
        update: plan(ToolActionKind::Update),
        uninstall: plan(ToolActionKind::Uninstall),
        restore: Some(plan(ToolActionKind::Restore)).filter(|plan| plan.supported),
    }
}

/// `previous` is the version before the last update that BeadSpec+ made.
pub fn build_plan(
    tool: ToolId,
    action: ToolActionKind,
    platform: &TargetPlatform,
    package_managers: &[String],
    copy: Option<InstalledCopy>,
    previous: Option<&str>,
) -> BuiltPlan {
    let (method, mut executable) = match (action, copy) {
        (ToolActionKind::Install, _) => install_ways(tool, platform, package_managers)
            .into_iter()
            .next()
            .unwrap_or_else(|| no_way_to_install(tool, platform, package_managers)),
        (_, None) => (
            InstallMethod::Unknown,
            unsupported(format!("{} is not installed here.", tool.tool().name)),
        ),
        (_, Some(copy)) => {
            let origin = origin(tool, Some(copy));
            let change = Change {
                id: tool,
                action,
                origin,
                platform,
                package_managers,
                copy,
                previous,
            };
            (origin.method, change.build())
        }
    };
    let from_npm = method == InstallMethod::Npm && action == ToolActionKind::Update;
    if from_npm && has_pm(package_managers, "npm") {
        if let Some(problem) = platform.node_problem(tool.tool()) {
            executable = unsupported(problem);
        }
    }
    describe(tool, action, method, platform, executable)
}

/// All commands that install the tool here, the usual one first.
pub fn install_plans(
    tool: ToolId,
    platform: &TargetPlatform,
    package_managers: &[String],
) -> Vec<BuiltPlan> {
    install_ways(tool, platform, package_managers)
        .into_iter()
        .map(|(method, command)| describe(tool, ToolActionKind::Install, method, platform, command))
        .collect()
}

fn describe(
    tool: ToolId,
    action: ToolActionKind,
    method: InstallMethod,
    platform: &TargetPlatform,
    executable: ExecutablePlan,
) -> BuiltPlan {
    let label = match (method, action) {
        (InstallMethod::Own, ToolActionKind::Install) => "Its own installer",
        _ => method_label(method),
    };
    let (supported, manual_command, notes) = match &executable {
        ExecutablePlan::Unsupported { reason, command } => {
            (false, command.clone(), vec![reason.clone()])
        }
        _ => {
            let mut notes = notes(tool, action, method);
            let folder = platform.other_npm_folder();
            if let (ToolActionKind::Install, InstallMethod::Npm, Some(folder)) =
                (action, method, folder)
            {
                notes.insert(
                    0,
                    format!(
                        "npm may not write to its own folder here. This puts {} into {folder}, which needs no administrator rights.",
                        tool.tool().name
                    ),
                );
            }
            (true, None, notes)
        }
    };
    let needs_first = match action {
        _ if supported => None,
        ToolActionKind::Install => requirement(tool, platform),
        ToolActionKind::Update
            if method == InstallMethod::Npm && platform.node_problem(tool.tool()).is_some() =>
        {
            Some(ToolId::Node)
        }
        _ => None,
    };
    BuiltPlan {
        plan: ToolActionPlan {
            action,
            supported,
            method,
            method_label: label.into(),
            command_preview: executable.preview(),
            manual_command,
            needs_first: needs_first.map(|id| id.as_str().into()),
            notes,
        },
        executable,
    }
}

fn brew_command(verb: &str, brew: &Brew) -> ExecutablePlan {
    if brew.cask {
        argv("brew", &[verb, "--cask", brew.name])
    } else {
        argv("brew", &[verb, brew.name])
    }
}

/// Installs `version` of a global package, or removes the package. `folder` is for npm, when
/// its own folder is not the right one.
fn javascript_command(
    tool: &Tool,
    method: InstallMethod,
    package: &str,
    version: Option<&str>,
    folder: Option<&str>,
) -> ExecutablePlan {
    let (program, add, remove): (&str, &[&str], &[&str]) = match method {
        InstallMethod::Bun => ("bun", &["add", "-g"], &["remove", "-g"]),
        InstallMethod::Pnpm => ("pnpm", &["add", "-g"], &["remove", "-g"]),
        InstallMethod::Yarn => ("yarn", &["global", "add"], &["global", "remove"]),
        _ => ("npm", &["install", "-g"], &["uninstall", "-g"]),
    };
    let folder: Vec<&str> = folder.map_or_else(Vec::new, |folder| vec!["--prefix", folder]);
    match version {
        Some(version) => {
            let package = format!("{package}@{version}");
            argv(
                program,
                &[add, tool.npm_flags, &folder, &[&package]].concat(),
            )
        }
        None => argv(program, &[remove, &folder, &[package]].concat()),
    }
}

fn winget(verb: &str, id: &str) -> ExecutablePlan {
    let mut args = vec![verb, "--id", id, "--exact", "--source", "winget"];
    if verb != "uninstall" {
        args.push("--accept-package-agreements");
    }
    args.extend(["--accept-source-agreements", "--disable-interactivity"]);
    argv("winget", &args)
}

/// A change to the copy that was found, with the tool that installed it.
struct Change<'a> {
    id: ToolId,
    action: ToolActionKind,
    origin: Origin,
    platform: &'a TargetPlatform,
    package_managers: &'a [String],
    copy: InstalledCopy<'a>,
    previous: Option<&'a str>,
}

impl Change<'_> {
    fn build(&self) -> ExecutablePlan {
        let tool = self.id.tool();
        let method = self.origin.method;
        let update = self.action == ToolActionKind::Update;
        if self.action == ToolActionKind::Restore && !can_go_back(method) {
            return unsupported("BeadSpec+ cannot install an older version of this copy.");
        }
        if let Some(program) = manager_program(method) {
            if !has_pm(self.package_managers, program) {
                let manager = method_label(method);
                return unsupported(format!(
                    "{} was installed with {manager}, but {manager} was not found here.",
                    tool.name
                ));
            }
        }
        match method {
            InstallMethod::Homebrew => self.homebrew(update),
            InstallMethod::Npm | InstallMethod::Bun | InstallMethod::Pnpm | InstallMethod::Yarn => {
                let Some(package) = self.origin.package else {
                    return self.unknown();
                };
                let version = match self.action {
                    ToolActionKind::Update => Some("latest".to_owned()),
                    ToolActionKind::Restore => match self.previous.and_then(parse_version) {
                        Some(version) => Some(version.to_string()),
                        None => return unsupported("The version before the update is not known."),
                    },
                    _ => None,
                };
                let folder = self.npm_folder();
                let command = |folder: Option<&str>| {
                    javascript_command(tool, method, package, version.as_deref(), folder)
                };
                let own = self.platform.npm.as_ref();
                match own.filter(|npm| method == InstallMethod::Npm && !npm.writable) {
                    // The folder of another Node.js is not known well enough to say this.
                    Some(npm) if folder.is_none() => ExecutablePlan::Unsupported {
                        reason: format!("{} is in {}, where only the administrator may write. The password cannot be typed in BeadSpec+, so run this command in a terminal.", tool.name, npm.path),
                        command: Some(format!("sudo {}", command(None).preview())),
                    },
                    _ => command(folder.as_deref()),
                }
            }
            InstallMethod::Winget => match self.origin.package {
                Some(id) => winget(if update { "upgrade" } else { "uninstall" }, id),
                None => self.unknown(),
            },
            InstallMethod::Scoop => match self.origin.package {
                Some(app) => argv("scoop", &[if update { "update" } else { "uninstall" }, app]),
                None => self.unknown(),
            },
            InstallMethod::Apt | InstallMethod::Dnf => self.distribution(update),
            // Its documentation says to delete the file. The path behind it shows that it is no link.
            InstallMethod::Own
                if !update
                    && self.id == ToolId::Openspec
                    && self.copy.real_path == Some(self.copy.path)
                    && self.removable() =>
            {
                argv("rm", &["--", self.copy.path])
            }
            InstallMethod::Own => match &tool.own {
                // The file that was found, so that no other copy is changed.
                Some(own) if update => argv(self.copy.path, own.args),
                _ => self.by_hand("This copy came from the tool's own installer"),
            },
            InstallMethod::Binary if self.id == ToolId::Node => {
                if !update {
                    return ExecutablePlan::Unsupported {
                        reason: "Tools from npm need Node.js, so BeadSpec+ does not remove it. This command removes the copy in .local, but not the tools.".into(),
                        command: Some("rm -rf ~/.local/bin/{node,npm,npx} ~/.local/include/node ~/.local/lib/node_modules/npm".into()),
                    };
                }
                if !has_pm(self.package_managers, "curl") {
                    return needs_curl(tool, self.platform, self.package_managers);
                }
                ExecutablePlan::Bash {
                    script: NODE_INSTALL_SCRIPT,
                }
            }
            InstallMethod::Binary | InstallMethod::Go if !update && self.removable() => {
                argv("rm", &["--", self.copy.path])
            }
            // The script writes to /usr/local/bin or ~/.local/bin and nowhere else.
            InstallMethod::Binary
                if update
                    && self.id == ToolId::Bd
                    && self.platform.os != TargetOs::Windows
                    && !self.copy.path.contains("/.bd/bin/")
                    && has_pm(self.package_managers, "curl") =>
            {
                ExecutablePlan::Bash {
                    script: BEADS_INSTALL_SCRIPT,
                }
            }
            InstallMethod::Binary => self.by_hand("This copy was downloaded directly"),
            InstallMethod::Go => self.by_hand("This copy was built with Go"),
            InstallMethod::Unknown => self.unknown(),
        }
    }

    /// The folder of this copy, when npm would change a different one. That happens with more
    /// than one Node.js, and with tools that were put into `.local`.
    fn npm_folder(&self) -> Option<String> {
        let npm = self.platform.npm.as_ref()?;
        let real = self.copy.real_path?;
        let (folder, _) = real.split_once("/lib/node_modules/")?;
        // Volta has a folder for each tool and changes only its own.
        let is_other = self.origin.method == InstallMethod::Npm
            && !real.contains("/.volta/")
            && folder != npm.path
            && !folder.chars().any(char::is_control);
        is_other.then(|| folder.to_owned())
    }

    fn homebrew(&self, update: bool) -> ExecutablePlan {
        if self.platform.root {
            return unsupported("Homebrew cannot be used as the administrator (root). Connect with another user of that computer.");
        }
        // The old Beads tap called its package `bd`; it gets no new versions.
        let old_tap = self.id == ToolId::Bd
            && self
                .copy
                .real_path
                .is_some_and(|path| path.contains("/Cellar/bd/"));
        match (old_tap, update, self.origin.brew) {
            (true, true, _) => unsupported(
                "This copy came from the old Homebrew package `bd`, which gets no new versions. Uninstall it here, then install Beads again. Your issues stay.",
            ),
            (true, false, _) => argv("brew", &["uninstall", "bd"]),
            (_, _, None) => self.by_hand("BeadSpec+ has no command for this Homebrew package"),
            (_, true, Some(brew)) => brew_command("upgrade", brew),
            (_, false, Some(brew)) => brew_command("uninstall", brew),
        }
    }

    /// These need an administrator password, and BeadSpec+ runs commands without a terminal.
    fn distribution(&self, update: bool) -> ExecutablePlan {
        let name = self.id.tool().name;
        let manager = method_label(self.origin.method);
        let Some(package) = self.origin.package else {
            return self.official().unwrap_or_else(|| {
                self.by_hand("This copy belongs to a package of your Linux distribution")
            });
        };
        let zypper = distribution_manager(self.package_managers) == Some("zypper");
        let commands = match (self.origin.method, update) {
            (InstallMethod::Apt, true) => vec![
                "apt-get update".to_owned(),
                format!("apt-get install --only-upgrade {package}"),
            ],
            (InstallMethod::Apt, false) => vec![format!("apt-get remove {package}")],
            (_, true) if zypper => vec![format!("zypper update {package}")],
            (_, false) if zypper => vec![format!("zypper remove {package}")],
            (_, true) => vec![format!("dnf upgrade --refresh {package}")],
            (_, false) => vec![format!("dnf remove {package}")],
        };
        let reason = format!("{name} was installed with {manager}, which needs an administrator password. It cannot be typed in BeadSpec+, so run this command in a terminal.");
        as_administrator(self.platform, &commands, reason)
    }

    fn by_hand(&self, how: &str) -> ExecutablePlan {
        let verb = if self.action == ToolActionKind::Update {
            "Update"
        } else {
            "Remove"
        };
        unsupported(format!(
            "{how} ({}). {verb} it the same way it was installed, or see {}.",
            self.copy.path,
            self.id.tool().install_help
        ))
    }

    /// What the maker documents for an update of copies in this place.
    fn official(&self) -> Option<ExecutablePlan> {
        if self.action != ToolActionKind::Update {
            return None;
        }
        let path = unify(self.copy.path);
        let real = self.copy.real_path.map_or_else(|| path.clone(), unify);
        let hand = by_hand_entry(self.id.tool(), &path, &real)?;
        Some(ExecutablePlan::Unsupported {
            reason: hand.reason.into(),
            command: hand.command.map(str::to_owned),
        })
    }

    fn unknown(&self) -> ExecutablePlan {
        let tool = self.id.tool();
        let path = unify(self.copy.path);
        let real = self.copy.real_path.map_or_else(|| path.clone(), unify);
        if let Some(manager) = other_manager(&real).or(other_manager(&path)) {
            return self.by_hand(&format!(
                "This copy came from {manager}, for which BeadSpec+ has no commands"
            ));
        }
        if let Some(plan) = self.official() {
            return plan;
        }
        // An installer from winget and one from a web page leave the same files here.
        if let (true, Some(id), ToolActionKind::Update) =
            (path.contains("/program files"), tool.winget, self.action)
        {
            return ExecutablePlan::Unsupported {
                reason: format!("{} can come from winget or from a downloaded installer, and the files do not show which. If it came from winget, the command below updates it. If not, see {}.", tool.name, tool.install_help),
                command: Some(format!("winget upgrade --id {id} --source winget")),
            };
        }
        self.by_hand("BeadSpec+ cannot tell how this copy was installed")
    }

    /// Only a file with the tool's own name, in a folder for single programs, is
    /// deleted. A path from Settings can point at anything.
    fn removable(&self) -> bool {
        let path = self.copy.path;
        let Some((folder, file)) = path.rsplit_once('/') else {
            return false;
        };
        self.platform.os != TargetOs::Windows
            && path.starts_with('/')
            && !path.chars().any(char::is_control)
            && !path.split('/').any(|part| part == "..")
            && file == self.id.tool().binary
            && (in_user_bin(path) || folder.ends_with("/go/bin"))
    }
}

/// The program that a method needs, as `package_managers` lists it.
fn manager_program(method: InstallMethod) -> Option<&'static str> {
    Some(match method {
        InstallMethod::Homebrew => "brew",
        InstallMethod::Npm => "npm",
        InstallMethod::Bun => "bun",
        InstallMethod::Pnpm => "pnpm",
        InstallMethod::Yarn => "yarn",
        InstallMethod::Winget => "winget",
        InstallMethod::Scoop => "scoop",
        _ => return None,
    })
}

/// What a person should know before they agree.
fn notes(id: ToolId, action: ToolActionKind, method: InstallMethod) -> Vec<String> {
    use ToolActionKind::{Restore, Uninstall, Update};
    let mut notes: Vec<String> = Vec::new();
    let mut say = |note: &str| notes.push(note.to_owned());

    if id == ToolId::Node && method == InstallMethod::Binary {
        say("This downloads the newest version of Node.js with long-term support from nodejs.org, compares it with the published checksum and unpacks it into .local in your home folder. No administrator rights are needed.");
    }
    if id == ToolId::Bd && method == InstallMethod::Binary && action != Uninstall {
        say("This downloads a script from the Beads project on GitHub and runs it straight away. The script checks the download before it installs it.");
        say("It installs to /usr/local/bin if you may write there, otherwise to .local/bin in your home folder. It asks for administrator rights (sudo) only if it cannot write to either.");
    }
    if (id, method) == (ToolId::Openspec, InstallMethod::Own) && action != Uninstall {
        say("This downloads the install script of OpenSpec and runs it straight away. The script checks the program that it downloads before it installs it.");
        say("The program needs no Node.js and no administrator rights. A new copy goes to .local/bin in your home folder, on Windows to AppData\\Local\\Programs\\openspec.");
    }
    if method == InstallMethod::Winget && action != Uninstall {
        say("This accepts the licence terms of winget and of the package for you.");
    }
    if id.tool().group == ToolGroup::Requirement {
        if method == InstallMethod::Winget && action != Uninstall {
            say("Windows can ask for permission in a window of its own.");
        }
        if action == Uninstall {
            say("Other programs can need this one and stop working without it.");
        }
    }
    match (id, action) {
        (ToolId::Bd, Update) => say("Back up important projects first: a new version can change how issues are stored. Reopen your project afterwards."),
        (ToolId::Bd, Restore) => say("An older version may not be able to read issues that a newer one has stored in a new way."),
        (ToolId::Gc, Update) => say("Homebrew also updates Beads (bd) when needed. Run `gc start` for each city afterwards."),
        (ToolId::Gc, Uninstall) => say("First stop your cities with `gc stop`, then run `gc supervisor uninstall`. Otherwise its background service stays behind."),
        _ => {}
    }
    if action != Uninstall && can_go_back(method) {
        if let Some(node) = &id.tool().node {
            let disk = if id == ToolId::Gitnexus {
                "Uses about 1.9 GB of disk space and needs"
            } else {
                "Needs"
            };
            say(&format!("{disk} Node.js {}.", node.text));
        }
    }
    if action == Update {
        say(if can_go_back(method) {
            "BeadSpec+ can install the old version again afterwards."
        } else {
            "BeadSpec+ cannot go back to the old version of this copy."
        });
    }
    if action == Uninstall {
        say("This removes only the program. Your projects, issues, plans and settings stay.");
        if method == InstallMethod::Homebrew {
            say("Homebrew also removes programs that it installed only for this one, which can include Beads (bd) and Dolt.");
        }
    }
    notes
}

#[cfg(test)]
mod tests;
