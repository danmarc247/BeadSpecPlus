use super::*;

#[test]
fn parses_all_wsl_unc_and_uri_variants_and_round_trips() {
    let variants = [
        r"\\wsl.localhost\Ubuntu\home\alice\projects\harbor",
        r"\\wsl$\Ubuntu\home\alice\projects\harbor",
        r"\\WSL.LOCALHOST\Ubuntu\home\alice\projects\harbor\",
        r"\\WSL$\Ubuntu\home\alice\projects\harbor\\",
        "//wsl.localhost/Ubuntu/home/alice/projects/harbor",
        "//wsl$/Ubuntu/home/alice/projects/harbor/",
        r"\\?\UNC\wsl.localhost\Ubuntu\home\alice\projects\harbor",
        r"\\?\UNC\wsl$\Ubuntu\home\alice\projects\harbor",
        r"\\?\unc\WSL.LOCALHOST\Ubuntu\home\alice\projects\harbor\",
        "wsl://Ubuntu/home/alice/projects/harbor",
        "wsl://Ubuntu/home//alice/projects/harbor/",
    ];
    for raw in variants {
        let parsed = WslWorkspace::parse(raw)
            .unwrap_or_else(|e| panic!("failed to parse {raw}: {e}"))
            .unwrap_or_else(|| panic!("expected WSL path for {raw}"));
        assert_eq!(parsed.distro, "Ubuntu", "raw={raw}");
        assert_eq!(
            parsed.linux_path, "/home/alice/projects/harbor",
            "raw={raw}"
        );
        assert_eq!(
            parsed.to_string(),
            r"\\wsl.localhost\Ubuntu\home\alice\projects\harbor",
            "raw={raw}"
        );
        assert_eq!(parsed.file_name(), Some("harbor"));
        // Round-trip canonical UNC string back through parse.
        assert_eq!(
            WslWorkspace::parse(&parsed.to_string()).unwrap().unwrap(),
            parsed
        );
    }
}

#[test]
fn handles_wsl_root_spaces_unicode_and_case_sensitivity() {
    let root = WslWorkspace::parse(r"\\wsl.localhost\Ubuntu-24.04")
        .unwrap()
        .unwrap();
    assert_eq!(root.distro, "Ubuntu-24.04");
    assert_eq!(root.linux_path, "/");
    assert_eq!(root.to_string(), r"\\wsl.localhost\Ubuntu-24.04");
    assert_eq!(root.file_name(), None);

    let fancy = WslWorkspace::parse(r"\\wsl.localhost\Ubuntu\home\alice\my repo ü\CaseDir")
        .unwrap()
        .unwrap();
    assert_eq!(fancy.linux_path, "/home/alice/my repo ü/CaseDir");
    assert_eq!(
        fancy.to_unc_path(),
        r"\\wsl.localhost\Ubuntu\home\alice\my repo ü\CaseDir"
    );
    assert_eq!(fancy.file_name(), Some("CaseDir"));

    let shifted = fancy.with_path("/srv/other/repo/").unwrap();
    assert_eq!(shifted.distro, "Ubuntu");
    assert_eq!(shifted.linux_path, "/srv/other/repo");
}

#[test]
fn leaves_local_ssh_and_regular_unc_paths_alone() {
    for non_wsl in [
        "/home/alice/project",
        r"C:\Users\alice\project",
        "ssh://dev@host/srv/project",
        r"\\fileserver\share\project",
        r"\\?\C:\Users\alice\project",
        r"\\?\UNC\fileserver\share\project",
        "",
    ] {
        assert_eq!(
            WslWorkspace::parse(non_wsl).unwrap(),
            None,
            "should not classify as WSL: {non_wsl}"
        );
        assert!(!WslWorkspace::is_wsl_path(non_wsl));
    }
}

