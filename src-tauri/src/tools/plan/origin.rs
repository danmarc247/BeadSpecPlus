//! Which package manager, or which person, put a copy of a tool on a computer.
use super::*;

/// How a copy was installed, and what the installer calls it.
#[derive(Debug, Clone, Copy)]
pub struct Origin {
    pub method: InstallMethod,
    /// The name that the installer's commands take. Never text from the target.
    pub(super) package: Option<&'static str>,
    pub(super) brew: Option<&'static Brew>,
    /// Where copies like this one get their new versions.
    pub latest: Option<Source>,
}

impl Origin {
    fn new(method: InstallMethod, package: Option<&'static str>, latest: Option<Source>) -> Self {
        Self {
            method,
            package,
            brew: None,
            latest,
        }
    }
}

/// Lower case with forward slashes, so that one rule fits all systems.
pub(super) fn unify(path: &str) -> String {
    path.replace('\\', "/").to_ascii_lowercase()
}

/// `$` at the end means that the path ends there, `=` in front the whole path.
pub(super) fn has_mark(path: &str, marks: &[&str]) -> bool {
    marks.iter().any(
        |mark| match (mark.strip_prefix('='), mark.strip_suffix('$')) {
            (Some(whole), _) => path == whole,
            (_, Some(end)) => path.ends_with(end),
            _ => path.contains(mark),
        },
    )
}

/// Managers that keep versions of many programs. BeadSpec+ has no command for them.
pub(super) fn other_manager(path: &str) -> Option<&'static str> {
    [
        ("/nix/store/", "Nix"),
        ("/.nix-profile/", "Nix"),
        ("/mise/", "mise"),
        ("/.asdf/", "asdf"),
        ("/chocolatey/", "Chocolatey"),
    ]
    .into_iter()
    .find_map(|(part, name)| path.contains(part).then_some(name))
}

/// Work out how a copy was installed. Only the resolved path and the package database are
/// proof: npm and Homebrew both put links in `/opt/homebrew/bin` and `/usr/local/bin`.
pub fn origin(id: ToolId, copy: Option<InstalledCopy>) -> Origin {
    let tool = id.tool();
    let unknown = Origin::new(InstallMethod::Unknown, None, tool.latest);
    let Some(copy) = copy else {
        return unknown;
    };
    let path = unify(copy.path);
    let real = copy.real_path.map_or_else(|| path.clone(), unify);
    let either = |part: &str| real.contains(part) || path.contains(part);

    if other_manager(&real).or(other_manager(&path)).is_some() {
        return unknown;
    }
    for (folder, cask) in [("/cellar/", false), ("/caskroom/", true)] {
        let Some((_, rest)) = real.split_once(folder) else {
            continue;
        };
        let name = rest.split('/').next().unwrap_or_default();
        let brew = tool
            .brew
            .iter()
            .find(|brew| brew.cask == cask && brew.folder == name);
        return Origin {
            method: InstallMethod::Homebrew,
            package: brew.map(|brew| brew.name),
            brew,
            latest: brew.map_or(tool.latest, |brew| Some(brew.latest)),
        };
    }
    let start = copy.start_path.map_or_else(|| path.clone(), unify);
    if let Some(origin) = javascript_origin(tool, &path, &start, &real) {
        return origin;
    }
    if either("/scoop/") {
        let app = [&real, &path].into_iter().find_map(|path| {
            let (_, rest) = path.split_once("/scoop/apps/")?;
            rest.split('/').next()
        });
        return match tool.scoop {
            Some((bucket, name)) if app.is_none_or(|app| app == name) => Origin::new(
                InstallMethod::Scoop,
                Some(name),
                Some(Source::Scoop { bucket, app: name }),
            ),
            _ => unknown,
        };
    }
    if either("/winget/") {
        let folder = real
            .split_once("/winget/packages/")
            .and_then(|(_, rest)| rest.split('/').next());
        return match tool.winget {
            Some(name)
                if folder.is_none_or(|folder| {
                    folder.starts_with(&format!("{}_", name.to_ascii_lowercase()))
                }) =>
            {
                Origin::new(
                    InstallMethod::Winget,
                    Some(name),
                    Some(Source::Winget(name)),
                )
            }
            _ => unknown,
        };
    }
    let mut owner = copy.owner.unwrap_or_default().split_whitespace();
    if let Some((manager, package)) = owner.next().and_then(|name| name.split_once(':')) {
        let method = match manager {
            "apt" => InstallMethod::Apt,
            "dnf" => InstallMethod::Dnf,
            _ => return unknown,
        };
        let package = tool.distro.iter().find(|entry| entry.name == package);
        // A distribution decides itself which version it offers, often an old one.
        let from_maker = match package {
            Some(package) => package
                .only_from
                .is_none_or(|maker| owner.any(|repository| repository.contains(maker))),
            // Such as a package that was downloaded from the maker.
            None => by_hand_entry(tool, &path, &real).is_some(),
        };
        let latest = tool.latest.filter(|_| from_maker);
        return Origin::new(method, package.map(|package| package.name), latest);
    }
    if tool
        .own
        .as_ref()
        .is_some_and(|own| has_mark(&real, own.marks))
    {
        let latest = match (id, copy.version.and_then(parse_version)) {
            // `opencode upgrade` stays on version 1, which has a package of its own.
            (ToolId::Opencode, Some(version)) if version.major < 2 => {
                Some(Source::Npm("opencode-ai"))
            }
            (ToolId::Openspec, _) => Some(github_releases("Fission-AI/OpenSpec")),
            _ => tool.latest,
        };
        return Origin::new(InstallMethod::Own, None, latest);
    }
    // Where the script above puts it. nvm and others only have a link there.
    if id == ToolId::Node && real.ends_with("/.local/bin/node") {
        return Origin::new(InstallMethod::Binary, None, tool.latest);
    }
    if matches!(id, ToolId::Bd | ToolId::Gc) {
        if path.contains("/go/bin/") {
            return Origin::new(InstallMethod::Go, None, tool.latest);
        }
        if in_user_bin(&path) || path.contains("/appdata/local/programs/") {
            return Origin::new(InstallMethod::Binary, None, tool.latest);
        }
    }
    unknown
}

