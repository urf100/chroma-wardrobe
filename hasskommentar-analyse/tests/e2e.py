"""Rundgang im echten Browser. Aufruf: python tests/e2e.py <Adresse> <Bildordner>  (braucht Playwright für Python)"""
import os
import re
import sys

from playwright.sync_api import expect, sync_playwright

VORHANDEN = "/opt/pw-browsers/chromium"
url, ordner = sys.argv[1], sys.argv[2]
os.makedirs(ordner, exist_ok=True)
with sync_playwright() as pw:
    b = pw.chromium.launch(**({"executable_path": VORHANDEN} if os.path.exists(VORHANDEN) else {}))
    s = b.new_context(viewport={"width": 1320, "height": 900}, locale="de-DE").new_page()
    fehler = []
    s.on("console", lambda m: fehler.append(m.text) if m.type == "error" else None)
    s.on("pageerror", lambda e: fehler.append(str(e)))
    bild = lambda n: s.screenshot(path=f"{ordner}/{n}.png", full_page=True)
    s.goto(url)
    karte = s.locator("form", has_text="Übungsprojekt")
    for f in karte.locator("input").all():
        f.fill("demo-passwort-1")
    bild("0-start")
    karte.get_by_role("button").click()
    expect(s.get_by_role("heading", name="Übersicht")).to_be_visible(timeout=15000)
    bild("1-uebersicht")

    nav = lambda n: s.locator("nav").get_by_role("button", name=n, exact=True).click()
    nav("Sammeln")
    s.get_by_label("Link zum Beitrag", exact=True).fill("https://www.instagram.com/p/NEU1/")
    s.get_by_label("Kopierte Kommentare").fill("anna.b\n3 Tage\nDie sind doch alle Abschaum <img src=x onerror=alert(1)> 🧃\nGefällt 12 Mal\nAntworten\nkarl\n5 Std.\nHass ist keine Meinung\nAntworten\n")
    s.get_by_role("button", name="Vorschau", exact=True).click()
    expect(s.get_by_text("2 Kommentare erkannt")).to_be_visible()
    bild("2-sammeln")
    s.get_by_role("button", name="Speichern").click()
    expect(s.get_by_text("2 neu, 0 schon bekannt")).to_be_visible()

    nav("Prüfen")
    s.locator("#suche").fill("onerror")
    expect(s.get_by_text(re.compile(r"^\s*1 Kommentare"))).to_be_visible()
    s.locator("#suche").press("Enter")
    expect(s.locator("#kommentartext mark").first).to_have_text("Abschaum")
    # Screenshot per Drag-and-drop
    dt = s.evaluate_handle("""async () => { const c = document.createElement('canvas'); c.width = 600; c.height = 200; const x = c.getContext('2d');
        x.fillStyle = '#fff'; x.fillRect(0, 0, 600, 200); x.fillStyle = '#000'; x.font = '24px sans-serif'; x.fillText('anna.b  Die sind doch alle ...', 80, 60);
        const b = await new Promise(r => c.toBlob(r)); const d = new DataTransfer(); d.items.add(new File([b], 's.png', { type: 'image/png' })); return d }""")
    s.dispatch_event("#ablage", "drop", {"dataTransfer": dt})
    expect(s.get_by_text("Original mit Name und Profilbild")).to_be_visible()
    s.get_by_role("button", name="Schwärzen").click()
    m = s.locator("#maler").bounding_box()
    s.mouse.move(m["x"] + 10, m["y"] + 10)
    s.mouse.down()
    s.mouse.move(m["x"] + 200, m["y"] + 90, steps=5)
    s.mouse.up()
    bild("3-schwaerzen")
    s.get_by_role("button", name="Geschwärzte Fassung speichern").click()
    expect(s.get_by_text("Geschwärzt, für die Arbeit")).to_be_visible()
    # Tastenkürzel: Hass, Kategorie 1, Schweregrad 4, Ironie
    for t in "h1ri":
        s.keyboard.press(t)
    for n in ("Rassismus", "Entmenschlichung", "Ironie"):
        expect(s.locator(".wahl button", has_text=n)).to_have_attribute("aria-pressed", "true")
    bild("4-pruefen")
    s.keyboard.press("Enter")
    expect(s.get_by_text("Das war der letzte Kommentar")).to_be_visible()
    expect(s.locator(".liste .eintrag")).to_contain_text("geprüft")

    s.get_by_role("button", name="Stichproben und Übereinstimmung").click()
    s.get_by_label("Umfang").fill("24")
    s.get_by_role("button", name="Ziehen").click()
    expect(s.get_by_text("24 aus")).to_be_visible()
    s.get_by_role("button", name="Codieren").click()
    hass = re.compile("Abschaum|raus, so|Umvolkung|Weiber|aufhängen|krank|wo du wohnst|Rothschild|Passdeutsche|Parasiten|Ungeziefer|Kampflesben|abschieben|Blut|wählen dürfen", re.I)

    def codiere(n):
        # Die Zufallsstichprobe kann den oben schon geprüften K000321 enthalten.
        expect(s.locator(".liste .eintrag")).to_have_count(n)
        expect(s.locator(".liste .eintrag[aria-current=true]")).to_have_count(1)
        ab = s.locator(".liste .eintrag").evaluate_all("x => x.findIndex(e => e.getAttribute('aria-current') === 'true')")
        for i in range(ab, n):
            jetzt = s.locator(".liste .eintrag[aria-current=true]")
            expect(jetzt).to_contain_text(re.compile("offen|K000321"))
            assert not s.get_by_text("Bisherige Urteile").count(), "Stichprobe ist nicht blind"
            t = s.locator("#kommentartext").inner_text()
            for x in ("h12e" if hass.search(t) else "n"):
                s.keyboard.press(x)
            with s.expect_response(lambda r: r.url.endswith("/codierung") and r.ok):
                s.keyboard.press("Enter")
            if i < n - 1:
                expect(s.locator(".liste .eintrag").nth(i + 1)).to_have_attribute("aria-current", "true")
                s.wait_for_timeout(60)
    codiere(24)
    bild("5-stichprobe")
    s.locator("#codierer").select_option("Codierer 2")
    expect(s.locator(".liste .eintrag").first).to_contain_text("offen")
    s.wait_for_timeout(200)
    codiere(24)
    s.get_by_role("button", name="Stichproben und Übereinstimmung").click()
    s.get_by_role("button", name="Berechnen").click()
    expect(s.get_by_text(re.compile("24 gemeinsam codierte Kommentare, davon 2[34] ohne"))).to_be_visible()
    bild("6-kappa")
    s.get_by_role("button", name="Schließen").click()

    nav("Regeln und KI")
    s.get_by_placeholder(re.compile("Text eingeben")).fill("So ein 4bsch4um")
    s.get_by_role("button", name="Testen").click()
    expect(s.locator("mark")).to_have_text("4bsch4um")
    s.get_by_role("button", name="Vorschau ansehen").click()
    senden = s.get_by_role("button", name="100 Kommentare senden")
    expect(senden).to_be_disabled()
    bild("7-freigabe")
    s.get_by_role("button", name="Abbrechen").click()
    bild("8-regeln")
    nav("Auswerten")
    expect(s.get_by_text("Hochgerechneter Anteil")).to_be_visible(timeout=20000)
    for _ in range(100):
        if s.evaluate("[...document.images].every(i => i.complete && i.naturalWidth)"):
            break
        s.wait_for_timeout(200)
    else:
        raise AssertionError("Diagramme fehlen")
    assert s.locator("#inhalt img").count() >= 6, "Es werden zu wenige Diagramme gezeigt"
    bild("9-auswerten")
    nav("Belege und Export")
    with s.expect_download() as d:
        s.get_by_role("button", name="Export laden").click()
    assert d.value.suggested_filename.endswith(".zip")
    s.get_by_label("Kommentar-IDs").fill("K000321")
    with s.expect_download() as d:
        s.get_by_role("button", name="PDF laden").click()
    d.value.save_as(f"{ordner}/bericht.pdf")
    s.get_by_role("button", name="Prüfen", exact=True).last.click()
    expect(s.get_by_text("Unversehrt")).to_be_visible()
    bild("10-belege")
    nav("Einstellungen")
    expect(s.get_by_text("Passwort ändern")).to_be_visible()
    bild("11-einstellungen")
    s.set_viewport_size({"width": 390, "height": 800})
    nav("Prüfen")
    s.wait_for_timeout(400)
    assert s.evaluate("document.documentElement.scrollWidth") <= 390, "Seite läuft auf schmalem Bildschirm über"
    s.get_by_role("button", name="Sperren").click()
    expect(s.get_by_role("heading", name="Hasskommentar-Analyse")).to_be_visible()
    fehler = [f for f in fehler if "204" not in f]
    assert not fehler, fehler
    b.close()
print("Rundgang bestanden")
