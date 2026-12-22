#!/usr/bin/env python3
"""Statische controle van firestore.rules: heeft elke 'allow' een schoolgrens of een bewuste uitzondering?
Gebruik: python3 tools/controleer-regels.py firestore.rules"""
import re, sys
tekst = open(sys.argv[1] if len(sys.argv) > 1 else "firestore.rules").read()
GRENS = ["eigenSchool(", "eigenLeerling(", "superbeheerder()", "request.auth.uid == uid", "if false"]
problemen, totaal = 0, 0
for m in re.finditer(r"match\s+(/[^\s{]+(?:/\{[^}]+\})?)\s*\{(.*?)\n    \}", tekst, re.S):
    naam, blok = m.group(1), m.group(2)
    for a in re.finditer(r"allow\s+([\w, ]+):\s*(.*?);", blok, re.S):
        totaal += 1
        voorwaarde = re.sub(r"\s+", " ", a.group(2))
        ok = any(g in voorwaarde for g in GRENS)
        print(f"{'OK  ' if ok else 'FOUT'} {naam:28} {a.group(1):28} {'' if ok else voorwaarde[:80]}")
        problemen += 0 if ok else 1
print(f"\n{totaal} regels gecontroleerd, {problemen} zonder schoolgrens.")
sys.exit(1 if problemen else 0)
