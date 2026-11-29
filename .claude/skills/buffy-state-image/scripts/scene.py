"""Flattens a movie clip's frame 0 into draw items: shapes with their matrices and color transforms applied,
mask groups, and the picture placed into the border's `icon_ph` slot. Anything this does not draw faithfully
stops with DecodeError instead of being guessed."""
from typing import NamedTuple

from sc import DecodeError, Library

SKIP_NAMES = frozenset({"sp_ani", "notification", "icon_dimmed", "anim", "oc_vfx_top_start"})
PLACEHOLDER = "icon_ph"
MAX_DEPTH = 32
NONE = 0xFFFF
IDENTITY = (1.0, 0.0, 0.0, 1.0, 0.0, 0.0)
NO_COLOR = (255.0, 255.0, 255.0, 255.0, 0.0, 0.0, 0.0)
MASK_START, MASK_CONTENT, MASK_END = 38, 39, 40
BLENDS = (0, 8)  # normal, additive


class Source(NamedTuple):
    library: Library
    atlas: str  # name of the texture set: "ui", "buddy"


def multiply_matrix(parent, child):
    """The matrix that applies `child` first and then `parent`."""
    pa, pb, pc, pd, ptx, pty = parent
    ca, cb, cc, cd, ctx, cty = child
    return (pa * ca + pc * cb, pb * ca + pd * cb, pa * cc + pc * cd, pb * cc + pd * cd,
            pa * ctx + pc * cty + ptx, pb * ctx + pd * cty + pty)


def concat_color(outer, inner):
    """The color transform that applies `inner` first and then `outer`."""
    multiply = [inner[k] * outer[k] / 255 for k in range(4)]
    add = [inner[4 + k] * outer[k] / 255 + outer[4 + k] for k in range(3)]
    return tuple(multiply + add)


def apply_matrix(matrix, x, y):
    a, b, c, d, tx, ty = matrix
    return a * x + c * y + tx, b * x + d * y + ty


class _State:
    def __init__(self, picture, skip):
        self.picture = picture
        self.skip = skip
        self.placed = False


def flatten(source: Source, export: str, picture: tuple[Source, str] | None = None,
            skip: frozenset[str] = SKIP_NAMES) -> list[dict]:
    state = _State(picture, skip)
    items = _draw(source, source.library.export_id(export), IDENTITY, NO_COLOR, 0, state)
    if picture is not None and not state.placed:
        raise DecodeError(f"{export!r} has no {PLACEHOLDER} to put the picture in")
    return items


def placeholder_matrix(library: Library, export: str) -> tuple[float, ...]:
    movie_id = library.export_id(export)
    movie = library.movies.get(movie_id)
    if movie is None:
        raise DecodeError(f"{export!r} is not a movie clip")
    for child, matrix, _ in library.frame_elements(movie_id, 0):
        if movie.child_names[child] == PLACEHOLDER:
            return IDENTITY if matrix == NONE else tuple(float(v) for v in library.banks[movie.bank].matrices[matrix])
    return IDENTITY


def _draw(source, object_id, matrix, color, depth, state, blend=0):
    library = source.library
    if depth > MAX_DEPTH:
        raise DecodeError(f"movie clips nest deeper than {MAX_DEPTH}")
    if object_id in library.shapes:
        _check_blend(blend, object_id)
        return [{"atlas": source.atlas, "texture": command.texture,
                 "points": [[*apply_matrix(matrix, x, y), u, v] for x, y, u, v in command.vertices],
                 "color": list(color), "blend": blend}
                for command in library.shapes[object_id]]
    movie = library.movies.get(object_id)
    if movie is None:
        raise DecodeError(f"id {object_id} is not a shape, movie clip, text field or modifier")
    if movie.scale_grid:
        raise DecodeError(f"movie clip {object_id} has a scale grid")
    _check_blend(blend, object_id)
    bank = library.banks[movie.bank] if movie.bank < len(library.banks) else None
    out = []
    group = None
    part = None
    for child_index, matrix_index, color_index in library.frame_elements(object_id, 0):
        child = movie.children[child_index]
        if child in library.modifiers:
            modifier_type = library.modifiers[child]
            if modifier_type == MASK_START:
                if group is not None:
                    raise DecodeError(f"movie clip {object_id} has a mask inside a mask")
                group, part = {"mask": [], "content": []}, "mask"
            elif modifier_type == MASK_CONTENT and group is not None and part == "mask":
                part = "content"
            elif modifier_type == MASK_END and group is not None and part == "content":
                out.append(group)
                group, part = None, None
            elif modifier_type in (MASK_CONTENT, MASK_END):
                raise DecodeError(f"movie clip {object_id} has modifier {modifier_type} outside a mask")
            else:
                raise DecodeError(f"modifier type {modifier_type} is not a mask")
            continue
        name = movie.child_names[child_index] if child_index < len(movie.child_names) else None
        if name in state.skip or child in library.text_fields:
            continue
        child_matrix = matrix if matrix_index == NONE else multiply_matrix(matrix, bank.matrices[matrix_index])
        child_color = color if color_index == NONE else concat_color(color, bank.colors[color_index])
        child_blend = movie.blends[child_index] if child_index < len(movie.blends) else 0
        if blend == BLENDS[1] and child_blend == 0:
            child_blend = blend  # additive carries down to everything drawn inside
        if name == PLACEHOLDER and state.picture is not None:
            picture_source, picture_export = state.picture
            state.placed = True
            drawn = _draw(picture_source, picture_source.library.export_id(picture_export), child_matrix,
                          child_color, depth + 1, state, child_blend)
        else:
            drawn = _draw(source, child, child_matrix, child_color, depth + 1, state, child_blend)
        if group is None:
            out.extend(drawn)
        elif any("mask" in item for item in drawn):
            raise DecodeError(f"movie clip {object_id} has a mask inside a mask")
        else:
            group[part].extend(drawn)
    if group is not None:
        raise DecodeError(f"movie clip {object_id} has a mask that never ends")
    return out


def _check_blend(blend, object_id):
    if blend not in BLENDS:
        raise DecodeError(f"{object_id} is drawn with blend {blend}; only {BLENDS} are supported")
