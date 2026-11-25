"""Approval keys (cause, group, decision fingerprint), the committed approvals file and the map status."""
import datetime
import hashlib
import json
import re
from pathlib import Path

from rules import REFERENCES, blocks

ENTRY_FIELDS = {"cause", "group", "fingerprint", "decision", "approvedOn"}
DATE = re.compile(r"\d{4}-\d{2}-\d{2}")


def decision_fingerprint(cause: str, group: str, decision: dict) -> str:
    """The first 16 hex digits of the sha256 of the canonical JSON of (cause, group, decision)."""
    canonical = json.dumps({"cause": cause, "group": group, "decision": decision}, sort_keys=True,
                           separators=(",", ":"), ensure_ascii=False)
    return hashlib.sha256(canonical.encode()).hexdigest()[:16]


def hit_key(hit: dict) -> str:
    return f"{hit['cause']}|{hit['group']}|{hit['fingerprint']}"


def _check_entry(index, entry):
    if not isinstance(entry, dict) or entry.keys() != ENTRY_FIELDS:
        raise ValueError(f"approval {index}: an entry must have exactly {', '.join(sorted(ENTRY_FIELDS))}")
    where = f"approval {index} ({entry['cause']}|{entry['group']})"
    if not all(isinstance(entry[field], str) and entry[field] for field in ("cause", "group", "fingerprint")):
        raise ValueError(f"{where}: cause, group and fingerprint must be non-empty strings")
    if not isinstance(entry["decision"], dict):
        raise ValueError(f"{where}: decision must be an object")
    expected = decision_fingerprint(entry["cause"], entry["group"], entry["decision"])
    if entry["fingerprint"] != expected:
        raise ValueError(f"{where}: fingerprint {entry['fingerprint']} does not match its decision ({expected}); "
                         "approvals are copied from a review draft, not edited by hand")
    approved_on = entry["approvedOn"]
    try:
        if not (isinstance(approved_on, str) and DATE.fullmatch(approved_on)):
            raise ValueError
        datetime.date.fromisoformat(approved_on)
    except ValueError:
        raise ValueError(f"{where}: approvedOn {approved_on!r} is not a YYYY-MM-DD date") from None


def load_approvals(path=REFERENCES / "approvals.json") -> tuple[set[str], str]:
    """The approved keys and the sha256 of the file bytes. Raises ValueError on an edited or malformed entry."""
    path = Path(path)
    raw = path.read_bytes()
    table = json.loads(raw)
    if not isinstance(table, dict) or table.keys() != {"version", "approvals"}:
        raise ValueError(f"{path.name}: the file must have exactly version and approvals")
    if table["version"] != 1:
        raise ValueError(f"{path.name}: version {table['version']!r} is not 1")
    if not isinstance(table["approvals"], list):
        raise ValueError(f"{path.name}: approvals must be a list")
    keys = set()
    for index, entry in enumerate(table["approvals"]):
        _check_entry(index, entry)
        key = hit_key(entry)
        if key in keys:
            raise ValueError(f"approval {index}: {key} is listed twice")
        keys.add(key)
    return keys, hashlib.sha256(raw).hexdigest()


def map_status(blocked: list, hits: list[dict], rules: dict, approved: set[str]) -> tuple[str, list[str]]:
    """("blocked" | "review" | "ready", the sorted unapproved blocking keys). The caller decides waiting-data."""
    unapproved = set()
    for hit in hits:
        rule = rules.get(hit["cause"])
        if rule is None:
            raise ValueError(f"{hit['cause']}: the hit's cause is not in the rules table")
        key = hit_key(hit)
        if blocks(rule) and key not in approved:
            unapproved.add(key)
    if blocked:
        return "blocked", sorted(unapproved)
    return ("review" if unapproved else "ready"), sorted(unapproved)
