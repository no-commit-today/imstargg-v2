import subprocess
import tempfile
import unittest
from pathlib import Path

from environment import assets_root, cache_dir, check_environment, data_dir, out_dir


def completed(stdout):
    return subprocess.CompletedProcess([], 0, stdout=stdout, stderr="")


def fake_run(argv, **kwargs):
    if argv[0] == "sips":
        return completed("sips-316\n")
    if argv[0] == "node" and argv[1] == "--version":
        return completed("v24.18.0\n")
    if argv[0] == "node" and argv[1] == "-e":
        return completed("0.34.5\n")
    raise AssertionError(argv)


def git(*args, cwd):
    subprocess.run(["git", *args], cwd=cwd, check=True, capture_output=True)


class EnvironmentTest(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.addCleanup(self.tmp.cleanup)
        self.root = Path(self.tmp.name).resolve()

    def test_assets_root_from_a_worktree_is_the_main_checkout(self):
        main = self.root / "main"
        main.mkdir()
        git("init", "-q", cwd=main)
        git("-c", "user.name=t", "-c", "user.email=t@t", "commit", "-q", "--allow-empty", "-m", "x", cwd=main)
        worktree = self.root / "wt"
        git("worktree", "add", "-q", str(worktree), cwd=main)
        self.assertEqual(assets_root(worktree), main.resolve() / ".assets")
        self.assertEqual(assets_root(main), main.resolve() / ".assets")

    def test_outside_git_is_an_error(self):
        plain = self.root / "plain"
        plain.mkdir()
        with self.assertRaises(RuntimeError):
            assets_root(plain)

    def test_data_cache_and_out_dirs_live_under_assets_root(self):
        root = assets_root()
        self.assertEqual(data_dir("70.648", "437af4bf141583719a77f4fc83d8763154191484"),
                         root / "buffy-state-image-data" / "70.648-437af4b")
        self.assertEqual(cache_dir(), root / "buffy-state-image-cache")
        self.assertEqual(out_dir("2026-11-30", "70.648"), root / "2026-11-30-buffy-state-70.648")

    def test_missing_sips_and_old_node_are_reported_together(self):
        """sips 가 없고 Node 가 20 이면 두 까닭을 함께 담는다"""
        def run(argv, **kwargs):
            return completed("v20.0.0\n") if argv[:2] == ["node", "--version"] else fake_run(argv, **kwargs)
        with self.assertRaises(EnvironmentError) as caught:
            check_environment(run=run, which=lambda name: None if name == "sips" else f"/usr/bin/{name}",
                              version_info=(3, 14, 8))
        self.assertIn("sips", str(caught.exception))
        self.assertIn("Node.js 22 or newer is required (found v20.0.0)", str(caught.exception))

    def test_old_python_is_reported(self):
        with self.assertRaisesRegex(EnvironmentError, "Python 3.14"):
            check_environment(run=fake_run, which=lambda name: f"/usr/bin/{name}", version_info=(3, 13, 0))

    def test_versions_are_recorded(self):
        info = check_environment(run=fake_run, which=lambda name: f"/usr/bin/{name}", version_info=(3, 14, 8))
        self.assertEqual(info, {"python": "3.14.8", "sips": "sips-316", "node": "v24.18.0", "sharp": "0.34.5"})


if __name__ == "__main__":
    unittest.main()
