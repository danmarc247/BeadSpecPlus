//! The ways to install a tool that is missing, and what it needs first.
use super::*;

/// What makes it possible to install a tool that has no command here.
pub(super) fn requirement(id: ToolId, platform: &TargetPlatform) -> Option<ToolId> {
    let tool = id.tool();
    let brew = !tool.brew.is_empty() && platform.os != TargetOs::Windows && !platform.root;
    match id {
        // These need a program of the system, which their own texts name.
        ToolId::Bd | ToolId::Node | ToolId::Git | ToolId::Brew => None,
        // OpenSpec has its own standalone installer needing only curl; Node.js is only needed when
        // npm is present with an incompatible Node.js version and curl is missing.
        ToolId::Openspec => platform.node_problem(tool).map(|_| ToolId::Node),
        _ if !tool.npm.is_empty() => Some(ToolId::Node),
        // On Linux the maker's own command needs less than Homebrew does.
        _ if brew && (platform.os == TargetOs::MacOs || tool.terminal.is_empty()) => {
            (id != ToolId::Gh || platform.os == TargetOs::MacOs).then_some(ToolId::Brew)
        }
        _ => None,
    }
}

/// The package manager of the Linux distribution, as `package_managers` lists it.
pub(super) fn distribution_manager(package_managers: &[String]) -> Option<&'static str> {
    ["apt-get", "dnf", "zypper"]
        .into_iter()
        .find(|name| has_pm(package_managers, name))
}

/// Commands of the distribution. The administrator runs them without a question. Others need
/// a password, which only a terminal can ask for.
pub(super) fn as_administrator(
    platform: &TargetPlatform,
    commands: &[String],
    reason: String,
) -> ExecutablePlan {
    if platform.root {
        let commands: Vec<String> = commands
            .iter()
            .map(|command| {
                command
                    .replacen("apt-get install", "apt-get install -y", 1)
                    .replacen("apt-get remove", "apt-get remove -y", 1)
                    .replacen("dnf ", "dnf -y ", 1)
                    .replacen("zypper ", "zypper --non-interactive ", 1)
            })
            .collect();
        let script = format!(
            "export DEBIAN_FRONTEND=noninteractive; {}",
            commands.join(" && ")
        );
        return argv("sh", &["-c", &script]);
    }
    let commands: Vec<String> = commands
        .iter()
        .map(|command| format!("sudo {command}"))
        .collect();
    ExecutablePlan::Unsupported {
        reason,
        command: Some(commands.join(" && ")),
    }
}

pub(super) fn distribution_install(manager: &str, packages: &str) -> Vec<String> {
    if manager == "apt-get" {
        vec![
            "apt-get update".into(),
            format!("apt-get install {packages}"),
        ]
    } else {
        vec![format!("{manager} install {packages}")]
    }
}

/// Most servers have curl. Without it nothing can be downloaded.
pub(super) fn needs_curl(
    tool: &Tool,
    platform: &TargetPlatform,
    package_managers: &[String],
) -> ExecutablePlan {
    let reason = format!(
        "BeadSpec+ downloads {} with curl, which was not found here. Install curl first, then check again.",
        tool.name
    );
    let command = distribution_manager(package_managers).map(|manager| {
        let sudo = if platform.root { "" } else { "sudo " };
        let commands = distribution_install(manager, "curl");
        let commands: Vec<_> = commands
            .iter()
            .map(|line| format!("{sudo}{line}"))
            .collect();
        commands.join(" && ")
    });
    ExecutablePlan::Unsupported { reason, command }
}

