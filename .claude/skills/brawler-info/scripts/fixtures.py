"""Write a small data folder in the shape of the downloaded snapshot, for tests."""
import csv

CLIENT_TABLES = ("client_globals", "skill_info_stats")
TEXT_FILES = {"texts": "EN", "texts_patch": "EN", "kr": "KR"}


def write_csv(path, lines):
    path.parent.mkdir(parents=True, exist_ok=True)
    with open(path, "w", newline="", encoding="utf-8") as file:
        csv.writer(file, quoting=csv.QUOTE_ALL, lineterminator="\n").writerows(lines)


def table_lines(rows):
    """Header, type line, and rows; a list value goes down the lines that continue its row with an empty Name."""
    columns = ["Name", *dict.fromkeys(column for row in rows for column in row if column != "Name")]
    lines = [columns, ["string"] * len(columns)]
    for row in rows:
        cells = {column: value if isinstance(value, list) else [value] for column, value in row.items()}
        cells = [cells.get(column, []) for column in columns]
        for depth in range(max(1, *map(len, cells))):
            line = [values[depth] if depth < len(values) else "" for values in cells]
            if depth > 0:
                line[0] = ""
            lines.append(line)
    return lines


def write_tables(folder, tables, texts):
    """tables: table name -> rows (dicts of str or list[str]); texts: "texts" | "texts_patch" | "kr" -> TID -> text.
    Every text file is written, with only its header and type lines when texts leaves it out."""
    for name, rows in tables.items():
        subfolder = "csv_client" if name in CLIENT_TABLES else "csv_logic"
        write_csv(folder / subfolder / f"{name}.csv", table_lines(rows))
    unknown = set(texts) - set(TEXT_FILES)
    if unknown:
        raise ValueError(f"Text files are {', '.join(TEXT_FILES)}, not {', '.join(sorted(unknown))}")
    for name, language in TEXT_FILES.items():
        entries = texts.get(name, {})
        write_csv(folder / "localization" / f"{name}.csv",
                  [["TID", language], ["string", "string"], *([tid, text] for tid, text in entries.items())])
