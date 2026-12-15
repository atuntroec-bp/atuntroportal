"""Convierte guias/asistente-portal.md -> js/ayuda-guias.js (datos del buscador de Ayuda).

Uso:  python3 guias/generar_ayuda.py      (luego python3 build.py)

Formato que lee del .md:
  ## Módulo            (o ### Módulo dentro de una sección)
  **Título de la guía** — Roles: todos | Operaciones, Jefe de Operaciones, Administración, Contabilidad, Master
  1. paso  /  - paso    (líneas de lista hasta la siguiente guía o título)
Lo que no tiene la línea "— Roles:" (tablas, introducciones) no entra al buscador.
"""
import json, re
from pathlib import Path

R = Path(__file__).resolve().parent.parent
SRC = R / "guias" / "asistente-portal.md"
OUT = R / "js" / "ayuda-guias.js"

ROLES = {
    "operaciones": "operaciones",
    "jefe de operaciones": "operaciones_master",
    "administración": "admin", "administracion": "admin",
    "contabilidad": "contabilidad",
    "master": "master",
}
TODOS = ["operaciones", "operaciones_master", "admin", "contabilidad", "master"]
GUIA = re.compile(r"^\*\*(.+?)\*\*\s+—\s+Roles:\s*(.+?)\s*$")


def roles(txt):
    t = txt.strip().rstrip(".").lower()
    if t == "todos":
        return list(TODOS)
    out = []
    for p in re.split(r",|\by\b", t):
        p = p.strip()
        if not p:
            continue
        if p not in ROLES:
            raise SystemExit(f"Rol desconocido en la guía: '{p}'")
        out.append(ROLES[p])
    if "master" not in out:
        out.append("master")
    return out


def md_inline(s):
    s = s.replace("&", "&amp;").replace("<", "&lt;").replace(">", "&gt;")
    return re.sub(r"\*\*(.+?)\*\*", r"<b>\1</b>", s)


def main():
    guias, modulo, actual = [], "", None
    for raw in SRC.read_text(encoding="utf-8").splitlines():
        line = raw.rstrip()
        h = re.match(r"^(#{2,3})\s+(.+)$", line)
        if h:
            actual = None
            nombre = re.sub(r"\s*\(.*\)$", "", h.group(2)).strip()
            if h.group(1) == "##":
                modulo = "General" if nombre.lower().startswith("guías generales") else nombre
                if nombre.lower() in ("otros módulos operativos",):
                    modulo = ""
            else:
                modulo = nombre
            continue
        g = GUIA.match(line)
        if g:
            actual = {"m": modulo, "t": g.group(1).strip(), "r": roles(g.group(2)), "p": [], "o": False}
            guias.append(actual)
            continue
        if actual is None:
            continue
        li = re.match(r"^\s*(\d+)\.\s+(.+)$", line)
        bu = re.match(r"^\s*-\s+(.+)$", line)
        if li:
            actual["o"] = True
            actual["p"].append(md_inline(li.group(2)))
        elif bu:
            actual["p"].append(md_inline(bu.group(1)))
        elif line.strip() and not line.startswith("|"):
            actual = None  # párrafo suelto: termina la guía
    guias = [g for g in guias if g["p"]]
    js = ("/* GENERADO por guias/generar_ayuda.py desde guias/asistente-portal.md — no editar a mano. */\n"
          "var AYUDA_GUIAS = " + json.dumps(guias, ensure_ascii=False, indent=0) + ";\n")
    OUT.write_text(js, encoding="utf-8")
    print(f"{len(guias)} guías -> {OUT.relative_to(R)}")


if __name__ == "__main__":
    main()
