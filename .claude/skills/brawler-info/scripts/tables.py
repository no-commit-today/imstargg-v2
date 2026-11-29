"""Read the game CSV tables: the first line names the columns, the second gives their types, and a row without
a name continues the array columns of the named row above it."""
import csv
from pathlib import Path

FOLDERS = ("csv_logic", "csv_client")
CARD_ID_BASE = 23000000
BRAWLER_ID_BASE = 16000000


class MissingTable(Exception):
    def __init__(self, name):
        super().__init__(f"Table {name} is not in the data snapshot")
        self.name = name


class MissingColumn(Exception):
    def __init__(self, table, column):
        super().__init__(f"Column {column} is not in the header of {table}")
        self.table = table
        self.column = column


class MissingRow(Exception):
    def __init__(self, table, name):
        super().__init__(f"Row {name} is not in {table}")
        self.table = table
        self.name = name


class Row:
    def __init__(self, table, index, columns, lines):
        self.table = table
        self.index = index
        self._columns = columns
        self._lines = lines
        self.name = lines[0][0]

    def values(self, column):
        """The cells of a column down the named line and the lines that continue it, each in its place; an empty
        cell in the middle stays as "" and the empty cells at the end are cut, so an all-empty column is []."""
        try:
            position = self._columns.index(column)
        except ValueError:
            raise MissingColumn(self.table, column) from None
        values = [line[position] if position < len(line) else "" for line in self._lines]
        while values and values[-1] == "":
            values.pop()
        return values

    def get(self, column, index=0):
        values = self.values(column)
        return values[index] if index < len(values) else ""


class Table:
    def __init__(self, name, columns, rows):
        self.name = name
        self.columns = columns
        self.rows = rows
        self._by_name = {}
        for row in rows:
            self._by_name.setdefault(row.name, row)

    def row(self, name):
        return self._by_name.get(name)


def read_table(name, path):
    with open(path, newline="", encoding="utf-8") as file:
        lines = list(csv.reader(file))
    if len(lines) < 2:
        raise ValueError(f"{path} lacks the header and type lines")
    columns = lines[0]
    groups = []
    for number, line in enumerate(lines[2:], start=3):
        if line and line[0] != "":
            groups.append([line])
        elif not groups:
            raise ValueError(f"Line {number} of {path} continues a row, but no named row comes before it")
        else:
            groups[-1].append(line)
    rows = [Row(name, index, columns, group) for index, group in enumerate(groups)]
    return Table(name, columns, rows)


class Tables:
    def __init__(self, data_dir):
        self.data_dir = Path(data_dir)
        self._tables = {}

    def table(self, name):
        if name not in self._tables:
            path = next((self.data_dir / folder / f"{name}.csv" for folder in FOLDERS
                         if (self.data_dir / folder / f"{name}.csv").is_file()), None)
            if path is None:
                raise MissingTable(name)
            self._tables[name] = read_table(name, path)
        return self._tables[name]


def load(data_dir):
    return Tables(data_dir)


def card_id(row):
    if row.table != "cards":
        raise ValueError(f"A card id comes from a cards row, not from {row.table} row {row.name}")
    return CARD_ID_BASE + row.index


def brawler_id(row):
    if row.table != "characters":
        raise ValueError(f"A brawler id comes from a characters row, not from {row.table} row {row.name}")
    return BRAWLER_ID_BASE + row.index
