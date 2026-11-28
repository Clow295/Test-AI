#!/usr/bin/env python3
"""Resolve Mach-O chained fixups (arm64, pointer formats 2 and 6) in a COPY of a binary.

usage: unchain.py <in> <out>
Writes absolute pointers where rebases lived, zeroes binds, and renames
LC_DYLD_CHAINED_FIXUPS (0x80000034) to LC_DYLIB_CODE_SIGN_DRS (0x2B) so that
static tools that cannot decode chained fixups treat the data as plain pointers.
The input file is never modified.
"""
import struct, sys, shutil

LC_SEGMENT_64 = 0x19
LC_DYLD_CHAINED_FIXUPS = 0x80000034
LC_NOP_LIKE = 0x2B  # LC_DYLIB_CODE_SIGN_DRS: ignorable


def main(src, dst):
    shutil.copyfile(src, dst)
    f = open(dst, "r+b")
    import mmap
    m = mmap.mmap(f.fileno(), 0)
    magic, cputype, cpusub, ftype, ncmds, sizeofcmds, flags, _ = struct.unpack_from("<IiiIIIII", m, 0)
    assert magic == 0xFEEDFACF, hex(magic)
    off = 32
    segs = []
    cf = None
    for _ in range(ncmds):
        cmd, cmdsize = struct.unpack_from("<II", m, off)
        if cmd == LC_SEGMENT_64:
            segname = m[off + 8: off + 24].split(b"\0")[0].decode()
            vmaddr, vmsize, fileoff, filesize = struct.unpack_from("<QQQQ", m, off + 24)
            segs.append((segname, vmaddr, vmsize, fileoff, filesize))
        elif cmd == LC_DYLD_CHAINED_FIXUPS:
            dataoff, datasize = struct.unpack_from("<II", m, off + 8)
            cf = (off, dataoff, datasize)
        off += cmdsize
    assert cf, "no LC_DYLD_CHAINED_FIXUPS"
    cmd_off, dataoff, datasize = cf
    base = segs[0][1]  # __TEXT vmaddr
    print("segments:", [(s[0], hex(s[1]), hex(s[3])) for s in segs], "image base", hex(base))
    (fx_ver, starts_off, imports_off, symbols_off, imports_count, imports_fmt, symbols_fmt) = struct.unpack_from("<7I", m, dataoff)
    si = dataoff + starts_off
    seg_count = struct.unpack_from("<I", m, si)[0]
    seg_info = struct.unpack_from("<%dI" % seg_count, m, si + 4)
    n_rebase = n_bind = 0
    fmts = set()
    for i, so in enumerate(seg_info):
        if so == 0:
            continue
        ss = si + so
        size, page_size, ptr_fmt, seg_offset, max_valid, page_count = struct.unpack_from("<IHHQIH", m, ss)
        page_starts = struct.unpack_from("<%dH" % page_count, m, ss + 22)
        fmts.add(ptr_fmt)
        if ptr_fmt not in (2, 6):
            raise SystemExit(f"unsupported pointer format {ptr_fmt} in segment {i}")
        seg = segs[i]
        seg_vm, seg_fo = seg[1], seg[3]
        assert seg_vm - base == seg_offset, (seg[0], hex(seg_vm - base), hex(seg_offset))
        for pi, ps in enumerate(page_starts):
            if ps == 0xFFFF:
                continue
            assert not (ps & 0x8000), "multi-start pages not handled"
            fo = seg_fo + pi * page_size + ps
            while True:
                v = struct.unpack_from("<Q", m, fo)[0]
                nxt = (v >> 51) & 0xFFF
                if (v >> 63) & 1:  # bind
                    struct.pack_into("<Q", m, fo, 0)
                    n_bind += 1
                else:  # rebase
                    target = v & ((1 << 36) - 1)
                    high8 = (v >> 36) & 0xFF
                    if ptr_fmt == 6:
                        target += base
                    struct.pack_into("<Q", m, fo, target | (high8 << 56))
                    n_rebase += 1
                if nxt == 0:
                    break
                fo += nxt * 4
    struct.pack_into("<I", m, cmd_off, LC_NOP_LIKE)
    m.flush(); m.close(); f.close()
    print(f"done: rebases={n_rebase} binds={n_bind} formats={sorted(fmts)} -> {dst}")


if __name__ == "__main__":
    main(sys.argv[1], sys.argv[2])
