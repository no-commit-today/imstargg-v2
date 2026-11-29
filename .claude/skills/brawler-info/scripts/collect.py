"""Collect: build the information document of every registered brawler from a downloaded data snapshot, with the
report and the manifest. Exit 0 when the documents are written, 1 when they are not (a value differs from a screen
record of this version, or a document is not of the document shape), 2 when the run cannot start or finish."""
import argparse
import hashlib
import json
import shutil
import sys
from datetime import date
from pathlib import Path

import binding
import environment
import evidence
import expression
import figures
import registered as registered_brawlers
import report
import tables
import texts
from document import Source, build
from registered import RegisteredUnavailable
from tables import MissingColumn, MissingRow, MissingTable

REFERENCES = Path(__file__).resolve().parent.parent / "references"
DOCUMENTS = "documents"
OUTPUTS = (DOCUMENTS, "manifest.json", "report.json", "report.md")
RULE_FILES = ("words.json", "figures.json", "meanings.json", "manual-values.json")


class Stop(Exception):
    """The run ends with this exit code; each reason is one line on standard error."""

    def __init__(self, code, *reasons):
        super().__init__(*reasons)
        self.code = code
        self.reasons = reasons


def one_line(text):
    return " ".join(str(text).split())


def read_rules(references):
    """The rule files, each read by its own function; a file that is missing, broken, or of another shape (a key
    missing, a list for a dict) stops the run."""
    readers = {"words.json": expression.load_words, "figures.json": figures.load,
               "meanings.json": binding.load_meanings, "manual-values.json": binding.load_manual_values,
               "screens.json": evidence.load_screens}
    rules = {}
    for name, reader in readers.items():
        try:
            rules[name] = reader(references / name)
        except ValueError as error:
            raise Stop(2, f"{name}: {error}") from error
        except KeyError as error:
            raise Stop(2, f"{name}: 키 {error} 가 없는 줄이 있다") from error
        except (TypeError, AttributeError) as error:
            raise Stop(2, f"{name}: 꼴이 다른 줄이 있다 ({type(error).__name__}: {error})") from error
        except OSError as error:
            raise Stop(2, f"{name}: 읽지 못했다 ({type(error).__name__}: {error})") from error
    return rules


def check_evidence(references, rules):
    """The evidence ids of the four rule files that no screen record has, and the cited records of another state than
    the evidence is written for. The files are walked as written for the ids, since the loaded rules need not keep
    the shape of their evidence; the loaders have already read them without error."""
    screens = rules["screens.json"]
    reasons = []
    for name in RULE_FILES:
        with open(references / name, encoding="utf-8") as file:
            written = json.load(file)
        reasons += [f"{name}: 근거 id {id} 가 screens.json 에 없다" for id in evidence.check(written, screens)]
    reasons += evidence.state_mismatches(rules["figures.json"], rules["meanings.json"], rules["manual-values.json"],
                                         screens)
    if reasons:
        raise Stop(2, *reasons)


def check_places(rules, tables_):
    """The records a meaning line or manual value cites that are not of the place the line fills."""
    reasons = evidence.place_mismatches(rules["meanings.json"], rules["manual-values.json"], rules["screens.json"],
                                        tables_)
    if reasons:
        raise Stop(2, *reasons)


def check_rule_use(rules, notes, documents, brawlers):
    """The records a word rule or figure rule cites whose place, in a document of this run, did not use that rule,
    and on a full run (as the report judges one) the records whose target is in no document."""
    reasons = evidence.unused_evidence(rules["words.json"], rules["figures.json"], notes,
                                       report.document_targets(documents), rules["screens.json"],
                                       full=report.full_run(notes, documents, brawlers))
    if reasons:
        raise Stop(2, *reasons)


def entry_data(data, commit):
    """The tables and texts of another game version, for a manual value written at it: the snapshot of this commit
    next to the data folder first, else the first by name; None when there is none. Each version is read once."""
    read = {}

    def find(game_version):
        if game_version not in read:
            folders = sorted(path for path in data.parent.glob(f"{game_version}-*") if path.is_dir())
            folder = next((path for path in folders if path.name == f"{game_version}-{commit[:7]}"),
                          folders[0] if folders else None)
            read[game_version] = (tables.load(folder), texts.load(folder)) if folder is not None else None
        return read[game_version]
    return find


def read_source(version, commit, data, rules):
    """What a document is built from: the data folder of the version, the rules read from the rule files, and the
    data of another version for a manual value written at it."""
    return Source(tables=tables.load(data), texts=texts.load(data), words=rules["words.json"],
                  figure_rules=rules["figures.json"], meanings=rules["meanings.json"],
                  manual_values=rules["manual-values.json"], screens=rules["screens.json"], game_version=version,
                  entry_data=entry_data(data, commit))


