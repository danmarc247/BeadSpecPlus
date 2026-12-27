use super::*;
use InstallMethod as M;
use ToolActionKind as A;
use ToolId as T;

fn build(
    tool: ToolId,
    action: ToolActionKind,
    os: TargetOs,
    managers: &[&str],
    copy: Option<(&str, Option<&str>)>,
) -> BuiltPlan {
    let managers: Vec<String> = managers.iter().map(|s| (*s).to_string()).collect();
    let platform = TargetPlatform::new(os, "x86_64");
    let copy = copy.map(|(path, real_path)| InstalledCopy {
        path,
        real_path,
        ..InstalledCopy::default()
    });
    build_plan(tool, action, &platform, &managers, copy, None)
}

fn command(
    tool: ToolId,
    action: ToolActionKind,
    os: TargetOs,
    managers: &[&str],
    copy: Option<(&str, Option<&str>)>,
) -> Option<String> {
    let plan = build(tool, action, os, managers, copy).plan;
    assert_eq!(plan.supported, !plan.command_preview.is_empty());
    assert!(plan.supported || !plan.notes.is_empty());
    plan.supported.then_some(plan.command_preview)
}

const ALL: [&str; 8] = [
    "brew", "npm", "bun", "pnpm", "yarn", "curl", "winget", "scoop",
];
const WINGET_FLAGS: &str = "--id GasTownHall.Beads --exact --source winget";

#[test]
fn installs_use_the_documented_package_names() {
    use TargetOs::{Linux, MacOs, Windows};
    let install = |tool, os, managers: &[&str]| command(tool, A::Install, os, managers, None);
    for os in [Linux, MacOs] {
        assert_eq!(install(T::Bd, os, &ALL).unwrap(), "brew install beads");
        assert_eq!(install(T::Gc, os, &ALL).unwrap(), "brew install gascity");
        assert_eq!(
            install(T::Bd, os, &["npm"]).unwrap(),
            "npm install -g @beads/bd@latest"
        );
    }
    assert_eq!(
        install(T::Bd, Linux, &["curl", "npm"]).unwrap(),
        BEADS_INSTALL_SCRIPT
    );
    assert_eq!(
            install(T::Bd, Windows, &["winget", "scoop"]).unwrap(),
            format!("winget install {WINGET_FLAGS} --accept-package-agreements --accept-source-agreements --disable-interactivity")
        );
    assert_eq!(
        install(T::Bd, Windows, &["scoop"]).unwrap(),
        "scoop install beads"
    );
    for os in [Linux, MacOs, Windows] {
        assert_eq!(
            install(T::Openspec, os, &ALL).unwrap(),
            "npm install -g @fission-ai/openspec@latest"
        );
        assert_eq!(
            install(T::Gitnexus, os, &ALL).unwrap(),
            "npm install -g gitnexus@latest"
        );
    }
    assert_eq!(
        install(T::Openspec, MacOs, &["brew"]).unwrap(),
        "brew install openspec"
    );
    // Another program has the short name in Homebrew.
    assert_eq!(
        install(T::Orca, MacOs, &["brew"]).unwrap(),
        "brew install --cask stablyai/orca/orca"
    );
    assert_eq!(install(T::Orca, Linux, &ALL), None);
}

#[test]
fn openspec_can_be_installed_without_node_and_in_every_documented_way() {
    use TargetOs::{Linux, MacOs, Windows};
    let ways = |os, managers: &[&str]| {
        let managers: Vec<String> = managers.iter().map(|s| (*s).to_string()).collect();
        let platform = TargetPlatform::new(os, "x86_64");
        let plans = build_all_plans(T::Openspec, &platform, &managers, None, None);
        std::iter::once(plans.install)
            .chain(plans.other_installs)
            .map(|plan| (plan.method, plan.command_preview, plan.notes.join(" ")))
            .collect::<Vec<_>>()
    };
    let powershell = "powershell.exe -NoProfile -ExecutionPolicy Bypass -Command 'irm https://openspec.dev/cli/install.ps1 | iex'";
    for (os, script) in [
        (Linux, OPENSPEC_INSTALL_SCRIPT),
        (MacOs, OPENSPEC_INSTALL_SCRIPT),
        (Windows, powershell),
    ] {
        let alone = ways(os, &["curl"]);
        assert_eq!(alone.len(), 1);
        assert_eq!((alone[0].0, &*alone[0].1), (M::Own, script));
        assert!(alone[0].2.contains("needs no Node.js"), "{alone:?}");
    }
    let methods: Vec<_> = ways(Linux, &ALL).into_iter().map(|way| way.0).collect();
    assert_eq!(
        methods,
        [M::Npm, M::Homebrew, M::Own, M::Pnpm, M::Bun, M::Yarn]
    );
    let none = ways(Linux, &[]);
    assert!(none[0].1.is_empty() && none[0].2.contains("curl"));
}

