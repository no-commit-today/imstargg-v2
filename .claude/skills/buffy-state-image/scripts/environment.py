"""Runtime environment checks and the shared .assets location for buffy-state-image."""
import json
import re
import shutil
import subprocess
import sys
from pathlib import Path

SCRIPTS = Path(__file__).resolve().parent
# Same lookup order as sharp.cjs: the admin frontend first, then this folder.
FRONTEND = (SCRIPTS / "../../../../imstargg-admin-frontend").resolve()

SHARP_VERSION_JS = (
    "const p=JSON.parse(process.argv[1]);"
    "console.log(require(require.resolve('sharp/package.json',{paths:p})).version)"
)


def assets_root(start=None):
    """Return <main checkout>/.assets, even when called from a git worktree."""
    start = Path(start) if start is not None else SCRIPTS
    try:
        result = subprocess.run(
            ["git", "-C", str(start), "rev-parse", "--path-format=absolute", "--git-common-dir"],
            capture_output=True, text=True, check=True)
    except (subprocess.CalledProcessError, FileNotFoundError, NotADirectoryError) as error:
        raise RuntimeError(f"not inside a git repository: {start}") from error
    return Path(result.stdout.strip()).parent / ".assets"


def data_dir(version, commit):
    return assets_root() / "buffy-state-image-data" / f"{version}-{commit[:7]}"


def cache_dir():
    return assets_root() / "buffy-state-image-cache"


def out_dir(date, version):
    return assets_root() / f"{date}-buffy-state-{version}"


def _output(run, argv):
    result = run(argv, capture_output=True, text=True, check=True)
    return result.stdout.strip()


def check_environment(run=subprocess.run, which=shutil.which, version_info=sys.version_info):
    """Return tool versions, or raise one EnvironmentError listing every failure."""
    info = {}
    problems = []

    python = ".".join(str(part) for part in tuple(version_info)[:3])
    if tuple(version_info)[:2] < (3, 14):
        problems.append(f"Python 3.14 or newer is required (found {python})")
    else:
        try:
            import compression.zstd  # noqa: F401
        except ImportError:
            problems.append("Python 3.14 module compression.zstd is not available")
    info["python"] = python

    if which("sips") is None:
        problems.append("sips was not found on PATH (macOS only)")
    else:
        try:
            info["sips"] = _output(run, ["sips", "--version"])
        except (OSError, subprocess.CalledProcessError):
            problems.append("sips --version failed")

    node_ok = False
    if which("node") is None:
        problems.append("node was not found on PATH")
    else:
        try:
            info["node"] = _output(run, ["node", "--version"])
            node_ok = True
        except (OSError, subprocess.CalledProcessError):
            problems.append("node --version failed")
        else:
            major = re.match(r"v(\d+)\.", info["node"])
            if not major or int(major[1]) < 22:
                problems.append(f"Node.js 22 or newer is required (found {info['node']})")

    if node_ok:
        paths = json.dumps([str(FRONTEND), str(SCRIPTS)])
        try:
            info["sharp"] = _output(run, ["node", "-e", SHARP_VERSION_JS, paths])
        except (OSError, subprocess.CalledProcessError):
            problems.append("sharp was not found (looked in imstargg-admin-frontend and scripts)")

    if problems:
        raise EnvironmentError("buffy-state-image environment is not ready: " + "; ".join(problems))
    return info
