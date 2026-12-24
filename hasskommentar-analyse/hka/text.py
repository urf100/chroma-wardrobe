"""Textwerkzeuge: Schreibvarianten auflösen, Namen entfernen, Begriffe zerlegen."""
import re
import unicodedata

_KYR = str.maketrans("аеорсухкмнтвіАЕОРСУХКМНТВІ", "aeopcyxkmhtbiAEOPCYXKMHTBI")
_LEET = str.maketrans({"4": "a", "@": "a", "3": "e", "€": "e", "1": "i", "!": "i", "0": "o",
                       "5": "s", "$": "s", "7": "t"})
_RAND = " \t\n.,;:!?\"'„“”‚‘’»«›‹()[]{}<>…–—-_/\\|~#*+=`´"


def falte(s: str) -> str:
    """Kleinschreibung, Umlaute als ae/oe/ue, Akzente weg, ähnlich aussehende Zeichen vereinheitlicht."""
    s = unicodedata.normalize("NFKC", s).translate(_KYR).lower()
    s = s.replace("ä", "ae").replace("ö", "oe").replace("ü", "ue").replace("ß", "ss")
    return "".join(c for c in unicodedata.normalize("NFD", s) if not unicodedata.combining(c))


class Wort:
    __slots__ = ("a", "e", "formen", "maske", "roh")

    def __init__(self, roh, a, e, formen=None):
        kern = roh.lstrip(_RAND)
        a += len(roh) - len(kern)
        kern = kern.rstrip(_RAND)
        # "N*****": Sternchen am Wortende gehören zur Maskierung, nicht zum Rand
        rest = roh[roh.find(kern) + len(kern):] if kern else ""
        stern = len(rest) - len(rest.lstrip("*"))
        self.roh, self.a, self.e = kern, a, a + len(kern) + stern
        f = falte(kern)
        self.maske = None
        if formen:
            self.formen = formen
            return
        self.formen = {f}
        if any(c.isalpha() for c in f):
            self.formen.add(f.translate(_LEET))
            self.formen.add(re.sub(r"[.\-_'’·*]", "", f))
            self.formen.add(re.sub(r"[.\-_'’·*]", "", f.translate(_LEET)))
            for x in list(self.formen):
                self.formen.add(re.sub(r"(.)\1{2,}", r"\1", x))
                self.formen.add(re.sub(r"(.)\1{2,}", r"\1\1", x))
            voll = f + "*" * stern
            if "*" in voll and sum(c.isalpha() for c in voll) >= 2:
                teile = re.split(r"(\*+)", voll)
                self.maske = re.compile("".join(
                    (r"[a-z]{%d,%d}" % (len(t), len(t) + 2) if set(t) == {"*"} else re.escape(t))
                    for t in teile if t))
        self.formen.discard("")


_GESPERRT = re.compile(r"(?<!\w)(?:\w[ .\-_*]){2,}\w(?!\w)")


def zerlege(text: str) -> list[Wort]:
    worte = []
    for m in re.finditer(r"\S+", text):
        w = Wort(m.group(), m.start(), m.end())
        if w.roh:
            worte.append(w)
    return worte


def gesperrte(text: str) -> list[Wort]:
    """Erkennt auseinandergezogene Wörter wie 'A b s c h a u m' oder 'x.y.z'."""
    aus = []
    for m in _GESPERRT.finditer(text):
        z = re.sub(r"[ .\-_*]", "", m.group())
        f = falte(z)
        aus.append(Wort(m.group(), m.start(), m.end(), {f, f.translate(_LEET)}))
    return aus


def teilworte(w: Wort) -> list[Wort]:
    if not re.search(r"[-/]", w.roh):
        return []
    return [Wort(m.group(), w.a + m.start(), w.a + m.end())
            for m in re.finditer(r"[^-/]+", w.roh) if len(m.group()) > 2]


# ---------- Anonymisierung ----------
VORNAMEN = set("""
adrian ahmed ahmet alexander alexandra ali alina amelie amir andrea andreas angelika anja anke anna anne annika
antje anton aylin ayse barbara bernd bettina birgit björn burak can carina carolin caroline charlotte christian
christiane christina christine christoph claudia clara dagmar daniel daniela david deniz dennis dieter dominik doris
elena elif elias elke emilia emily emma emre erik esra eva fabian fatma felix finn florian frank franziska friedrich
gabriele georg gerhard gisela günter gustav hannah hans hasan heike heinz helga helmut henrik ibrahim ingrid isabel
isabella jakob jan jana jasmin jennifer jens joachim johanna johannes jonas jörg josef julia julian jürgen karin karl
katharina kathrin katja kerstin kevin khaled klaus laura lea lena leon leonie linda lisa louisa luca luisa lukas magdalena
manfred manuel manuela marcel marco maria marie marina mario marion markus martin martina matthias max maximilian mehmet
melanie merve michael michaela miriam mohamed mohammad mohammed moritz murat mustafa nadine natalie nele nicole niklas
nina oliver omar oskar pascal patrick paul paula peter petra philipp rainer ralf ramona rebecca renate robert roland
sabine samira sandra sara sarah sascha sebastian selin silke silvia simon simone sofia sonja sophie stefan stefanie
stephan susanne svenja tamara tanja theo theresa thomas thorsten tim timo tobias tom torsten ulrich ulrike ursula
uwe vanessa vera verena victoria volker walter werner wolfgang yusuf yasmin zeynep
""".split())
_FEST = [
    (re.compile(r"(?:https?://|www\.)\S+", re.I), "[LINK]"),
    (re.compile(r"\b(?:instagram|tiktok|youtube|youtu|facebook|t)\.(?:com|be|me)/\S+", re.I), "[LINK]"),
    (re.compile(r"[\w.+-]+@[\w-]+\.[\w.-]+"), "[E-MAIL]"),
    (re.compile(r"@[\w](?:[\w.]*[\w])?"), "[NAME]"),
    (re.compile(r"(?<![\w.])(?:\+|00)?\d(?:[\s/()-]?\d){7,14}(?!\w)"), "[TELEFON]"),
]
_ANREDE = re.compile(r"\b(Herr|Herrn|Frau|Hr\.|Fr\.|Dr\.|Prof\.)\s+(?:(?:Dr\.|Prof\.)\s+)*"
                     r"([A-ZÄÖÜ][\wäöüß-]+(?:\s+[A-ZÄÖÜ][\wäöüß-]+)?)")