#[test]
fn a_standalone_openspec_is_updated_by_itself_and_removed_as_a_file() {
    let path = "/home/dev/.local/bin/openspec";
    let change = |action, real| {
        let copy = Some((path, Some(real)));
        command(T::Openspec, action, TargetOs::Linux, &ALL, copy)
    };
    assert_eq!(change(A::Update, path).unwrap(), format!("{path} install"));
    assert_eq!(change(A::Uninstall, path).unwrap(), format!("rm -- {path}"));
    // npm with ~/.local as its folder puts a link at the same place.
    let module = "/home/dev/.local/lib/node_modules/@fission-ai/openspec/bin/openspec.js";
    assert_eq!(
        change(A::Uninstall, module).unwrap(),
        "npm uninstall -g @fission-ai/openspec"
    );
    let exe = r"C:\Users\dev\AppData\Local\Programs\openspec\openspec.exe";
    let copy = Some((exe, Some(exe)));
    assert_eq!(
        command(T::Openspec, A::Update, TargetOs::Windows, &ALL, copy).unwrap(),
        format!("{exe} install")
    );
    assert_eq!(
        command(T::Openspec, A::Uninstall, TargetOs::Windows, &ALL, copy),
        None
    );
}

#[test]
fn there_is_no_command_where_upstream_offers_none() {
    // Gas City publishes no Windows build and no install script.
    let gc = |os, managers: &[&str]| build(T::Gc, A::Install, os, managers, None).plan;
    assert!(!gc(TargetOs::Windows, &ALL).supported);
    assert!(gc(TargetOs::Windows, &ALL).notes[0].contains("WSL"));
    assert!(!gc(TargetOs::Linux, &["curl", "npm", "go"]).supported);
    assert!(gc(TargetOs::Linux, &["curl"]).notes[0].contains("Homebrew"));
    for tool in [T::Gitnexus, T::Ruflo] {
        let plan = build(tool, A::Install, TargetOs::Linux, &["curl"], None).plan;
        assert!(!plan.supported);
        assert!(plan.notes[0].contains("needs Node.js"), "{plan:?}");
    }
}

#[test]
fn update_and_uninstall_use_the_way_a_copy_was_installed() {
    use TargetOs::{Linux, MacOs, Windows};
    let both = |tool, os, path, real| {
        [A::Update, A::Uninstall]
            .map(|action| command(tool, action, os, &ALL, Some((path, real))).unwrap_or_default())
    };
    let cellar = Some("/opt/homebrew/Cellar/beads/1.4.2/bin/bd");
    assert_eq!(
        both(T::Bd, MacOs, "/opt/homebrew/bin/bd", cellar),
        ["brew upgrade beads", "brew uninstall beads"]
    );
    let cellar = Some("/usr/local/Cellar/bd/0.60.0/bin/bd");
    assert_eq!(
        both(T::Bd, MacOs, "/usr/local/bin/bd", cellar),
        ["", "brew uninstall bd"]
    );
    let modules = Some("/home/dev/.nvm/versions/node/v24/lib/node_modules/@beads/bd/bin/bd.js");
    assert_eq!(
        both(
            T::Bd,
            MacOs,
            "/home/dev/.nvm/versions/node/v24/bin/bd",
            modules
        ),
        [
            "npm install -g @beads/bd@latest",
            "npm uninstall -g @beads/bd"
        ]
    );
    assert_eq!(
        both(T::Bd, Linux, "/home/dev/.local/bin/bd", None),
        [BEADS_INSTALL_SCRIPT, "rm -- /home/dev/.local/bin/bd"]
    );
    // The script does not update these two folders.
    assert_eq!(
        both(T::Bd, Linux, "/home/dev/.bd/bin/bd", None),
        ["", "rm -- /home/dev/.bd/bin/bd"]
    );
    assert_eq!(
        both(T::Bd, Linux, "/home/dev/go/bin/bd", None),
        ["", "rm -- /home/dev/go/bin/bd"]
    );
    assert_eq!(
        both(T::Gc, Linux, "/usr/local/bin/gc", None),
        ["", "rm -- /usr/local/bin/gc"]
    );
    assert_eq!(
        both(T::Bd, Windows, r"C:\Users\dev\scoop\shims\bd.exe", None),
        ["scoop update beads", "scoop uninstall beads"]
    );
    let links = r"C:\Users\dev\AppData\Local\Microsoft\WinGet\Links\bd.exe";
    assert_eq!(
            both(T::Bd, Windows, links, None),
            [
                format!("winget upgrade {WINGET_FLAGS} --accept-package-agreements --accept-source-agreements --disable-interactivity"),
                format!("winget uninstall {WINGET_FLAGS} --accept-source-agreements --disable-interactivity"),
            ]
        );
    let openspec = r"C:\Users\dev\AppData\Roaming\npm\openspec.cmd";
    assert_eq!(
        both(
            T::Openspec,
            Windows,
            openspec,
            Some(
                r"C:\Users\dev\AppData\Roaming\npm\node_modules\@fission-ai\openspec\bin\openspec.js"
            )
        ),
        [
            "npm install -g @fission-ai/openspec@latest",
            "npm uninstall -g @fission-ai/openspec"
        ]
    );
    // Homebrew's OpenSpec has a node_modules folder inside its own Cellar folder.
    let formula =
            Some("/opt/homebrew/Cellar/openspec/2.4.2/libexec/lib/node_modules/@fission-ai/openspec/bin/openspec.js");
    assert_eq!(
        both(T::Openspec, MacOs, "/opt/homebrew/bin/openspec", formula),
        ["brew upgrade openspec", "brew uninstall openspec"]
    );
}