#[test]
fn rejects_malformed_or_dangerous_wsl_paths() {
    for bad in [
        r"\\wsl.localhost",
        r"\\wsl.localhost\",
        r"\\wsl$",
        r"\\wsl$\",
        r"\\?\UNC\wsl.localhost",
        "wsl://",
        r"\\wsl.localhost\-evil\home\alice",
        r"\\wsl.localhost\.\home\alice",
        r"\\wsl.localhost\..\home\alice",
        r"\\wsl.localhost\...\home\alice",
        r"\\wsl.localhost\.hidden\home\alice",
        r"\\wsl.localhost\Ubuntu.\home\alice",
        r"\\wsl.localhost\Ubuntu;id\home\alice",
        r"\\wsl.localhost\Ubuntu$(id)\home\alice",
        r"\\wsl.localhost\Ubuntu`id`\home\alice",
        r"\\wsl.localhost\Ubuntu bad\home\alice",
        r"\\wsl.localhost\Ubuntu\home\..\etc\passwd",
        r"\\wsl.localhost\Ubuntu\home\.\alice",
        "\\\\wsl.localhost\\Ubuntu\\home\\bad\nline",
        "\\\\wsl.localhost\\Ubuntu\\home\\bad\0nul",
    ] {
        assert!(
            WslWorkspace::parse(bad).is_err(),
            "expected error for {bad:?}"
        );
    }
}

#[test]
fn decodes_utf16le_and_utf8_wsl_output() {
    let utf16_no_bom: Vec<u8> = "Ubuntu\r\ndocker-desktop\r\n"
        .encode_utf16()
        .flat_map(u16::to_le_bytes)
        .collect();
    assert_eq!(
        decode_wsl_output(&utf16_no_bom),
        "Ubuntu\r\ndocker-desktop\r\n"
    );

    let mut utf16_bom = vec![0xFF, 0xFE];
    utf16_bom.extend_from_slice(&utf16_no_bom);
    assert_eq!(
        decode_wsl_output(&utf16_bom),
        "Ubuntu\r\ndocker-desktop\r\n"
    );

    let utf8_bom = b"\xEF\xBB\xBFUbuntu\r\n";
    assert_eq!(decode_wsl_output(utf8_bom), "Ubuntu\r\n");

    // Even-length UTF-8 containing an embedded NUL must not be misdecoded as UTF-16LE.
    let utf8_with_nul = b"error: bad\0arg\0!";
    assert_eq!(decode_wsl_output(utf8_with_nul), "error: bad\0arg\0!");
}

#[test]
fn parses_wsl_list_verbose_and_filters_docker_distros() {
    // Real recorded format from wsl.exe --list --verbose.
    let output = "  NAME              STATE           VERSION\r\n\
                      * Ubuntu            Running         2\r\n\
                        Debian            Stopped         2\r\n\
                        docker-desktop    Running         2\r\n\
                        docker-desktop-data Stopped       2\r\n";
    let distros = parse_distro_list_verbose(output);
    assert_eq!(distros.len(), 4);
    assert_eq!(distros[0].name, "Ubuntu");
    assert!(distros[0].is_default);
    assert!(distros[0].is_running());
    assert!(is_user_distro_name(&distros[0].name));
    assert_eq!(distros[0].version, 2);

    assert_eq!(distros[1].name, "Debian");
    assert!(!distros[1].is_default);
    assert!(!distros[1].is_running());
    assert!(is_user_distro_name(&distros[1].name));

    assert!(!is_user_distro_name(&distros[2].name));
    assert!(!is_user_distro_name(&distros[3].name));

    let quiet = parse_distro_list_quiet("Ubuntu\r\ndocker-desktop\r\n");
    assert_eq!(quiet, vec!["Ubuntu", "docker-desktop"]);
}

#[test]
fn extracts_delimited_login_path_ignoring_shell_banners() {
    let noisy = b"Welcome to Ubuntu!\n\0/home/alice/.local/bin:/usr/bin\0\ngoodbye\n";
    assert_eq!(
        extract_delimited_path(noisy),
        Some("/home/alice/.local/bin:/usr/bin".into())
    );
    assert_eq!(extract_delimited_path(b"no markers"), None);
    assert_eq!(extract_delimited_path(b"\0\0"), None);
}

