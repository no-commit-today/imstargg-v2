"""Records of game screens, the evidence that rules and values point to by id."""
import json


def load_screens(path):
    """The screen records of a file, id -> record; an id written twice stops the load."""
    with open(path, encoding="utf-8") as file:
        records = json.load(file)
    screens = {}
    for record in records:
        if record["id"] in screens:
            raise ValueError(f"Screen record {record['id']} is written twice in {path}")
        screens[record["id"]] = record
    return screens


def evidence_ids(node):
    """Every id under an "evidence" key, deep in the rules; the value is a list of ids or a dict of such lists."""
    if isinstance(node, dict):
        for key, value in node.items():
            if key == "evidence":
                lists = value.values() if isinstance(value, dict) else [value]
                for ids in lists:
                    yield from ids
            else:
                yield from evidence_ids(value)
    elif isinstance(node, list):
        for item in node:
            yield from evidence_ids(item)


def check(rules, screens):
    """The evidence ids the rules point to that no screen record has, once each in the order they come."""
    return list(dict.fromkeys(id for id in evidence_ids(rules) if id not in screens))