#[test]
fn never_deletes_or_replaces_a_copy_it_does_not_understand() {
    for (tool, path, real) in [
        (T::Bd, "/usr/bin/bd", None),
        (T::Bd, "/home/dev/scripts/my-wrapper.sh", None),
        (T::Bd, "/home/dev/.local/bin/my-wrapper", None),
        (T::Bd, "/home/dev/.beads/bd", None),
        (T::Bd, "/home/dev/src/../go/bin/bd", None),
        (T::Openspec, "/home/dev/.local/bin/openspec", None),
        // Without the file behind it, the folder of npm proves nothing.
        (
            T::Openspec,
            r"C:\Users\dev\AppData\Roaming\npm\openspec.cmd",
            None,
        ),
        (
            T::Openspec,
            "/srv/app/node_modules/.bin/openspec",
            Some("/srv/app/node_modules/@fission-ai/openspec/bin/openspec.js"),
        ),
        (T::Gitnexus, "/opt/homebrew/bin/gitnexus", None),
    ] {
        assert_eq!(
            command(
                tool,
                A::Uninstall,
                TargetOs::Linux,
                &ALL,
                Some((path, real))
            ),
            None,
            "{path}"
        );
    }
    let exe = r"C:\Users\dev\AppData\Local\Programs\bd\bd.exe";
    for action in [A::Update, A::Uninstall] {
        assert_eq!(
            command(T::Bd, action, TargetOs::Windows, &ALL, Some((exe, None))),
            None
        );
    }
}

#[test]
fn a_missing_package_manager_is_explained() {
    let real = Some("/home/dev/lib/node_modules/gitnexus/dist/cli/index.js");
    let copy = Some(("/home/dev/bin/gitnexus", real));
    let plan = build(T::Gitnexus, A::Update, TargetOs::Linux, &["curl"], copy).plan;
    assert_eq!(plan.method, M::Npm);
    assert_eq!(
        plan.notes,
        ["GitNexus was installed with npm, but npm was not found here."]
    );
}

#[test]
fn the_preview_is_the_command_that_runs() {
    let path = "/home/o'brien $(id)/.local/bin/bd";
    let built = build(
        T::Bd,
        A::Uninstall,
        TargetOs::Linux,
        &[],
        Some((path, None)),
    );
    assert_eq!(
        built.executable,
        ExecutablePlan::Argv {
            program: "rm".into(),
            args: vec!["--".into(), path.into()]
        }
    );
    assert_eq!(
        built.plan.command_preview,
        r"rm -- '/home/o'\''brien $(id)/.local/bin/bd'"
    );
}

#[test]
fn people_are_told_about_scripts_background_services_and_kept_data() {
    let notes = |tool, action, managers: &[&str], copy| {
        build(tool, action, TargetOs::Linux, managers, copy)
            .plan
            .notes
            .join("\n")
    };
    let script = notes(T::Bd, A::Install, &["curl"], None);
    assert!(script.contains("downloads a script") && script.contains("sudo"));
    let gc = Some((
        "/home/linuxbrew/.linuxbrew/bin/gc",
        Some("/home/linuxbrew/.linuxbrew/Cellar/gascity/1.5.3/bin/gc"),
    ));
    let removal = notes(T::Gc, A::Uninstall, &["brew"], gc);
    assert!(removal.contains("gc supervisor uninstall"));
    assert!(removal.contains("issues, plans and settings stay"));
    assert!(notes(T::Gitnexus, A::Install, &["npm"], None).contains("1.9 GB"));
}

/// `false | bash` succeeds without pipefail, so a failed download looked installed.
#[cfg(unix)]
#[test]
fn a_failed_script_download_is_a_failure() {
    for script in [BEADS_INSTALL_SCRIPT, OPENSPEC_INSTALL_SCRIPT] {
        let folder = tempfile::tempdir().unwrap();
        let curl = folder.path().join("curl");
        crate::test_programs::write_program(&curl, "#!/bin/sh\nexit 22\n");
        let path = format!("{}:/usr/bin:/bin", folder.path().display());
        let status = std::process::Command::new("bash")
            .args(["-c", script])
            .env("PATH", path)
            .status()
            .unwrap();
        assert!(!status.success());
    }
}