#[test]
fn builds_safe_wsl_exec_argv_and_shell_script() {
    let argv = wsl_exec_argv("Ubuntu-24.04", "/bin/sh", &["-c", "echo hi"]).unwrap();
    assert_eq!(argv[..4], ["-d", "Ubuntu-24.04", "--exec", "/usr/bin/env"]);
    assert_eq!(argv[argv.len() - 3..], ["/bin/sh", "-c", "echo hi"]);
    assert!(wsl_exec_argv("-bad", "/bin/sh", &[]).is_err());
    assert!(wsl_exec_argv("Ubuntu", "", &[]).is_err());
    assert!(wsl_exec_argv("Ubuntu", "/bin/sh", &["a\0b"]).is_err());

    let script = wsl_shell_script(
        "/home/alice/a b 'q' $HOME",
        &[("BD_NON_INTERACTIVE", "1"), ("NOTE", "it's $(id)")],
        &["bd", "create", "--title", "a; rm -rf /"],
        Some("/home/linuxbrew/.linuxbrew/bin:/usr/bin"),
    )
    .unwrap();
    assert!(script.starts_with("{\n"));
    assert!(script.ends_with("}\n"));
    assert!(script.contains("cd '/home/alice/a b '\\''q'\\'' $HOME'"));
    assert!(script.contains("exit 96"));
    assert!(script.contains("NOTE='it'\\''s $(id)'"));
    assert!(script.contains("exec 'bd' 'create' '--title' 'a; rm -rf /' </dev/null"));

    // Invalid env keys, leading-dash program names, and NUL bytes must be rejected.
    assert!(wsl_shell_script("/home/alice", &[("BAD=KEY", "1")], &["bd"], None).is_err());
    assert!(wsl_shell_script("/home/alice", &[("1BAD", "1")], &["bd"], None).is_err());
    assert!(wsl_shell_script("/home/alice", &[], &[], None).is_err());
    assert!(wsl_shell_script("/home/alice", &[], &[""], None).is_err());
    assert!(wsl_shell_script("/home/alice", &[], &["-c", "id"], None).is_err());

    let serve_script = wsl_tethered_serve_script(
        "/home/alice/my repo",
        Some("/home/linuxbrew/.linuxbrew/bin:/usr/bin"),
    )
    .unwrap();
    assert!(serve_script.contains("cd '/home/alice/my repo'"));
    assert!(serve_script.contains("bd serve --addr 127.0.0.1:0 </dev/null 3<&- &"));
    assert!(serve_script.contains("cat <&3 >/dev/null"));
    assert!(serve_script.contains("kill \"$p\""));

    let watch_script = wsl_watch_script("/home/alice/my repo").unwrap();
    assert!(watch_script.contains("cd '/home/alice/my repo'"));
    assert!(watch_script.contains("openspec/changes"));
    assert!(watch_script.contains("cat >/dev/null; kill \"$p\""));
}

#[cfg(unix)]
#[test]
fn a_command_reads_its_input_from_the_script() {
    let temp = tempfile::tempdir().unwrap();
    let folder = temp.path().to_str().unwrap();
    let script = wsl_shell_script(folder, &[], &["cat"], None).unwrap();
    // Longer than the block that a shell reads ahead.
    let input = format!(
        "{}\nBEADSPEC_END_OF_INPUT\n$(touch pwned) `id` \\ 'x'",
        "🌱ü".repeat(100_000)
    );
    let script = with_input(&script, &input).unwrap();
    let mut child = std::process::Command::new("/bin/sh")
        .stdin(std::process::Stdio::piped())
        .stdout(std::process::Stdio::piped())
        .spawn()
        .unwrap();
    let mut stdin = child.stdin.take().unwrap();
    std::thread::spawn(move || {
        use std::io::Write;
        stdin.write_all(script.as_bytes()).unwrap();
    });
    let output = child.wait_with_output().unwrap();
    assert_eq!(String::from_utf8(output.stdout).unwrap(), input);
    assert!(!temp.path().join("pwned").exists());
    let script = wsl_shell_script(folder, &[], &["cat"], None).unwrap();
    assert!(with_input(&script, "a\0b").is_err());
}

