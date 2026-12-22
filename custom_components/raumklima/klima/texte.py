"""Sätze für Panel und Meldungen."""

from __future__ import annotations

from collections.abc import Sequence

from . import MAX_ALTER, SCHIMMEL_TAGE, Lage, Stufe


def zahl(wert: float, stellen: int = 1) -> str:
    return f"{wert:.{stellen}f}".replace(".", ",")


def aufzaehlung(namen: Sequence[str]) -> str:
    """„A, B und C“"""
    return namen[0] if len(namen) == 1 else f"{', '.join(namen[:-1])} und {namen[-1]}"


def _tage(anzahl: int) -> str:
    return "1 Tag" if anzahl == 1 else f"{anzahl} Tagen"


def was_tun(lage: Lage) -> str:
    """Was gerade hilft."""
    p = lage.punkt
    if p is None:
        return ""
    if lage.lueften_hilft:
        return f"Etwa {lage.minuten} Minuten lüften."
    return "Lüften hilft gerade nicht, draußen ist es zu feucht. Besser heizen oder entfeuchten."


def begruendung(lage: Lage) -> str:
    """Warum, ohne die Empfehlung zu wiederholen."""
    p = lage.punkt
    if p is None:
        if lage.aussen_fehlt:
            return "Vom Außensensor fehlen aktuelle Werte."
        if lage.raum_veraltet:
            stunden = round(MAX_ALTER.total_seconds() / 3600)
            return (
                f"Der Raumsensor hat seit über {stunden} Stunden keinen neuen Wert geliefert. "
                "Bitte Batterie und Verbindung prüfen."
            )
        return "Dieser Raumsensor hat noch keinen Wert geliefert."
    trockener = f"Draußen ist es {zahl(p.innen_g - p.aussen_g)} g/m³ trockener."
    match lage.stufe:
        case Stufe.SCHIMMELGEFAHR:
            return (
                f"Die Ecke war {lage.tage_in_folge} Tage in Folge zu feucht. "
                f"Bitte Ecken und Möbelrückseiten kontrollieren. {was_tun(lage)}"
            )
        case Stufe.SCHIMMEL_DROHT:
            rest = SCHIMMEL_TAGE - lage.tage_in_folge
            in_tagen = "morgen" if rest == 1 else f"in {_tage(rest)}"
            return (
                f"Seit {_tage(lage.tage_in_folge)} zu feucht. Geht das so weiter, "
                f"kann {in_tagen} Schimmel entstehen. {was_tun(lage)}"
            )
        case Stufe.FEUCHT:
            return f"Die kälteste Ecke ist heute seit Stunden zu feucht. {was_tun(lage)}"
        case Stufe.LUEFTEN:
            return trockener
        case Stufe.ZULASSEN:
            return "Draußen ist die Luft feuchter als drinnen. Lüften macht es schlimmer."
        case Stufe.TROCKEN:
            return "Im Moment nicht extra lüften."
    return "Kein Lüften nötig."


def empfehlung(lage: Lage) -> str:
    """Kurzer Text für Karte und Meldung."""
    grund = begruendung(lage)
    return f"{was_tun(lage)} {grund}" if lage.stufe is Stufe.LUEFTEN else grund


def schlagzeile(lage: Lage) -> str:
    """Überschrift der Raumseite."""
    return {
        Stufe.KEINE_DATEN: "Keine aktuellen Werte.",
        Stufe.GUT: "Hier ist alles gut.",
        Stufe.TROCKEN: "Die Luft ist trocken.",
        Stufe.ZULASSEN: "Fenster lieber zulassen.",
        Stufe.LUEFTEN: f"Jetzt etwa {lage.minuten} Minuten lüften.",
        Stufe.FEUCHT: "Heute noch lüften." if lage.lueften_hilft else "Hier ist es zu feucht.",
        Stufe.SCHIMMEL_DROHT: "Hier droht bald Schimmel.",
        Stufe.SCHIMMELGEFAHR: "Auf Schimmel kontrollieren.",
    }[lage.stufe]


def meldung(raeume: Sequence[tuple[str, Lage]]) -> tuple[str, str]:
    """Titel und Text für eine gebündelte Meldung, dringendste Räume zuerst."""
    namen = aufzaehlung([name for name, _ in raeume])
    erste = raeume[0][1].stufe
    if erste is Stufe.SCHIMMELGEFAHR:
        titel = f"Schimmelgefahr: {raeume[0][0]}"
    elif erste is Stufe.SCHIMMEL_DROHT:
        titel = f"Schimmel droht: {raeume[0][0]}"
    elif raeume[0][1].lueften_hilft:
        titel = f"{namen} lüften"
    else:
        titel = f"Zu feucht: {namen}"
    if len(raeume) == 1:
        return titel, empfehlung(raeume[0][1])
    return titel, "\n".join(f"{name}: {empfehlung(lage)}" for name, lage in raeume)
