"""Finished battles, kept in the friends table beside friendships and requests:

    battles#<user> / <time>-<random>      one copy per player, so both see the same rounds
    battles#<user> / <time>-<random>#<a|b>  that side's guesses, once they've played

The rounds are worked out once and saved, so opening it again can't change them.
"""

from __future__ import annotations

import gzip
import json
import math
import secrets
from datetime import UTC, datetime
from typing import Any

# Not a possible Spotify id, so it can't be mistaken for someone.
BOT = "bot#joe"
# The share of the points to get to beat him: 7 of 11. Tossing a coin gets about 5.
BEATS_BOT = 0.6


class BattlesTable:
    def __init__(self, table: Any) -> None:
        self.table = table

    def add(self, user_id: str, opponent: str, battle: dict[str, Any]) -> str:
        """Save it for both players (only yours against the bot). `user_id` is side "a"."""
        battle_id = f"{datetime.now(UTC):%Y%m%dT%H%M%S}-{secrets.token_hex(4)}"
        # Compressed because the table's free capacity is small and a battle is a few KB.
        data = gzip.compress(json.dumps(battle, ensure_ascii=False).encode())
        owners = [(user_id, opponent, "a")]
        if opponent != BOT:
            owners.append((opponent, user_id, "b"))
        self.table.meta.client.transact_write_items(
            TransactItems=[
                {
                    "Put": {
                        "TableName": self.table.name,
                        "Item": {
                            "user_id": f"battles#{owner}",
                            "friend_id": battle_id,
                            "opponent": other,
                            "you": side,
                            "winner": battle["winner"],
                            "score": battle["score"],
                            "points": sum(r.get("points", 1) for r in battle["rounds"]),
                            "data": data,
                        },
                    }
                }
                for owner, other, side in owners
            ]
        )
        return battle_id

    def get(self, user_id: str, battle_id: str) -> dict[str, Any] | None:
        items = self._query(user_id, battle_id)
        # The query matches the start of an id, so check it's the whole one.
        found = next((b for b in _listed(items) if b["id"] == battle_id), None)
        if not found:
            return None
        data = next(i["data"] for i in items if i["friend_id"] == battle_id)
        return {**json.loads(gzip.decompress(bytes(data))), **found}

    def guess(self, user_id: str, battle: dict[str, Any], guesses: list[str | None]) -> bool:
        """Save who `user_id` thought won each round, and their points, for both players. False
        if they already have: the first go is the one that counts."""
        you, opponent = battle["you"], battle["opponent"]
        right = sum(
            r.get("points", 1)
            for g, r in zip(guesses, battle["rounds"], strict=True)
            if g == r["winner"]
        )
        # Their own items, not part of the battle's, so two people finishing at once can't
        # overwrite each other.
        item = {"friend_id": f"{battle['id']}#{you}", "guesses": guesses, "right": right}
        try:
            self.table.meta.client.transact_write_items(
                TransactItems=[
                    {
                        "Put": {
                            "TableName": self.table.name,
                            "Item": {"user_id": f"battles#{owner}", **item},
                            "ConditionExpression": "attribute_not_exists(user_id)",
                        }
                    }
                    for owner in (user_id, opponent)
                    if owner != BOT
                ]
            )
        except self.table.meta.client.exceptions.TransactionCanceledException as e:
            if any(
                r["Code"] == "ConditionalCheckFailed" for r in e.response["CancellationReasons"]
            ):
                return False
            raise
        return True

    def of(self, user_id: str) -> list[dict[str, Any]]:
        """Every battle's result, newest first, without its rounds."""
        # shortcut: reads all of them each time; keep a running record once people have hundreds.
        return _listed(self._query(user_id))

    def _query(self, user_id: str, battle_id: str = "") -> list[dict[str, Any]]:
        """One battle and its guesses, or all of them (without the rounds, to save reading)."""
        items: list[dict[str, Any]] = []
        kwargs: dict[str, Any] = {}
        if not battle_id:
            kwargs["ProjectionExpression"] = "friend_id, opponent, you, winner, score, #p, #r"
            kwargs["ExpressionAttributeNames"] = {"#p": "points", "#r": "right"}
        while True:
            page = self.table.query(
                KeyConditionExpression="user_id = :u"
                + (" AND begins_with(friend_id, :b)" if battle_id else ""),
                ExpressionAttributeValues={
                    ":u": f"battles#{user_id}",
                    **({":b": battle_id} if battle_id else {}),
                },
                ScanIndexForward=False,
                **kwargs,
            )
            items += page["Items"]
            if "LastEvaluatedKey" not in page:
                return items
            kwargs["ExclusiveStartKey"] = page["LastEvaluatedKey"]

    def remove(self, user_id: str, opponent: str | None = None) -> int:
        """Delete both copies of a user's battles: with one opponent, or all of them."""
        gone = [b for b in self.of(user_id) if opponent in (None, b["opponent"])]
        for b in gone:
            for owner in {user_id, b["opponent"]} - {BOT}:
                for key in (b["id"], f"{b['id']}#a", f"{b['id']}#b"):
                    self.table.delete_item(Key={"user_id": f"battles#{owner}", "friend_id": key})
        return len(gone)


def _listed(items: list[dict[str, Any]]) -> list[dict[str, Any]]:
    """Battles with how it went, from their items and the guesses beside them."""
    right = {i["friend_id"]: int(i["right"]) for i in items if "right" in i}
    found = []
    for i in items:
        if "right" in i:
            continue
        battle_id, you = i["friend_id"], i["you"]
        score = {side: int(n) for side, n in i["score"].items()}
        mine = right.get(f"{battle_id}#{you}")
        theirs = right.get(f"{battle_id}#{'b' if you == 'a' else 'a'}")
        is_bot = i["opponent"] == BOT
        length = sum(score.values())
        # Battles from before double points have one for each round.
        points = int(i.get("points", length))
        target = math.ceil(points * BEATS_BOT) if is_bot else None
        found.append(
            {
                "id": battle_id,
                "opponent": i["opponent"],
                "you": you,
                "winner": i["winner"],
                "score": score,
                "length": length,
                "points": points,
                "you_guessed": mine,
                "they_guessed": theirs,
                "target": target,
                "outcome": outcome(mine, theirs, target),
            }
        )
    return found


def outcome(mine: int | None, theirs: int | None, target: int | None) -> str:
    """Most points wins. The bot can't guess, so beating him means reaching `target`."""
    if mine is None:
        return "your_turn"
    if target is not None:
        return "won" if mine >= target else "lost"
    if theirs is None:
        return "waiting"
    return "drawn" if mine == theirs else "won" if mine > theirs else "lost"
