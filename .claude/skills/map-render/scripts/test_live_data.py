import tempfile
import unittest
from pathlib import Path
from unittest import mock

import environment
from decode_level import decode, load_expected

LIVE_VERSION, LIVE_COMMIT = "70.648", "437af4bf141583719a77f4fc83d8763154191484"


def live_path(*parts) -> Path:
    """A path inside the downloaded 70.648 data folder; fails (never skips) when it is missing."""
    path = environment.data_dir(LIVE_VERSION, LIVE_COMMIT).joinpath(*parts)
    if not path.exists():
        raise AssertionError(f"Live data cache missing: {path}. Download it with get_data.py.")
    return path


class LiveDecodeTest(unittest.TestCase):
    def test_70_648_decodes_to_the_committed_expectations(self):
        # A cache folder of its own: the decoder and sips really run, and the shared cache stays as it is.
        with tempfile.TemporaryDirectory() as cache:
            result = decode(live_path("level.sc"), Path(cache), load_expected())
        expected = load_expected()[result["sha256"]]
        self.assertEqual(result["report"]["counts"], expected["counts"])
        self.assertEqual(result["report"]["emptyNames"], expected["emptyNames"])
        self.assertEqual(result["report"]["librarySha256"], expected["librarySha256"])
        self.assertEqual(result["report"]["atlas"], expected["atlas"])

    def test_missing_live_cache_fails_with_the_path(self):
        with mock.patch.object(environment, "data_dir", return_value=Path("/nonexistent/x")):
            with self.assertRaises(AssertionError) as caught:
                live_path("level.sc")
        self.assertIn("/nonexistent/x", str(caught.exception))


if __name__ == "__main__":
    unittest.main()
