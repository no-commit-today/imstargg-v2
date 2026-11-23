"""브롤러 프레스티지 배지의 원본 PNG 검사. 수집기와 등록 도구에서 함께 쓴다."""

import struct
import zlib


def is_complete_badge_png(data: bytes) -> bool:
    if not data.startswith(b"\x89PNG\r\n\x1a\n"):
        return False
    view = memoryview(data)
    offset = 8
    decoded_bytes = 0
    decoder = zlib.decompressobj()
    while offset + 12 <= len(view):
        length, kind = struct.unpack_from(">I4s", view, offset)
        start = offset + 8
        end = start + length
        if end + 4 > len(view):
            return False
        expected_crc, = struct.unpack_from(">I", view, end)
        if zlib.crc32(view[offset + 4:end]) != expected_crc:
            return False
        if offset == 8:
            if kind != b"IHDR" or length != 13:
                return False
            width, height = struct.unpack_from(">II", view, start)
            pixels = width * height
            if not 0 < pixels <= 16_777_216:  # core-admin readPng()의 픽셀 수 제한
                return False
        elif kind == b"IHDR":
            return False
        elif kind == b"IDAT":
            compressed = view[start:end]
            try:
                while compressed and not decoder.eof:
                    decoded_bytes += len(decoder.decompress(compressed, 65536))
                    if decoded_bytes > 9 * pixels:  # 최대 64비트 RGBA와 행 필터 바이트
                        return False
                    compressed = decoder.unconsumed_tail
            except zlib.error:
                return False
        elif kind == b"IEND":
            return length == 0 and end + 4 == len(view) and decoder.eof and decoded_bytes > 0
        offset = end + 4
    return False