def chosen(brawlers, brawler_ids):
    if brawler_ids is None:
        return brawlers
    ids = {brawler.brawler_id for brawler in brawlers}
    unknown = [id for id in dict.fromkeys(brawler_ids) if id not in ids]
    if unknown:
        raise Stop(2, *(f"--brawler {id} 는 등록된 브롤러가 아니다" for id in unknown))
    return [brawler for brawler in brawlers if brawler.brawler_id in set(brawler_ids)]


def collect(version, commit, data, references, brawler_ids, fetch):
    """The documents, the report and why the documents may not be written."""
    if not data.is_dir():
        raise Stop(2, f"데이터 폴더가 없다: {data}. 받는 명령: python3 get_data.py --version {version} "
                      f"--commit {commit}")
    rules = read_rules(references)
    check_evidence(references, rules)
    try:
        brawlers = registered_brawlers.load(fetch)
    except RegisteredUnavailable as error:
        raise Stop(2, error.reason) from error
    selected = chosen(brawlers, brawler_ids)
    try:
        source = read_source(version, commit, data, rules)
        check_places(rules, source.tables)
        documents, notes = [], []
        for brawler in selected:
            built, found = build(brawler, source)
            notes += found
            if built is not None:
                documents.append(built)
        check_rule_use(rules, notes, documents, brawlers)
        built_report = report.build(notes, documents, source, brawlers)
    except (MissingTable, MissingColumn, MissingRow) as error:
        raise Stop(2, str(error)) from error
    reasons = [f"화면 기록 {entry['screen']} 의 값 {entry['seen']} 이 문서의 값 {entry['document']} 과 다르다 "
               f"({entry['target']} {entry['part']})" for entry in built_report["screens"]["mismatched"]]
    reasons += [f"문서 {entry['brawlStarsId']} 의 모양이 틀렸다: {problem}"
                for entry in built_report["invalidDocuments"] for problem in entry["problems"]]
    return documents, built_report, reasons


def dumped(value):
    return (json.dumps(value, ensure_ascii=False, indent=2) + "\n").encode("utf-8")


def outputs(version, commit, documents, built_report, with_documents):
    """Published path -> bytes of everything a run writes: the report, and the documents and manifest when they
    pass."""
    files = {"report.json": dumped(built_report), "report.md": report.markdown(built_report).encode("utf-8")}
    if not with_documents:
        return files
    entries = []
    for document in sorted(documents, key=lambda document: document["brawlStarsId"]):
        file = f"{DOCUMENTS}/{document['brawlStarsId']}.json"
        files[file] = dumped(document)
        entries.append({"brawlStarsId": document["brawlStarsId"], "file": file,
                        "sha256": hashlib.sha256(files[file]).hexdigest()})
    files["manifest.json"] = dumped({"gameVersion": version, "commit": commit, "documents": entries})
    return files


def write(out, files):
    """Clear what an earlier run left, then write the files; they are all made before anything is cleared."""
    for name in OUTPUTS:
        path = out / name
        if path.is_dir():
            shutil.rmtree(path)
        elif path.exists():
            path.unlink()
    for name, content in files.items():
        (out / name).parent.mkdir(parents=True, exist_ok=True)
        (out / name).write_bytes(content)


def run(version, commit, out, brawler_ids=None, fetch=registered_brawlers.fetch_json, data=None, references=None):
    """Collect into out (environment.out_dir("{today}-{version}") when None) and return the exit code."""
    data = Path(data) if data is not None else environment.data_dir(version, commit)
    references = Path(references) if references is not None else REFERENCES
    try:
        documents, built_report, reasons = collect(version, commit, data, references, brawler_ids, fetch)
    except Stop as stop:
        for reason in stop.reasons:
            print(one_line(reason), file=sys.stderr)
        return stop.code
    out = Path(out) if out is not None else environment.out_dir(f"{date.today().isoformat()}-{version}")
    write(out, outputs(version, commit, documents, built_report, with_documents=not reasons))
    for reason in reasons:
        print(one_line(reason), file=sys.stderr)
    print(out)
    print(" · ".join(f"{basis} {count}" for basis, count in report.basis_totals(built_report).items()))
    return 1 if reasons else 0


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--version", required=True)
    parser.add_argument("--commit", required=True)
    parser.add_argument("--brawler", type=int, nargs="+", action="extend", dest="brawler_ids")
    parser.add_argument("--out", type=Path)
    args = parser.parse_args()
    return run(args.version, args.commit, args.out, brawler_ids=args.brawler_ids)


if __name__ == "__main__":
    sys.exit(main())