/// One row for each way a tool can be installed: path, resolved path, update, removal.
#[test]
fn every_way_of_installing_has_its_own_commands() {
    use TargetOs::{Linux, MacOs, Windows};
    type Row = (
        ToolId,
        TargetOs,
        &'static str,
        &'static str,
        &'static str,
        &'static str,
    );
    let rows: [Row; 21] = [
        (
            T::ClaudeCode,
            MacOs,
            "/opt/homebrew/bin/claude",
            "/opt/homebrew/Caskroom/claude-code/2.1.352/claude",
            "brew upgrade --cask claude-code",
            "brew uninstall --cask claude-code",
        ),
        (
            T::ClaudeCode,
            MacOs,
            "/opt/homebrew/bin/claude",
            "/opt/homebrew/Caskroom/claude-code@latest/2.1.357/claude",
            "brew upgrade --cask claude-code@latest",
            "brew uninstall --cask claude-code@latest",
        ),
        (
            T::ClaudeCode,
            Linux,
            "/home/dev/.local/bin/claude",
            "/home/dev/.local/share/claude/versions/2.1.356",
            "/home/dev/.local/bin/claude update",
            "",
        ),
        (
            T::Codex,
            Linux,
            "/home/dev/.bun/bin/codex",
            "/home/dev/.bun/install/global/node_modules/@openai/codex/bin/codex.js",
            "bun add -g @openai/codex@latest",
            "bun remove -g @openai/codex",
        ),
        (
            T::Codex,
            Linux,
            "/home/dev/.local/share/pnpm/codex",
            "/home/dev/.local/share/pnpm/global/5/node_modules/@openai/codex/bin/codex.js",
            "pnpm add -g @openai/codex@latest",
            "pnpm remove -g @openai/codex",
        ),
        (
            T::Codex,
            Linux,
            "/home/dev/.yarn/bin/codex",
            "/home/dev/.config/yarn/global/node_modules/@openai/codex/bin/codex.js",
            "yarn global add @openai/codex@latest",
            "yarn global remove @openai/codex",
        ),
        (
            T::Codex,
            Linux,
            "/home/dev/.local/bin/codex",
            "/home/dev/.codex/packages/standalone/0.180.0/codex",
            "/home/dev/.local/bin/codex update",
            "",
        ),
        (
            T::Opencode,
            Linux,
            "/home/dev/.opencode/bin/opencode",
            "/home/dev/.opencode/bin/opencode",
            "/home/dev/.opencode/bin/opencode upgrade",
            "",
        ),
        (
            T::Opencode,
            MacOs,
            "/opt/homebrew/bin/opencode",
            "/opt/homebrew/Cellar/opencode-v2/2.6.7/bin/opencode",
            "brew upgrade anomalyco/tap/opencode-v2",
            "brew uninstall anomalyco/tap/opencode-v2",
        ),
        (
            T::Opencode,
            Linux,
            "/usr/local/bin/opencode",
            "/usr/local/lib/node_modules/opencode-ai/bin/opencode",
            "npm install -g opencode-ai@latest",
            "npm uninstall -g opencode-ai",
        ),
        (
            T::Antigravity,
            Linux,
            "/home/dev/.local/bin/agy",
            "/home/dev/.local/bin/agy",
            "/home/dev/.local/bin/agy update",
            "",
        ),
        (
            T::Pi,
            Linux,
            "/usr/local/bin/pi",
            "/usr/local/lib/node_modules/@earendil-works/pi-coding-agent/dist/cli.js",
            "npm install -g --ignore-scripts @earendil-works/pi-coding-agent@latest",
            "npm uninstall -g @earendil-works/pi-coding-agent",
        ),
        (
            T::Herdr,
            Linux,
            "/home/dev/.local/bin/herdr",
            "/home/dev/.local/bin/herdr",
            "/home/dev/.local/bin/herdr update",
            "",
        ),
        (
            T::Herdr,
            Windows,
            r"C:\Users\dev\scoop\shims\herdr.exe",
            r"C:\Users\dev\scoop\apps\herdr\current\herdr.exe",
            "scoop update herdr",
            "scoop uninstall herdr",
        ),
        (
            T::Openchamber,
            Linux,
            "/usr/local/bin/openchamber",
            "/usr/local/lib/node_modules/@openchamber/web/bin/cli.js",
            "npm install -g @openchamber/web@latest",
            "npm uninstall -g @openchamber/web",
        ),
        (
            T::Paseo,
            Linux,
            "/usr/local/bin/paseo",
            "/usr/local/lib/node_modules/@getpaseo/cli/bin/paseo",
            "npm install -g @getpaseo/cli@latest",
            "npm uninstall -g @getpaseo/cli",
        ),
        (
            T::Dolt,
            MacOs,
            "/opt/homebrew/bin/dolt",
            "/opt/homebrew/Cellar/dolt/2.9.0/bin/dolt",
            "brew upgrade dolt",
            "brew uninstall dolt",
        ),
        (
            T::Paradev,
            MacOs,
            "/opt/homebrew/bin/paradev",
            "/opt/homebrew/Cellar/paradev/2.0.23/bin/paradev",
            "brew upgrade paradevai/tap/paradev",
            "brew uninstall paradevai/tap/paradev",
        ),
        // Another program's package, or a package with another name.
        (
            T::Codex,
            Windows,
            r"C:\Users\dev\scoop\shims\codex.exe",
            r"C:\Users\dev\scoop\apps\other\current\codex.exe",
            "",
            "",
        ),
        (
            T::Codex,
            Windows,
            r"C:\Users\dev\AppData\Local\Microsoft\WinGet\Links\codex.exe",
            r"C:\Users\dev\AppData\Local\Microsoft\WinGet\Packages\Other.Codex_Microsoft.Winget.Source_8wekyb3d8bbwe\codex.exe",
            "",
            "",
        ),
        (
            T::Dolt,
            MacOs,
            "/opt/homebrew/bin/dolt",
            "/opt/homebrew/Cellar/dolt-fork/2.9.0/bin/dolt",
            "",
            "",
        ),
    ];
    for (tool, os, path, real, update, removal) in rows {
        let copy = Some((path, Some(real)));
        for (action, expected) in [(A::Update, update), (A::Uninstall, removal)] {
            let found = command(tool, action, os, &ALL, copy).unwrap_or_default();
            assert_eq!(found, expected, "{action:?} {real}");
        }
    }
}