#[cfg(unix)]
#[test]
fn wsl_shell_script_preserves_nasty_arguments_and_detects_missing_dir() {
    let tmp = tempfile::tempdir().unwrap();
    let dir = tmp.path().join("space 'quote' $HOME");
    std::fs::create_dir(&dir).unwrap();

    let nasty = [
        "plain",
        "two words",
        "",
        "a\"b",
        "it's",
        "$HOME",
        "$(id -u)",
        "`id`",
        r"back\slash",
        "äöü ß €",
        "line1\nline2",
        "a;b",
        "}",
        "{",
        "--",
        "-d",
    ];
    let mut args = vec!["printf", "%s\\0"];
    args.extend_from_slice(&nasty);

    let script = wsl_shell_script(
        dir.to_str().unwrap(),
        &[("WSL_TEST_VAR", "val ' $HOME")],
        &args,
        None,
    )
    .unwrap();
    let out = std::process::Command::new("/bin/sh")
        .stdin(std::process::Stdio::piped())
        .stdout(std::process::Stdio::piped())
        .stderr(std::process::Stdio::piped())
        .spawn()
        .and_then(|mut child| {
            use std::io::Write;
            child
                .stdin
                .take()
                .unwrap()
                .write_all(script.as_bytes())
                .unwrap();
            child.wait_with_output()
        })
        .unwrap();
    assert!(
        out.status.success(),
        "stderr={}",
        String::from_utf8_lossy(&out.stderr)
    );
    let expected = format!("{}\0", nasty.join("\0"));
    assert_eq!(out.stdout, expected.as_bytes());

    // Missing directory must exit with EXIT_MISSING_DIR (96), never run in `/`.
    let missing = tmp.path().join("does-not-exist");
    let missing_script = wsl_shell_script(missing.to_str().unwrap(), &[], &["pwd"], None).unwrap();
    let out = std::process::Command::new("/bin/sh")
        .stdin(std::process::Stdio::piped())
        .stdout(std::process::Stdio::piped())
        .stderr(std::process::Stdio::piped())
        .spawn()
        .and_then(|mut child| {
            use std::io::Write;
            child
                .stdin
                .take()
                .unwrap()
                .write_all(missing_script.as_bytes())
                .unwrap();
            child.wait_with_output()
        })
        .unwrap();
    assert_eq!(out.status.code(), Some(EXIT_MISSING_DIR));
    assert!(out.stdout.is_empty());
}

#[test]
fn parses_discovered_wsl_projects_and_deduplicates_paths() {
    let raw = concat!(
        "/home/alice/projects/harbor\0{\"dolt_database\":\"harbor_db\"}\0",
        "/home/alice/projects/harbor/\0{\"dolt_database\":\"harbor_db\"}\0",
        "/home/alice/code/beacon\0\0",
    );
    let found = parse_wsl_discovered_projects("Ubuntu", raw);
    assert_eq!(found.len(), 2);
    assert_eq!(found[0].name, "harbor");
    assert_eq!(found[0].prefix, "harbor_db");
    assert_eq!(
        found[0].project_path,
        r"\\wsl.localhost\Ubuntu\home\alice\projects\harbor"
    );
    assert_eq!(found[1].name, "beacon");
    assert_eq!(found[1].prefix, "");
    assert_eq!(
        found[1].project_path,
        r"\\wsl.localhost\Ubuntu\home\alice\code\beacon"
    );
}

