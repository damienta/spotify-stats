"""Wikipedia's thousands of genres, sorted into a few everyone knows, for battles."""

from __future__ import annotations

import re

# First match wins, so the order matters: "jazz rap" is hip-hop, "alternative r&b" is R&B. The
# names have to read well in "More hip-hop?".
BROAD = [
    ("hip-hop", r"hip hop|\brapp?(?:ing)?\b(?! (?:rock|metal))|grime|\bdrill\b|\btrap\b|phonk"),
    ("K-pop and J-pop", r"\b[kj] (?:pop|rock)|korean|japanese|city pop"),
    ("Latin music", r"latin|reggaeton|flamenco|salsa|bachata|urbano|bossa nova|samba|m[úu]sica|"
                    r"brazil|cumbia|corrido|mexican|tropicália|merengue|mariachi"),
    ("Afrobeats", r"afro|amapiano|highlife|gqom|azonto"),
    ("reggae and dancehall", r"reggae|dancehall|\bska\b|\bdub\b|lovers rock|\bsoca\b"),
    ("R&B and soul", r"r&b|rhythm and blues|soul|gospel|motown|new jack swing|quiet storm"),
    ("indie", r"indie|alternative|shoegaz|post punk|dream pop|lo fi|britpop|new wave"),
    ("metal and punk", r"metal|punk|hardcore|\bemo\b|screamo"),
    ("folk and country", r"folk|country|americana|bluegrass|singer songwriter|celtic"),
    ("rock", r"\brock\b|psychedel|grunge"),
    ("R&B and soul", r"funk|disco"),
    ("pop", r"pop\b|\bpop"),
    ("electronic music", r"electro|house|techno|trance|drum and bass|jungle|dubstep|garage|"
                         r"\bedm\b|dance|ambient|downtempo|trip hop|breakbeat|\bidm\b|synth|bass"),
    ("jazz and blues", r"jazz|blues|swing|bebop|big band"),
    ("classical and film music", r"classical|opera|soundtrack|film score|orchestra|musical|choral"),
]  # fmt: skip
PATTERNS = [(name, re.compile(pattern)) for name, pattern in BROAD]
# Pages list the main ones first; by the sixth, everyone has made a house track.
MAIN = 3


def broad_genres(genres: list[str]) -> list[str]:
    """The broad genres of an artist's main ones: ["pop rap", "hip hop"] is just hip-hop."""
    found = (
        next((name for name, pattern in PATTERNS if pattern.search(g)), None) for g in genres[:MAIN]
    )
    return list(dict.fromkeys(name for name in found if name))
