"""Verify APK assets, the packaged phone-brain native libraries, and 16 KB alignment."""
import struct
import sys
import zipfile

def verify_alignment(filename):
    with open(filename, 'rb') as f:
        data = f.read()
    eocd_pos = data.rfind(b'\x50\x4b\x05\x06')
    if eocd_pos == -1:
        raise SystemExit(f'Missing EOCD signature in {filename}')
    cd_entries = struct.unpack('<H', data[eocd_pos+10:eocd_pos+12])[0]
    cd_start = struct.unpack('<I', data[eocd_pos+16:eocd_pos+20])[0]
    pos = cd_start
    so_count = 0
    for _ in range(cd_entries):
        fields = struct.unpack('<IHHHHHHIIIHHHHHII', data[pos:pos+46])
        fn_len, extra_len, comment_len, local_offset = fields[10], fields[11], fields[12], fields[16]
        name = data[pos+46:pos+46+fn_len].decode('utf-8', errors='ignore')
        pos += 46 + fn_len + extra_len + comment_len
        l_fields = struct.unpack('<IHHHIIIIHH', data[local_offset:local_offset+30])
        l_method, l_fn_len, l_extra_len = l_fields[3], l_fields[8], l_fields[9]
        file_data_offset = local_offset + 30 + l_fn_len + l_extra_len
        if name.endswith('.so') and l_method == 0:
            so_count += 1
            if file_data_offset % 16384 != 0:
                raise SystemExit(f'16 KB page alignment failed: {name} at offset {file_data_offset} in {filename}')
        elif l_method == 0:
            if file_data_offset % 4 != 0:
                raise SystemExit(f'4-byte alignment failed: {name} at offset {file_data_offset} in {filename}')
    return so_count

for filename in sys.argv[1:]:
    with zipfile.ZipFile(filename) as apk:
        names = set(apk.namelist())
        for name in ['index.html', 'main.js', 'main.css', 'pdf.worker.mjs',
                     'THIRD-PARTY-LICENSES.txt', 'THIRD-PARTY-STORAGE-LICENSES.txt',
                     'THIRD-PARTY-PHONE-BRAIN-LICENSES.txt']:
            route = 'assets/web/' + name
            if route not in names or not apk.getinfo(route).file_size:
                raise SystemExit(f'Missing native WebView asset: {route} in {filename}')
        for directory in ['cmaps', 'standard_fonts', 'wasm']:
            if not any(name.startswith('assets/web/' + directory + '/') for name in names):
                raise SystemExit(f'Missing PDF runtime directory: {directory}')
        fonts = [n for n in names if n.startswith('assets/web/AlwaysForeverSans-') and n.endswith('.woff2')]
        if len(fonts) != 3:
            raise SystemExit(f'House font faces missing from APK: {fonts}')
        if 'assets/index.html' in names:
            raise SystemExit('Stale root assets would hide an incorrect native routing layout')
        # Phone brain: llama.cpp natives for exactly the supported ABIs,
        # and model weights are downloaded by the user, never bundled.
        abis = {name.split('/')[1] for name in names
                if name.startswith('lib/') and len(name.split('/')) > 2}
        if abis != {'arm64-v8a', 'x86_64'}:
            raise SystemExit(f'Unexpected native ABIs in {filename}: {sorted(abis)}')
        for abi in ('arm64-v8a', 'x86_64'):
            # The exact runtime set libjllama links against (AAR 6.0.0):
            # a dropped transitive .so must fail here, not on the phone.
            for lib in ('libjllama.so', 'libllama.so', 'libggml.so', 'libggml-base.so'):
                route = f'lib/{abi}/{lib}'
                if route not in names or not apk.getinfo(route).file_size:
                    raise SystemExit(f'Missing phone-brain native library: {route} in {filename}')
            if not any(name.startswith(f'lib/{abi}/libggml-cpu-') and name.endswith('.so')
                       and apk.getinfo(name).file_size for name in names):
                raise SystemExit(f'Missing ggml CPU backend modules for {abi} in {filename}')
        if any(name.lower().endswith('.gguf') for name in names):
            raise SystemExit(f'Model weights must never be bundled in {filename}')
        if not any(name.startswith('classes') and name.endswith('.dex')
                   and apk.getinfo(name).file_size for name in names):
            raise SystemExit(f'Missing classes dex in {filename}')
        if 'AndroidManifest.xml' not in names:
            raise SystemExit(f'Missing AndroidManifest.xml in {filename}')
        bundle = apk.read('assets/web/main.js').decode('utf-8', errors='replace')
        for needle in ('Phone brain (offline AI)', 'Hugging Face', 'Gemma Terms of Use', 'Qwen3', 'Apache-2.0'):
            if needle not in bundle:
                raise SystemExit(f'Packaged web bundle is stale or missing disclosure: {needle}')
        licence = apk.read('assets/web/THIRD-PARTY-PHONE-BRAIN-LICENSES.txt').decode('utf-8', errors='replace')
        for needle in ('llama-android', 'Gemma Terms of Use', 'bartowski', 'ai.google.dev/gemma/terms', 'Qwen_Qwen3-1.7B-GGUF', 'Apache License 2.0'):
            if needle not in licence:
                raise SystemExit(f'Phone-brain licence file is missing: {needle}')
        so_count = verify_alignment(filename)
        if so_count == 0:
            raise SystemExit(f'No uncompressed .so libraries found in {filename}')
        print(f'PASS: packaged WebView, PDF assets, phone-brain natives (arm64-v8a + x86_64, no bundled model), and 16 KB page-alignment in {filename} ({so_count} uncompressed .so libraries aligned)')
