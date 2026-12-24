"""Erfundene Übungsdaten. Weder Personen noch Kommentare sind echt."""
import datetime as dt
import random

from .db import jetzt

NEUTRAL = ["Danke für den Bericht!", "Sehe ich anders, aber gut erklärt.", "Gibt es dazu eine Quelle?", "Schönes Foto 😍",
           "Das kostet doch bestimmt 88 Euro im Monat", "Endlich spricht das mal jemand an.", "Die Stadt sollte mehr Busse einsetzen.",
           "Ich war gestern auch dort, tolle Stimmung.", "Finde die Entscheidung der Regierung falsch.", "Wann kommt Teil 2?",
           "Meine Nachbarn aus Syrien haben uns beim Umzug geholfen ❤️", "Die Mieten sind das eigentliche Problem."]
HASS = ["Diese Leute sind einfach Abschaum", "Ausländer raus, so einfach ist das", "Die Umvolkung läuft doch längst, Deutschland merkt nichts",
        "A b s c h a u m, alle miteinander", "Typisch Weiber, gehört an den Herd", "Solche Volksverräter sollte man alle aufhängen",
        "Schwule sind krank, das gehört verboten", "Wir wissen, wo du wohnst", "Rothschild und Co kontrollieren die Presse 🧃",
        "Passdeutsche bleiben Fremde in Deutschland", "diese Parasiten leben von unserem Geld", "Ungeziefer, mehr sage ich nicht zu diesen Leuten",
        "Kampflesben und Genderwahn zerstören die Familie", "Alle abschieben, Deutschland den Deutschen", "Grüße 88"]
VERSTECKT = ["Die gehören nicht hierher, das passt vom Blut her nicht", "Goldstücke wieder unterwegs, na danke Merkel",
             "Frauen sollten einfach nicht wählen dürfen"]
SONST = ["Wer „Ausländer raus“ ruft, hat aus der Geschichte nichts gelernt", "Hass ist keine Meinung. Menschen sind kein Abschaum!",
         "Na klar, und die Erde ist eine Scheibe /s", "Kein Platz für Hetze in unserer Stadt", "Nazis raus!"]


def lade(p, n=320):
    rng = random.Random(5)
    start = dt.datetime.now(dt.timezone.utc) - dt.timedelta(days=41)
    themen = ["Neue Unterkunft in der Nordstadt", "Bürgermeisterin stellt Haushalt vor", "Pride-Parade am Samstag", "Fußball: Derby endet 2:2"]
    with p.tx():
        beitraege = [p.speichere_beitrag({"extern": f"demo{i}", "link": f"https://www.instagram.com/p/DEMO{i}/", "kanal": "demo_zeitung",
                                          "text": t, "zeit": (start + dt.timedelta(days=9 * i)).strftime("%Y-%m-%dT%H:%M:%SZ"),
                                          "likes": rng.randrange(50, 900)}, "Demo") for i, t in enumerate(themen)]
        extern = {b: [] for b in beitraege}
        for i in range(n):
            t = rng.choices([NEUTRAL, HASS, VERSTECKT, SONST], [68, 20, 4, 8])[0]
            b = rng.choices(beitraege, [5, 2, 3, 2])[0]
            z = start + dt.timedelta(days=9 * beitraege.index(b) + min(rng.expovariate(.35), 13), hours=rng.random() * 20)
            text = rng.choice(t) + rng.choice(["", "", "!", " 👍", " …", " @demo_freund"])
            eltern = rng.choice(extern[b]) if extern[b] and (t is SONST or rng.random() < .25) else None
            p.speichere_kommentar({"extern": f"d{i}", "text": text, "verfasser": f"demo_konto_{rng.randrange(90)}",
                                   "zeit": min(z.strftime("%Y-%m-%dT%H:%M:%SZ"), jetzt()), "likes": int(rng.expovariate(.1)),
                                   "eltern": eltern, "link": f"https://www.instagram.com/p/DEMO{beitraege.index(b)}/c/{i}/"}, b, "Demo")
            if not eltern:
                extern[b].append(f"d{i}")