#[test]
fn a_copy_with_no_safe_command_gets_the_official_one_to_copy() {
    let manual = |tool, os, path: &str, real: Option<&str>, owner| {
        let platform = TargetPlatform::new(os, "x86_64");
        let copy = InstalledCopy {
            path,
            real_path: real,
            owner,
            ..InstalledCopy::default()
        };
        let managers = ALL.map(str::to_owned);
        let plan = build_plan(tool, A::Update, &platform, &managers, Some(copy), None).plan;
        assert!(!plan.supported && !plan.notes[0].is_empty(), "{path}");
        plan.manual_command
    };
    use TargetOs::{Linux, Windows};
    for (tool, path, real, owner, expected) in [
            (T::Gh, "/usr/bin/gh", None, Some("apt:gh"), Some("sudo apt-get update && sudo apt-get install --only-upgrade gh")),
            (T::Gh, "/usr/bin/gh", None, Some("dnf:gh"), Some("sudo dnf upgrade --refresh gh")),
            // A distribution's own package has another name and other versions.
            (T::Pi, "/usr/bin/pi", None, Some("apt:pi"), None),
            (T::Dolt, "/usr/local/bin/dolt", None, None, Some("sudo bash -c 'curl -L https://github.com/dolthub/dolt/releases/latest/download/install.sh | bash'")),
            (T::T3code, "/home/dev/.local/bin/t3", Some("/home/dev/.t3/runtime/bin/t3"), None, Some("t3 update")),
            (T::Paradev, "/home/dev/superset/bin/paradev", None, None, Some("paradev update")),
            (T::Paradev, "/home/dev/.paradev/bin/paradev", None, None, None),
            (T::Codex, "/home/dev/.local/share/mise/installs/codex/1/bin/codex", None, None, None),
            (T::Gh, "/home/dev/.nix-profile/bin/gh", Some("/nix/store/abc-gh-2.9/bin/gh"), None, None),
            (T::Codex, "/home/dev/tools/codex", None, None, None),
            (T::Orca, "/opt/homebrew/bin/orca", Some("/Applications/Orca.app/Contents/Resources/bin/orca"), None, Some("brew upgrade --cask stablyai/orca/orca")),
            // apt has no source for this package, so its usual command would do nothing.
            (T::Orca, "/usr/bin/orca-ide", Some("/opt/Orca/resources/bin/orca-ide"), Some("apt:orca-ide"), None),
            (T::Orca, "/home/dev/.local/bin/orca-ide", None, None, None),
        ] {
            assert_eq!(manual(tool, Linux, path, real, owner).as_deref(), expected, "{path}");
        }
    assert_eq!(
        manual(
            T::Gh,
            Windows,
            r"C:\Program Files\GitHub CLI\gh.exe",
            None,
            None
        )
        .as_deref(),
        Some("winget upgrade --id GitHub.cli --source winget")
    );
}

#[test]
fn only_the_javascript_package_managers_can_go_back() {
    let platform = TargetPlatform::new(TargetOs::Linux, "x86_64");
    let managers = ALL.map(str::to_owned);
    let plans = |tool, path, real, previous| {
        let copy = InstalledCopy {
            path,
            real_path: Some(real),
            ..InstalledCopy::default()
        };
        build_all_plans(tool, &platform, &managers, Some(copy), previous)
    };
    let codex = "/usr/local/lib/node_modules/@openai/codex/bin/codex.js";
    let npm = |previous| plans(T::Codex, "/usr/local/bin/codex", codex, previous);
    assert_eq!(
        npm(Some("0.179.0")).restore.unwrap().command_preview,
        "npm install -g @openai/codex@0.179.0"
    );
    // Text from a changed file never becomes part of a command.
    for previous in [None, Some("latest"), Some("$(id)")] {
        assert_eq!(npm(previous).restore, None);
    }
    assert!(npm(None)
        .update
        .notes
        .concat()
        .contains("can install the old version"));

    let cellar = "/home/linuxbrew/.linuxbrew/Cellar/dolt/2.9.0/bin/dolt";
    let brew = plans(
        T::Dolt,
        "/home/linuxbrew/.linuxbrew/bin/dolt",
        cellar,
        Some("2.8.0"),
    );
    assert_eq!(brew.restore, None);
    assert!(brew.update.notes.concat().contains("cannot go back"));
}