/// What the maker documents for copies in this place.
pub(super) fn by_hand_entry(tool: &Tool, path: &str, real: &str) -> Option<&'static ByHand> {
    tool.by_hand
        .iter()
        .find(|hand| has_mark(real, hand.marks) || has_mark(path, hand.marks))
}

/// npm, bun, pnpm and Yarn. `None` when none of them installed the copy.
pub(super) fn javascript_origin(
    tool: &Tool,
    path: &str,
    start: &str,
    real: &str,
) -> Option<Origin> {
    let either = |part: &str| real.contains(part) || path.contains(part);
    let method = if either("/.bun/") {
        InstallMethod::Bun
    } else if either("/pnpm/") || either("/.pnpm/") {
        InstallMethod::Pnpm
    } else if either("/yarn/") || either("/.yarn/") {
        InstallMethod::Yarn
    } else if real.contains("/lib/node_modules/") || path.contains("/.volta/") {
        InstallMethod::Npm
    } else {
        // On Windows npm puts `tool.cmd` next to its own node_modules. The one of a single
        // project has its commands inside of node_modules. nvm-windows, fnm and Scoop have a
        // link to this folder on `PATH`, so the folder behind it counts.
        let folder = start.rsplit_once('/')?.0;
        real.starts_with(&format!("{folder}/node_modules/"))
            .then_some(InstallMethod::Npm)?
    };
    let package = if real.contains("/node_modules/") {
        tool.npm
            .iter()
            .find(|name| real.contains(&format!("/node_modules/{name}/")))
    } else {
        // Some of them start tools through a small file of their own.
        tool.npm.first().filter(|_| tool.npm.len() == 1)
    };
    let Some(package) = package.copied() else {
        return Some(Origin::new(InstallMethod::Unknown, None, tool.latest));
    };
    Some(Origin::new(
        method,
        Some(package),
        Some(Source::Npm(package)),
    ))
}

/// Folders where people and install scripts put single programs. Distribution
/// packages use `/usr/bin`, which only the package manager may change.
pub(super) fn in_user_bin(path: &str) -> bool {
    let folder = path.rsplit_once('/').map_or("", |(folder, _)| folder);
    folder == "/usr/local/bin" || folder.ends_with("/.local/bin") || folder.ends_with("/.bd/bin")
}
