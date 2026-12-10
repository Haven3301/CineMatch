#!/usr/bin/env python3
import os
import subprocess
import sys
import time
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
POLL_SECONDS = 2
SETTLE_SECONDS = 5


def git(*args, check=True):
    return subprocess.run(
        ["git", *args],
        cwd=ROOT,
        check=check,
        stdout=subprocess.PIPE,
        stderr=subprocess.PIPE,
    )


def untracked_files():
    result = git("ls-files", "--others", "--exclude-standard", "-z")
    return {
        os.fsdecode(path)
        for path in result.stdout.split(b"\0")
        if path
    }


def file_signature(relative_path):
    path = ROOT / relative_path
    stat = path.lstat()
    return stat.st_size, stat.st_mtime_ns


def ignored(relative_path):
    result = git("check-ignore", "--no-index", "-q", "--", relative_path, check=False)
    if result.returncode not in (0, 1):
        raise subprocess.CalledProcessError(result.returncode, result.args, result.stdout, result.stderr)
    return result.returncode == 0


def directory_snapshot():
    current = set()
    for root, directories, _ in os.walk(ROOT):
        directories[:] = [
            directory
            for directory in directories
            if directory != ".git" and not (Path(root) / directory).is_symlink()
        ]
        current.update(
            (Path(root) / directory).relative_to(ROOT).as_posix()
            for directory in directories
        )
    return current


def new_directories(previous):
    current = directory_snapshot()
    return current, current - previous


def stage_empty_directories(directories, first_seen, now):
    for relative_path in directories:
        first_seen.setdefault(relative_path, now)
        path = ROOT / relative_path
        if now - first_seen[relative_path] < SETTLE_SECONDS:
            continue
        try:
            if ignored(relative_path) or any(path.iterdir()):
                continue
            (path / ".gitkeep").touch(exist_ok=True)
        except FileNotFoundError:
            continue


def commit_additions(paths):
    git("add", "--", *paths)
    message = f"Add {len(paths)} new file(s)"
    git("commit", "--only", "-m", message, "--", *paths)


def push_pending():
    git("push", "origin", "HEAD")
    print("Pushed new additions to GitHub.", flush=True)


def main():
    branch = git("branch", "--show-current").stdout.decode().strip()
    if not branch:
        raise RuntimeError("The repository is in a detached HEAD state; automatic push is unavailable.")
    if git("remote", "get-url", "origin", check=False).returncode:
        raise RuntimeError("No 'origin' remote is configured; automatic push is unavailable.")

    print(f"Watching {ROOT} on branch {branch}; new additions will be pushed to origin.", flush=True)
    known_directories = directory_snapshot()
    directory_first_seen = {}
    file_state = {}
    pending_push = False
    next_push_attempt = 0.0

    while True:
        now = time.monotonic()
        known_directories, added_directories = new_directories(known_directories)
        directory_first_seen = {
            path: timestamp
            for path, timestamp in directory_first_seen.items()
            if path in known_directories
        }
        for directory in added_directories:
            directory_first_seen[directory] = now
        stage_empty_directories(added_directories | set(directory_first_seen), directory_first_seen, now)

        candidates = untracked_files()
        for path in list(file_state):
            if path not in candidates:
                del file_state[path]

        ready = []
        for path in candidates:
            try:
                signature = file_signature(path)
            except FileNotFoundError:
                file_state.pop(path, None)
                continue
            state = file_state.get(path)
            if state is None or state[0] != signature:
                file_state[path] = (signature, now)
            elif now - state[1] >= SETTLE_SECONDS:
                ready.append(path)

        if ready:
            try:
                commit_additions(sorted(ready))
                pending_push = True
                for path in ready:
                    file_state.pop(path, None)
            except subprocess.CalledProcessError as error:
                detail = error.stderr.decode(errors="replace").strip()
                print(f"Auto-commit failed: {detail or error}", file=sys.stderr, flush=True)

        if pending_push and now >= next_push_attempt:
            try:
                push_pending()
                pending_push = False
            except subprocess.CalledProcessError as error:
                detail = error.stderr.decode(errors="replace").strip()
                print(f"Auto-push failed: {detail or error}; will retry.", file=sys.stderr, flush=True)
                next_push_attempt = now + 15

        time.sleep(POLL_SECONDS)


if __name__ == "__main__":
    try:
        main()
    except KeyboardInterrupt:
        print("\nAuto-push watcher stopped.", flush=True)
    except (OSError, RuntimeError, subprocess.CalledProcessError) as error:
        print(f"Auto-push watcher could not start: {error}", file=sys.stderr, flush=True)
        sys.exit(1)