pub(super) fn install_homebrew(
    platform: &TargetPlatform,
    package_managers: &[String],
) -> ExecutablePlan {
    if platform.os == TargetOs::Windows {
        return unsupported("Homebrew has no Windows version.");
    }
    if platform.root {
        return unsupported("Homebrew cannot be used as the administrator (root). Connect with another user of that computer.");
    }
    let before = match distribution_manager(package_managers) {
        Some("apt-get") => {
            "sudo apt-get update && sudo apt-get install build-essential procps curl file git && "
        }
        Some("dnf") => {
            "sudo dnf group install development-tools && sudo dnf install procps-ng curl file && "
        }
        _ => "",
    };
    ExecutablePlan::Unsupported {
        reason: "Homebrew's installer asks for an administrator password, which cannot be typed in BeadSpec+. Run this command in a terminal there, then check again.".into(),
        command: Some(format!("{before}{BREW_INSTALL}")),
    }
}

pub(super) fn install_ways(
    id: ToolId,
    platform: &TargetPlatform,
    package_managers: &[String],
) -> Vec<(InstallMethod, ExecutablePlan)> {
    let tool = id.tool();
    let has = |name| has_pm(package_managers, name);
    let windows = platform.os == TargetOs::Windows;
    let by_javascript = |method| {
        let package = tool.npm.first().filter(|_| {
            manager_program(method).is_some_and(has) && platform.node_problem(tool).is_none()
        })?;
        let folder = (method == InstallMethod::Npm)
            .then(|| platform.other_npm_folder())
            .flatten();
        let command = javascript_command(tool, method, package, Some("latest"), folder.as_deref());
        Some((method, command))
    };
    let by_npm = || by_javascript(InstallMethod::Npm);
    let by_brew = || {
        // Homebrew has casks for Linux only for some programs.
        let brew = tool.brew.iter().find(|brew| {
            !windows
                && !platform.root
                && has("brew")
                && (!brew.cask || platform.os == TargetOs::MacOs)
        })?;
        Some((InstallMethod::Homebrew, brew_command("install", brew)))
    };
    let by_winget = || {
        let package = tool.winget.filter(|_| windows && has("winget"))?;
        Some((InstallMethod::Winget, winget("install", package)))
    };
    let by_scoop = || {
        let (_, app) = tool.scoop.filter(|_| windows && has("scoop"))?;
        Some((InstallMethod::Scoop, argv("scoop", &["install", app])))
    };

    let by_script = |method, script| {
        let command = ExecutablePlan::Bash { script };
        (!windows && has("curl")).then_some((method, command))
    };

    let ways = match id {
        ToolId::Openspec => {
            let by_powershell = || {
                let flags = ["-NoProfile", "-ExecutionPolicy", "Bypass", "-Command"];
                let args = [&flags[..], &[OPENSPEC_INSTALL_POWERSHELL]].concat();
                (InstallMethod::Own, argv("powershell.exe", &args))
            };
            vec![
                by_npm(),
                by_brew(),
                by_script(InstallMethod::Own, OPENSPEC_INSTALL_SCRIPT)
                    .or_else(|| windows.then(by_powershell)),
                // Without Node.js these install a program that does not start, so they come last.
                by_javascript(InstallMethod::Pnpm),
                by_javascript(InstallMethod::Bun),
                by_javascript(InstallMethod::Yarn),
            ]
        }
        ToolId::Node => vec![
            by_winget(),
            by_scoop(),
            by_brew(),
            by_script(InstallMethod::Binary, NODE_INSTALL_SCRIPT),
        ],
        ToolId::Git => {
            let by_root_distro = || {
                let manager = distribution_manager(package_managers).filter(|_| platform.root)?;
                let method = if manager == "apt-get" {
                    InstallMethod::Apt
                } else {
                    InstallMethod::Dnf
                };
                let commands = distribution_install(manager, "git");
                Some((method, as_administrator(platform, &commands, String::new())))
            };
            vec![by_winget(), by_scoop(), by_brew(), by_root_distro()]
        }
        ToolId::Gitnexus => vec![
            by_npm(),
            by_brew(),
            by_javascript(InstallMethod::Pnpm),
            by_javascript(InstallMethod::Bun),
            by_javascript(InstallMethod::Yarn),
        ],
        ToolId::Bd if windows => vec![
            by_winget(),
            by_scoop(),
            by_npm(),
            by_javascript(InstallMethod::Pnpm),
            by_javascript(InstallMethod::Bun),
            by_javascript(InstallMethod::Yarn),
        ],
        ToolId::Bd => vec![
            by_brew(),
            by_script(InstallMethod::Binary, BEADS_INSTALL_SCRIPT),
            by_npm(),
            by_javascript(InstallMethod::Pnpm),
            by_javascript(InstallMethod::Bun),
            by_javascript(InstallMethod::Yarn),
        ],
        _ => vec![
            by_winget(),
            by_scoop(),
            by_brew(),
            by_npm(),
            by_javascript(InstallMethod::Pnpm),
            by_javascript(InstallMethod::Bun),
            by_javascript(InstallMethod::Yarn),
        ],
    };
    ways.into_iter().flatten().collect()
}