#[cfg(unix)]
#[test]
fn discovery_script_lists_projects_without_beads_too() {
    let home = tempfile::tempdir().unwrap();
    let code = home.path().join("code");
    for folder in [
        "a/.beads",
        "b/openspec",
        "c/.git",
        "d/.gitnexus",
        "e",
        "f/src",
    ] {
        std::fs::create_dir_all(code.join(folder)).unwrap();
    }
    std::fs::write(code.join("e/city.toml"), "name = 'hq'\n").unwrap();
    let output = std::process::Command::new("sh")
        .args(["-c", WSL_DISCOVER_PROJECTS_SCRIPT])
        .env("HOME", home.path())
        .output()
        .unwrap();
    let found = parse_wsl_discovered_projects("Ubuntu", &String::from_utf8_lossy(&output.stdout));
    let names: Vec<_> = found.iter().map(|project| project.name.as_str()).collect();
    assert_eq!(names, ["a", "b", "c", "d", "e"]);
}

#[cfg(unix)]
#[test]
fn a_file_is_replaced_only_while_it_has_the_old_text() {
    use crate::commands::spec_review::files::REMOTE_REPLACE;
    let dir = tempfile::tempdir().unwrap();
    let file = dir.path().join("tasks.md");
    let (old, new) = ("- [ ] It's $HOME ü", "- [x] It's $HOME ü\n\n");
    let replace = || {
        let length = old.len().to_string();
        let args = ["sh", "-c", REMOTE_REPLACE, "beadspec", "tasks.md", &length];
        let script = wsl_shell_script(dir.path().to_str().unwrap(), &[], &args, None).unwrap();
        let script = with_input(&script, &format!("{old}{new}")).unwrap();
        let status = std::process::Command::new("/bin/sh")
            .args(["-c", &script])
            .status();
        status.unwrap().code()
    };
    std::fs::write(&file, old).unwrap();
    assert_eq!(replace(), Some(0));
    assert_eq!(std::fs::read_to_string(&file).unwrap(), new);
    assert_eq!(replace(), Some(9));
    assert_eq!(std::fs::read_to_string(&file).unwrap(), new);
}

#[cfg(unix)]
#[test]
fn tethered_serve_script_exits_fast_when_bd_fails_even_while_stdin_is_open() {
    let tmp = tempfile::tempdir().unwrap();
    let bin = tmp.path().join("bin");
    std::fs::create_dir(&bin).unwrap();
    let fake_bd = bin.join("bd");
    crate::test_programs::write_program(&fake_bd, "#!/bin/sh\necho 'bd boom' >&2\nexit 17\n");
    let script =
        wsl_tethered_serve_script(tmp.path().to_str().unwrap(), Some(bin.to_str().unwrap()))
            .unwrap();
    let mut child = std::process::Command::new("/bin/sh")
        .args(["-c", &script])
        .stdin(std::process::Stdio::piped())
        .stdout(std::process::Stdio::piped())
        .stderr(std::process::Stdio::piped())
        .spawn()
        .unwrap();
    // Keep stdin open to simulate start_server_locked waiting for `bd serve: listening on ...`
    let _keep_stdin_open = child.stdin.take().unwrap();
    let start = std::time::Instant::now();
    let status = loop {
        if let Some(status) = child.try_wait().unwrap() {
            break Some(status);
        }
        if start.elapsed() > Duration::from_secs(30) {
            let _ = child.kill();
            let _ = child.wait();
            break None;
        }
        std::thread::sleep(Duration::from_millis(20));
    };
    assert!(
        status.is_some(),
        "tethered serve script hung waiting for stdin EOF after bd exited immediately"
    );
    assert_eq!(status.unwrap().code(), Some(17));
}