#[test]
fn a_package_of_the_distribution_is_not_compared_with_the_releases_of_the_maker() {
    let latest = |tool, path, owner| {
        let copy = InstalledCopy {
            path,
            owner: Some(owner),
            ..InstalledCopy::default()
        };
        origin(tool, Some(copy)).latest
    };
    let gh = |owner| latest(T::Gh, "/usr/bin/gh", owner);
    for owner in [
        "apt:gh http://archive.ubuntu.com/ubuntu",
        "dnf:gh https://example.org/fedora",
        // Nothing is known about the repositories.
        "apt:gh",
        "dnf:gh",
    ] {
        assert_eq!(gh(owner), None, "{owner}");
    }
    for owner in [
        "apt:gh http://archive.ubuntu.com/ubuntu https://cli.github.com/packages",
        "dnf:gh https://cli.github.com/packages/rpm",
    ] {
        assert_eq!(gh(owner), T::Gh.tool().latest, "{owner}");
    }
    assert_eq!(latest(T::Pi, "/usr/bin/pi", "apt:pi"), None);
    // Only the makers of these have a package with the name.
    let claude = latest(T::ClaudeCode, "/usr/bin/claude", "apt:claude-code");
    assert_eq!(claude, T::ClaudeCode.tool().latest);
    let orca = latest(T::Orca, "/opt/Orca/resources/bin/orca-ide", "apt:orca-ide");
    assert_eq!(orca, T::Orca.tool().latest);
    // Node.js from a Linux distribution is not compared with nodejs.org, unlike NodeSource.
    for owner in [
        "apt:nodejs http://archive.ubuntu.com/ubuntu",
        "dnf:nodejs https://mirrors.fedoraproject.org/metalink",
        "apt:nodejs",
        "dnf:nodejs",
    ] {
        assert_eq!(latest(T::Node, "/usr/bin/node", owner), None, "{owner}");
    }
    for owner in [
        "apt:nodejs https://deb.nodesource.com/node_24.x",
        "dnf:nodejs https://rpm.nodesource.com/pub_24.x/nodistro/rpm",
    ] {
        assert_eq!(
            latest(T::Node, "/usr/bin/node", owner),
            T::Node.tool().latest,
            "{owner}"
        );
    }
}

#[test]
fn the_newest_version_is_read_where_the_copy_gets_it() {
    let latest = |tool, path, real, version| {
        origin(
            tool,
            Some(InstalledCopy {
                path,
                real_path: Some(real),
                version,
                ..InstalledCopy::default()
            }),
        )
        .latest
    };
    let own = "/home/dev/.opencode/bin/opencode";
    for (found, expected) in [
        (
            latest(
                T::ClaudeCode,
                "/opt/homebrew/bin/claude",
                "/opt/homebrew/Caskroom/claude-code/2.1.352/claude",
                None,
            ),
            Source::Cask("claude-code"),
        ),
        (
            latest(
                T::Bd,
                "/opt/homebrew/bin/bd",
                "/opt/homebrew/Cellar/beads/1.4.1/bin/bd",
                None,
            ),
            Source::Formula("beads"),
        ),
        (
            latest(T::Opencode, own, own, Some("1.19.6")),
            Source::Npm("opencode-ai"),
        ),
        (
            latest(T::Opencode, own, own, Some("2.6.0")),
            Source::Npm("@opencode/cli"),
        ),
    ] {
        assert_eq!(found, Some(expected));
    }
}

fn plan_on(
    platform: &TargetPlatform,
    tool: ToolId,
    action: ToolActionKind,
    managers: &[&str],
    copy: Option<(&str, &str)>,
) -> ToolActionPlan {
    let managers: Vec<String> = managers.iter().map(|name| (*name).to_owned()).collect();
    let copy = copy.map(|(path, real)| InstalledCopy {
        path,
        real_path: Some(real),
        ..InstalledCopy::default()
    });
    build_plan(tool, action, platform, &managers, copy, None).plan
}

