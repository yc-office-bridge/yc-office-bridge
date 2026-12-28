"""Check raw Scripts at the XAR heap offset before publishing a Linux-built Mac pkg."""
import gzip
import struct
import sys
import zlib
from xml.etree import ElementTree


def verify(path):
    with open(path, 'rb') as stream:
        magic, size, version, length, plain_size, _ = struct.unpack(
            '>4sHHQQI', stream.read(28))
        if magic != b'xar!' or version != 1 or size < 28:
            raise ValueError('Bad XAR header')
        stream.seek(size)
        toc = zlib.decompress(stream.read(length))
        if len(toc) != plain_size:
            raise ValueError('Bad XAR table length')
        entries = [item for item in ElementTree.fromstring(toc).findall('toc/file')
                   if item.findtext('name') == 'Scripts']
        if len(entries) != 1:
            raise ValueError('Expected exactly one Scripts entry')
        data = entries[0].find('data')
        offset = size + length + int(data.findtext('offset'))
        stream.seek(offset)
        if stream.read(2) != b'\x1f\x8b' or data.find('encoding').get('style') != 'application/octet-stream':
            raise ValueError(f'Scripts at offset {offset} must be raw gzip without XAR recompression')
        stream.seek(offset)
        payload = gzip.decompress(stream.read(int(data.findtext('length'))))
        if not payload.startswith(b'070707') or b'TRAILER!!!\0' not in payload[-1024:]:
            raise ValueError('Expected complete odc cpio Scripts archive')
        print(f'PASS: raw Scripts at {offset}, gzip CRC and cpio framing')


if __name__ == '__main__':
    verify(sys.argv[1])
