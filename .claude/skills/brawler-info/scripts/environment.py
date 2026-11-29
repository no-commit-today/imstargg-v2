"""The shared .assets location for brawler-info."""
import subprocess
from pathlib import Path

SCRIPTS = Path(__file__).resolve().parent


def assets_root():
    """Return <main checkout>/.assets, even when called from a git worktree."""
    try:
        result = subprocess.run(
            ["git", "-C", str(SCRIPTS), "rev-parse", "--path-format=absolute", "--git-common-dir"],
            capture_output=True, text=True, check=True)
    except (subprocess.CalledProcessError, FileNotFoundError, NotADirectoryError) as error:
        raise RuntimeError(f"not inside a git repository: {SCRIPTS}") from error
    return Path(result.stdout.strip()).parent / ".assets"


def data_dir(version, commit):
    return assets_root() / "brawler-info-data" / f"{version}-{commit[:7]}"


def out_dir(name):
    return assets_root() / "brawler-info" / name