#[test]
fn a_tool_says_what_has_to_be_there_first() {
    use TargetOs::{Linux, MacOs, Windows};
    for (tool, os, managers, expected) in [
        (T::Openspec, Linux, &["curl"][..], None),
        (T::Openspec, Windows, &["winget"], None),
        (T::Gitnexus, Linux, &["curl"], Some("node")),
        (T::Gitnexus, Windows, &["winget"], Some("node")),
        (T::Ruflo, MacOs, &["brew"], Some("node")),
        (T::Openspec, MacOs, &["brew"], None),
        (T::Gc, Linux, &["curl"], Some("brew")),
        (T::Gh, MacOs, &[], Some("brew")),
        // Its page names the packages of the distribution first.
        (T::Gh, Linux, &[], None),
        // The maker's own command needs less than Homebrew does.
        (T::Dolt, Linux, &[], None),
        (T::Gc, Windows, &["winget"], None),
        (T::Bd, Linux, &[], None),
    ] {
        let plan = plan_on(
            &TargetPlatform::new(os, "x86_64"),
            tool,
            A::Install,
            managers,
            None,
        );
        assert_eq!(plan.needs_first.as_deref(), expected, "{tool:?} {os:?}");
    }

    let old_node = TargetPlatform {
        node: parse_version("18.19.1"),
        ..TargetPlatform::new(Linux, "x86_64")
    };
    let real = "/home/dev/.nvm/versions/node/v18.19.1/lib/node_modules/gitnexus/cli.js";
    let copy = Some(("/home/dev/.nvm/versions/node/v18.19.1/bin/gitnexus", real));
    for (action, copy) in [(A::Install, None), (A::Update, copy)] {
        let plan = plan_on(&old_node, T::Gitnexus, action, &["npm"], copy);
        assert_eq!(plan.needs_first.as_deref(), Some("node"), "{action:?}");
        assert!(plan.notes[0].contains("The one found here is 18.19.1"));
    }
    let os_real =
        "/home/dev/.nvm/versions/node/v18.19.1/lib/node_modules/@fission-ai/openspec/cli.js";
    let os_copy = Some((
        "/home/dev/.nvm/versions/node/v18.19.1/bin/openspec",
        os_real,
    ));
    let os_update = plan_on(&old_node, T::Openspec, A::Update, &["npm"], os_copy);
    assert_eq!(os_update.needs_first.as_deref(), Some("node"));
}

#[test]
fn npm_changes_only_folders_that_it_may_write_to() {
    let on = |path: &str, writable| TargetPlatform {
        home: Some("/home/dev".into()),
        npm: Some(NpmFolder {
            path: path.into(),
            writable,
        }),
        ..TargetPlatform::new(TargetOs::Linux, "x86_64")
    };
    let run = |platform: &TargetPlatform, action, copy| {
        plan_on(platform, T::Openspec, action, &["npm"], copy)
    };
    let there = |folder: &str| format!("{folder}/lib/node_modules/@fission-ai/openspec/cli.js");
    let package = "@fission-ai/openspec";

    let plan = run(&on("/usr/local", true), A::Install, None);
    assert_eq!(
        plan.command_preview,
        format!("npm install -g {package}@latest")
    );
    let plan = run(&on("/usr/local", false), A::Install, None);
    assert_eq!(
        plan.command_preview,
        format!("npm install -g --prefix /home/dev/.local {package}@latest")
    );
    assert!(plan.notes[0].contains("no administrator rights"));

    // The copy that was put there is changed there.
    let own = there("/home/dev/.local");
    let copy = Some(("/home/dev/.local/bin/openspec", own.as_str()));
    let closed = on("/usr/local", false);
    assert_eq!(
        run(&closed, A::Update, copy).command_preview,
        format!("npm install -g --prefix /home/dev/.local {package}@latest")
    );
    assert_eq!(
        run(&closed, A::Uninstall, copy).command_preview,
        format!("npm uninstall -g --prefix /home/dev/.local {package}")
    );

    let system = there("/usr/local");
    let copy = Some(("/usr/local/bin/openspec", system.as_str()));
    let plan = run(&closed, A::Update, copy);
    assert!(!plan.supported);
    assert_eq!(
        plan.manual_command,
        Some(format!("sudo npm install -g {package}@latest"))
    );
}

