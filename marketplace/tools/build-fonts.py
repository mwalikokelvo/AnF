#!/usr/bin/env python3
"""Regenerate the marketplace font entries from the house font package.

Usage:
  python3 marketplace/tools/build-fonts.py <house-font-library-dir> [alwaysforever-fonts-dir]

The package holds catalogue.json (licence/source/version/sha256 per WOFF2),
fonts/*.woff2 and licences/ verbatim. Each family becomes
marketplace/font-<slug>/theme.css with Regular/Bold/Italic WOFF2 embedded as
data:font/woff2;base64 URIs (self-hosted, no font CDN, no tracking) plus the
verbatim licence as OFL.txt beside it. Registry entries (with sha256) are
printed as JSON; paste them into marketplace/registry.json. Reserved Font
Name families in the package are full-font conversions, never subset.
"""
import base64, hashlib, json, os, shutil, sys

PREFIX = "https://raw.githubusercontent.com/mwalikokelvo/AnF/main/marketplace/"
# slug -> (id, version, author, fallback kind)
META = {
    "Inter": ("font-inter", "4.001", "The Inter Project Authors", "sans"),
    "SourceSerif4": ("font-source-serif-4", "4.005", "Adobe", "serif"),
    "IBMPlexSans": ("font-ibm-plex-sans", "1.3.6", "IBM Corp.", "sans"),
    "IBMPlexSerif": ("font-ibm-plex-serif", "2.0.0", "IBM Corp.", "serif"),
    "IBMPlexMono": ("font-ibm-plex-mono", "2.5.0", "IBM Corp.", "mono"),
    "Fraunces": ("font-fraunces", "1.000", "The Fraunces Project Authors", "serif"),
    "AtkinsonHyperlegible": ("font-atkinson-hyperlegible", "1.006", "Braille Institute of America", "sans"),
    "JetBrainsMono": ("font-jetbrains-mono", "2.304", "The JetBrains Mono Project Authors", "mono"),
    "Literata": ("font-literata", "3.103", "The Literata Project Authors", "serif"),
    "PublicSans": ("font-public-sans", "2.001", "USWDS / Impallari Type", "sans"),
    "Newsreader": ("font-newsreader", "1.003", "The Newsreader Project Authors", "serif"),
}
FB = {"sans": "system-ui,sans-serif", "serif": "Georgia,serif", "mono": "ui-monospace,monospace"}
MARKET = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))


def theme_css(family, kind, faces, note):
    out = [f"/* {family} — self-hosted WOFF2 embedded as data: URIs. No external requests, no tracking. {note} Licence: OFL.txt beside this file. */"]
    for weight, italic, data in faces:
        b64 = base64.b64encode(data).decode()
        out.append('@font-face{font-family:"%s";src:url(data:font/woff2;base64,%s) format("woff2");font-weight:%d;font-style:%s;font-display:swap}'
                   % (family, b64, weight, "italic" if italic else "normal"))
    stack = f'"{family}",{FB[kind]}'
    mono = f"--mono:{stack};" if kind == "mono" else ""
    out.append(':root,html,html[data-theme],#workspace-root,#workspace-root[data-theme]{--font:%s;%s}' % (stack, mono))
    out.append('html,body,#workspace-root{font-family:%s!important}' % stack)
    return ("\n".join(out) + "\n").encode()


def emit(fid, name, version, author, family, css, licence, licence_src, description):
    folder = os.path.join(MARKET, fid)
    os.makedirs(folder, exist_ok=True)
    with open(os.path.join(folder, "theme.css"), "wb") as fh:
        fh.write(css)
    shutil.copyfile(licence_src, os.path.join(folder, "OFL.txt"))
    return {"id": fid, "name": name, "version": version, "type": "font", "entry": "theme.css",
            "description": description, "author": author,
            "downloadUrl": PREFIX + fid + "/theme.css",
            "sha256": hashlib.sha256(css).hexdigest(),
            "licence": licence, "licenceUrl": PREFIX + fid + "/OFL.txt",
            "fontFamily": family}


def main():
    pkg = sys.argv[1]
    house = sys.argv[2] if len(sys.argv) > 2 else None
    catalogue = json.load(open(os.path.join(pkg, "catalogue.json")))
    entries = []
    for font in catalogue["fonts"]:
        fid, version, author, kind = META[font["slug"]]
        faces = []
        for file in font["files"]:
            data = open(os.path.join(pkg, file["file"]), "rb").read()
            assert hashlib.sha256(data).hexdigest() == file["sha256"], file["file"]
            faces.append((file["weight"], file["italic"], data))
        faces.sort(key=lambda x: (x[1], x[0]))
        rfn = ("Full font (Reserved Font Name; not subset). " if font["reserved_font_name"]
               else "Subset to Latin + Spanish. ")
        css = theme_css(font["name"], kind, faces, rfn + font["copyright"] + ".")
        licence = "OFL-1.1 + CC0" if font["slug"] == "PublicSans" else "OFL-1.1"
        entries.append(emit(
            fid, font["name"] + " Font", version, author, font["name"], css, licence,
            os.path.join(pkg, font["licence_file"]),
            f"{font['category'].capitalize()} font, Regular/Bold/Italic embedded in the CSS "
            f"(self-hosted, no font CDN, no tracking). {rfn}Licence {licence}; "
            "full text in OFL.txt beside the CSS."))
    if house:
        faces = [(w, it, open(os.path.join(house, "dist", name), "rb").read())
                 for w, it, name in [(400, False, "AlwaysForeverSans-Regular.woff2"),
                                     (700, False, "AlwaysForeverSans-Bold.woff2"),
                                     (400, True, "AlwaysForeverSans-Italic.woff2")]]
        css = theme_css("Always Forever Sans", "sans", faces,
                        "Original Always&Forever house font. Copyright 2026 Always&Forever.")
        entries.append(emit(
            "font-always-forever-sans", "Always Forever Sans Font", "1.0.0", "Always&Forever",
            "Always Forever Sans", css, "OFL-1.1", os.path.join(house, "OFL.txt"),
            "Original Always&Forever house sans, Regular/Bold/Italic embedded in the CSS "
            "(self-hosted, no font CDN, no tracking). Full Spanish set. Licence OFL-1.1; "
            "full text in OFL.txt beside the CSS."))
    print(json.dumps(entries, indent=4))


if __name__ == "__main__":
    main()