pub(super) fn no_way_to_install(
    id: ToolId,
    platform: &TargetPlatform,
    package_managers: &[String],
) -> (InstallMethod, ExecutablePlan) {
    let tool = id.tool();
    let windows = platform.os == TargetOs::Windows;
    let nothing = |reason: String| (InstallMethod::Unknown, unsupported(reason));
    let no_windows_manager = windows && (tool.winget.is_some() || tool.scoop.is_some());
    if id == ToolId::Git {
        if let Some(manager) = distribution_manager(package_managers) {
            let method = if manager == "apt-get" {
                InstallMethod::Apt
            } else {
                InstallMethod::Dnf
            };
            let reason = "Git comes with your Linux distribution, whose packages need an administrator password. It cannot be typed in BeadSpec+, so run this command in a terminal there, then check again.";
            let commands = distribution_install(manager, "git");
            return (method, as_administrator(platform, &commands, reason.into()));
        }
    }
    match id {
        ToolId::Brew => (
            InstallMethod::Unknown,
            install_homebrew(platform, package_managers),
        ),
        _ if platform.node_problem(tool).is_some() => {
            nothing(platform.node_problem(tool).unwrap_or_default())
        }
        ToolId::Bd | ToolId::Node | ToolId::Openspec if !windows => (
            InstallMethod::Unknown,
            needs_curl(tool, platform, package_managers),
        ),
        ToolId::Gc if windows => nothing(
            "Gas City has no Windows version. Open a project that is inside WSL to install it there."
                .into(),
        ),
        ToolId::Gc if platform.root => nothing(
            "BeadSpec+ installs Gas City with Homebrew, which cannot be used as the administrator (root). Connect with another user of that computer."
                .into(),
        ),
        ToolId::Gc => nothing(
            "BeadSpec+ installs Gas City with Homebrew, which also installs the programs it needs. Homebrew was not found here."
                .into(),
        ),
        _ if no_windows_manager => nothing(format!(
            "Neither winget nor Scoop was found on this computer. BeadSpec+ installs {} with one of them. winget is part of App Installer in the Microsoft Store.",
            tool.name
        )),
        _ if !tool.npm.is_empty() => nothing(match &tool.node {
            Some(needs) => format!(
                "{} needs Node.js {}, which was not found here with npm.",
                tool.name, needs.text
            ),
            None => format!(
                "BeadSpec+ installs {} with npm, which comes with Node.js. It was not found here.",
                tool.name
            ),
        }),
        _ => {
            let command = tool.terminal.iter().find(|(os, _)| *os == platform.os);
            let reason = match command {
                Some(_) => format!(
                    "BeadSpec+ does not run the installer of {}. Its maker documents this command.",
                    tool.name
                ),
                None => format!(
                    "BeadSpec+ has no command to install {} here. The instructions of its maker say more.",
                    tool.name
                ),
            };
            let command = command.map(|(_, command)| (*command).to_owned());
            (
                InstallMethod::Unknown,
                ExecutablePlan::Unsupported { reason, command },
            )
        }
    }
}
