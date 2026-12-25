"""Finished battles, kept in the friends table beside friendships and requests:

    battles#<user> / <time>-<random>   one copy per player, so both see the same result

A battle is worked out once and saved, so opening it again can't change who won.
"""

from __future__ import annotations

import gzip
import json
import secrets
from datetime import UTC, datetime
from typing import Any

# Not a possible Spotify id, so it can't be mistaken for someone.
BOT = "bot#joe"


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
                            "data": data,
                        },
                    }
                }
                for owner, other, side in owners
            ]
        )
        return battle_id

    def get(self, user_id: str, battle_id: str) -> dict[str, Any] | None:
        key = {"user_id": f"battles#{user_id}", "friend_id": battle_id}
        item = self.table.get_item(Key=key).get("Item")
        if not item:
            return None
        battle = json.loads(gzip.decompress(bytes(item["data"])))
        return {"id": battle_id, "opponent": item["opponent"], "you": item["you"], **battle}

    def of(self, user_id: str) -> list[dict[str, Any]]:
        """Every battle's result, newest first, without its rounds."""
        # shortcut: reads all of them each time; keep a running record once people have hundreds.
        items: list[dict[str, Any]] = []
        kwargs: dict[str, Any] = {}
        while True:
            page = self.table.query(
                KeyConditionExpression="user_id = :u",
                ExpressionAttributeValues={":u": f"battles#{user_id}"},
                ProjectionExpression="friend_id, opponent, you, winner, score",
                ScanIndexForward=False,
                **kwargs,
            )
            items += page["Items"]
            if "LastEvaluatedKey" not in page:
                break
            kwargs["ExclusiveStartKey"] = page["LastEvaluatedKey"]
        return [
            {
                "id": i["friend_id"],
                "opponent": i["opponent"],
                "you": i["you"],
                "winner": i["winner"],
                "score": {side: int(n) for side, n in i["score"].items()},
            }
            for i in items
        ]

    def remove(self, user_id: str, opponent: str | None = None) -> int:
        """Delete both copies of a user's battles: with one opponent, or all of them."""
        gone = [b for b in self.of(user_id) if opponent in (None, b["opponent"])]
        for b in gone:
            for owner in {user_id, b["opponent"]} - {BOT}:
                self.table.delete_item(Key={"user_id": f"battles#{owner}", "friend_id": b["id"]})
        return len(gone)