#[test]
fn what_other_tools_need_is_installed_or_explained() {
    use TargetOs::{Linux, MacOs, Windows};
    let user = |os| TargetPlatform::new(os, "x86_64");
    let root = TargetPlatform {
        root: true,
        ..user(Linux)
    };
    let install = |platform: &TargetPlatform, tool, managers: &[&str]| {
        plan_on(platform, tool, A::Install, managers, None)
    };
    for (os, managers, expected) in [
        (Linux, &["curl", "apt-get"][..], NODE_INSTALL_SCRIPT),
        (MacOs, &["curl"], NODE_INSTALL_SCRIPT),
        (MacOs, &["curl", "brew"], "brew install node"),
        (Windows, &["scoop"], "scoop install nodejs-lts"),
    ] {
        let plan = install(&user(os), T::Node, managers);
        assert_eq!(plan.command_preview, expected, "{os:?}");
    }
    let winget = install(&user(Windows), T::Node, &["winget"]);
    assert!(winget.command_preview.contains("OpenJS.NodeJS.LTS"));
    assert!(winget.notes.concat().contains("Windows can ask"));

    // Only a terminal can ask for the password.
    for (os, managers, expected) in [
        (
            Linux,
            &["apt-get"][..],
            "sudo apt-get update && sudo apt-get install git",
        ),
        (Linux, &["dnf"], "sudo dnf install git"),
        (Linux, &["zypper"], "sudo zypper install git"),
        (MacOs, &[], "xcode-select --install"),
    ] {
        let plan = install(&user(os), T::Git, managers);
        assert!(!plan.supported, "{managers:?}");
        assert_eq!(plan.manual_command.as_deref(), Some(expected));
    }
    assert_eq!(
        install(&root, T::Git, &["dnf"]).command_preview,
        "sh -c 'export DEBIAN_FRONTEND=noninteractive; dnf -y install git'"
    );
    let curl = install(&user(Linux), T::Bd, &["apt-get"]);
    assert!(curl.notes[0].contains("curl"));
    assert_eq!(
        curl.manual_command.as_deref(),
        Some("sudo apt-get update && sudo apt-get install curl")
    );

    let brew = install(&user(MacOs), T::Brew, &["curl"]);
    assert_eq!(brew.manual_command.as_deref(), Some(BREW_INSTALL));
    for tool in [T::Brew, T::Gc] {
        let plan = install(&root, tool, &["brew", "curl"]);
        assert!(
            !plan.supported && plan.notes[0].contains("(root)"),
            "{plan:?}"
        );
        assert_eq!(plan.needs_first, None);
    }
}

/// The script with a site in a folder instead of nodejs.org.
#[cfg(unix)]
#[test]
fn nodejs_is_unpacked_only_when_the_checksum_is_right() {
    use crate::test_programs::write_program;
    let folder = tempfile::tempdir().unwrap();
    let at = |path: &str| folder.path().join(path);
    write_program(
            &at("bin/curl"),
            format!(
                "#!/bin/sh\nfor word; do case $word in https://nodejs.org/dist/*) url=$word ;; esac; done\nfile='{}'/${{url#https://nodejs.org/dist/}}\ncase $1 in -fsSLO) cp \"$file\" . ;; *) cp \"$file\" \"$4\" ;; esac\n",
                at("site").display()
            ),
        );
    write_program(
        &at("bin/uname"),
        "#!/bin/sh\n[ \"$1\" = -s ] && echo Linux || echo x86_64\n",
    );
    let name = "node-v26.15.1-linux-x64";
    write_program(
        &at(&format!("make/{name}/bin/node")),
        "#!/bin/sh\necho v26.15.1\n",
    );
    for part in ["include", "lib", "share"] {
        std::fs::create_dir_all(at(&format!("make/{name}/{part}"))).unwrap();
    }
    std::fs::create_dir_all(at("site/v26.15.1")).unwrap();
    let sh = |script: &str| {
        std::process::Command::new("bash")
            .args(["-c", script])
            .current_dir(folder.path())
            .env("HOME", at("home"))
            .env("PATH", format!("{}:/usr/bin:/bin", at("bin").display()))
            .output()
            .unwrap()
    };
    let archive = format!("site/v26.15.1/{name}.tar.gz");
    assert!(sh(&format!("tar -czf {archive} -C make {name}"))
        .status
        .success());
    // The first lines of the real index, shortened.
    std::fs::write(at("site/index.tab"), "version\tdate\tfiles\tnpm\tv8\tuv\tzlib\topenssl\tmodules\tlts\tsecurity\nv27.1.0\t2026-12-16\tx\t11\t1\t1\t1\t1\t1\t-\tfalse\nv26.15.1\t2026-12-09\tx\t11\t1\t1\t1\t1\t1\tNewest\ttrue\nv24.12.0\t2026-12-02\tx\t11\t1\t1\t1\t1\t1\tKrypton\tfalse\n").unwrap();

    std::fs::write(
        at("site/v26.15.1/SHASUMS256.txt"),
        format!("{}  {name}.tar.gz\n", "0".repeat(64)),
    )
    .unwrap();
    let refused = sh(NODE_INSTALL_SCRIPT);
    assert!(!refused.status.success());
    assert!(!at("home/.local/bin/node").exists());

    let sums = "cd site/v26.15.1; if command -v sha256sum >/dev/null; then sha256sum *.gz; else shasum -a 256 *.gz; fi >SHASUMS256.txt";
    assert!(sh(sums).status.success());
    // npm of the version before must not be mixed with the new one.
    let old = at("home/.local/lib/node_modules/npm/old.js");
    write_program(&old, "");
    let kept = at("home/.local/lib/node_modules/gitnexus/cli.js");
    write_program(&kept, "");
    let done = sh(NODE_INSTALL_SCRIPT);
    assert!(done.status.success(), "{done:?}");
    assert!(at("home/.local/bin/node").exists());
    assert!(!old.exists() && kept.exists());
}