#[cfg(unix)]
#[test]
fn tethered_serve_script_stops_child_cleanly_on_stdin_eof() {
    let tmp = tempfile::tempdir().unwrap();
    let bin = tmp.path().join("bin");
    std::fs::create_dir(&bin).unwrap();
    let fake_bd = bin.join("bd");
    let pid_file = tmp.path().join("bd.pid");
    crate::test_programs::write_program(&fake_bd, format!(
                "#!/bin/sh\necho $$ > '{}'\necho 'bd serve: listening on http://127.0.0.1:41234'\nexec sleep 60\n",
                pid_file.display()
            ));
    let script =
        wsl_tethered_serve_script(tmp.path().to_str().unwrap(), Some(bin.to_str().unwrap()))
            .unwrap();
    let mut child = std::process::Command::new("/bin/sh")
        .args(["-c", &script])
        .stdin(std::process::Stdio::piped())
        .stdout(std::process::Stdio::piped())
        .stderr(std::process::Stdio::piped())
        .spawn()
        .unwrap();
    let tether = child.stdin.take().unwrap();
    let stdout = child.stdout.take().unwrap();
    let mut line = String::new();
    {
        use std::io::BufRead;
        std::io::BufReader::new(stdout)
            .read_line(&mut line)
            .unwrap();
    }
    assert!(line.contains("bd serve: listening on"), "line={line:?}");
    let bd_pid: i32 = std::fs::read_to_string(&pid_file)
        .unwrap()
        .trim()
        .parse()
        .unwrap();

    // Drop tether (stdin EOF): wrapper must terminate bd_pid and exit cleanly.
    drop(tether);
    let start = std::time::Instant::now();
    let exited = loop {
        if child.try_wait().unwrap().is_some() {
            break true;
        }
        if start.elapsed() > Duration::from_secs(30) {
            let _ = child.kill();
            let _ = child.wait();
            break false;
        }
        std::thread::sleep(Duration::from_millis(20));
    };
    assert!(
        exited,
        "tethered serve wrapper did not exit after stdin EOF"
    );
    // Verify bd process is actually gone (no orphan!).
    let alive = unsafe { libc::kill(bd_pid, 0) } == 0;
    assert!(
        !alive,
        "bd process {bd_pid} was left orphaned after tether closed"
    );
}

#[cfg(unix)]
#[test]
fn capture_stdout_script_preserves_large_output_and_exit_code() {
    let tmp = tempfile::tempdir().unwrap();
    let script = wsl_capture_stdout_script(
        tmp.path().to_str().unwrap(),
        &[("TEST_ENV", "ok")],
        &[
            "/bin/sh",
            "-c",
            "head -c 200000 /dev/zero; echo err >&2; exit 7",
        ],
        None,
    )
    .unwrap();
    let out = std::process::Command::new("/bin/sh")
        .stdin(std::process::Stdio::piped())
        .stdout(std::process::Stdio::piped())
        .stderr(std::process::Stdio::piped())
        .spawn()
        .and_then(|mut child| {
            use std::io::Write;
            child
                .stdin
                .take()
                .unwrap()
                .write_all(script.as_bytes())
                .unwrap();
            child.wait_with_output()
        })
        .unwrap();
    assert_eq!(out.status.code(), Some(7));
    assert_eq!(out.stdout.len(), 200_000);
    assert_eq!(String::from_utf8_lossy(&out.stderr), "err\n");
}

#[cfg(unix)]
#[test]
fn watch_script_exits_promptly_on_stdin_eof() {
    let tmp = tempfile::tempdir().unwrap();
    let script = wsl_watch_script(tmp.path().to_str().unwrap()).unwrap();
    let mut child = std::process::Command::new("/bin/sh")
        .args(["-c", &script])
        .stdin(std::process::Stdio::piped())
        .stdout(std::process::Stdio::piped())
        .stderr(std::process::Stdio::null())
        .spawn()
        .unwrap();
    let tether = child.stdin.take().unwrap();
    std::thread::sleep(Duration::from_millis(100));
    drop(tether);
    let start = std::time::Instant::now();
    let exited = loop {
        if child.try_wait().unwrap().is_some() {
            break true;
        }
        if start.elapsed() > Duration::from_secs(30) {
            let _ = child.kill();
            let _ = child.wait();
            break false;
        }
        std::thread::sleep(Duration::from_millis(20));
    };
    assert!(exited, "watch script did not exit promptly after stdin EOF");
}