_TOKEN = re.compile(r"\w(?:[\w.]*\w)?")


def anonymisiere(text: str, verfasser=frozenset(), namensliste=()) -> str:
    """Ersetzt Links, Kontaktdaten, @Konten, bekannte Nutzernamen und erkennbare Personennamen.

    Vor- und Nachnamen im Fließtext lassen sich automatisch nicht vollständig finden. Deshalb
    zeigt das Programm vor jeder externen Weitergabe eine Vorschau.
    """
    if not text:
        return text or ""
    for muster, ersatz in _FEST:
        text = muster.sub(ersatz, text)
    for name in sorted(namensliste, key=len, reverse=True):
        if name.strip():
            text = re.sub(r"(?<!\w)" + re.escape(name.strip()) + r"(?:s|’s|'s)?(?!\w)", "[NAME]", text, flags=re.I)
    text = _ANREDE.sub(lambda m: f"{m.group(1)} [NAME]", text)

    def ersetze(m):
        w = m.group()
        if w in ("NAME", "LINK", "TELEFON"):
            return w
        if w.lower() in verfasser and len(w) >= 4:
            return "[NAME]"
        if w[0].isupper() and w.lower() in VORNAMEN:
            return "[NAME]"
        return w
    text = _TOKEN.sub(ersetze, text)
    # Nachname direkt hinter erkanntem Vornamen
    return re.sub(r"\[NAME\](\s+(?!Und|Der|Die|Das|Ist|Du|Sie|Er|Es|Ihr|Wir|Ich)[A-ZÄÖÜ][a-zäöüß]{2,})(?=[\s,.!?]|$)",
                  "[NAME]", text)


def namen(p) -> frozenset:
    return frozenset(r[0].lower() for r in p.alle(
        "SELECT DISTINCT verfasser FROM mem.klar WHERE length(verfasser)>=4 "
        "UNION SELECT DISTINCT kanal FROM mem.beitrag WHERE length(kanal)>=4"))


class Anonymisierer:
    def __init__(self, p):
        self.verfasser, self.liste = namen(p), p.hole("namensliste")

    def __call__(self, text):
        return anonymisiere(text, self.verfasser, self.liste)


# ---------- Begriffe für die Auswertung ----------
STOPP = set("""
aber alle allem allen aller alles als also am an ander andere anderen andern anders auch auf aus bei beim bin bis bist
bitte da dabei dafür dagegen daher damit danach dann dar daran darauf darf das dass dasselbe davon dazu dein deine deinem
deinen deiner dem den denen denn der deren des deshalb dessen dich die dies diese dieselbe diesem diesen dieser dieses dir
doch dort du durch eben ebenso ein eine einem einen einer eines einfach einig einige einmal er erst es etwas euch euer eure
für gab ganz gar geben gegen geht gibt gleich hab habe haben hat hatte hatten hätte hier hin hinter ich ihm ihn ihnen ihr
ihre ihrem ihren ihrer im immer in ins irgendwie ist ja jede jedem jeden jeder jedes jemand jetzt kann kannst kein keine
keinem keinen keiner können könnte lass lassen machen macht mal man manche mehr mein meine meinem meinen meiner mich mir mit
muss müssen nach nein nicht nichts noch nun nur ob oder ohne schon sehr sein seine seinem seinen seiner seit sich sie sind
so sogar solche solchen soll sollen sollte sondern sonst über um und uns unser unsere unter viel viele vom von vor war waren
warum was weil weiter welche welcher wenn wer werde werden wie wieder will wir wird wirst wo wollen worden wurde wurden zu
zum zur zwar zwischen echt halt eh ey na ach oh the and you to of is it that for on are this with be was not have
name link telefon mail
""".split())


def begriffe(text: str) -> list[str]:
    """Inhaltswörter (klein geschrieben), Hashtags und Emojis eines bereits anonymisierten Textes."""
    text = re.sub(r"\[(?:NAME|LINK|TELEFON|E-MAIL)\]", " ", text)
    aus = [w for w in re.findall(r"[^\W\d_][^\W_]*(?:-[^\W\d_]+)*", text.lower()) if len(w) > 2 and w not in STOPP]
    return aus + EMOJI.findall(text)


EMOJI = re.compile("[\U0001F000-\U0001FAFF\u2600-\u27BF\u2B00-\u2BFF]")
