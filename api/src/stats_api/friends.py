"""Friendships, stored as one item per direction in the friends table.

`alice -> bob` and `bob -> alice` are written and deleted together in one transaction, so
"my friends" is a single Query on my own partition and a friendship is never one-sided.
See docs/plans/friends.md.
"""

from __future__ import annotations

import secrets
from dataclasses import dataclass
from datetime import UTC, datetime
from typing import Any

# Keeps the leaderboard to one BatchGetItem (100 keys) and the friends list short.
MAX_FRIENDS = 50
INVITE_TTL_S = 14 * 24 * 3600


# Friend codes: 8 characters from Crockford's base 32 (no I, L, O or U, so nothing reads as
# 1 or 0), shown as ABCD-2345. 32^8 is about a trillion codes. A code can be passed around,
# so adding by code sends a request the other person accepts; it never makes friends alone.
CODE_ALPHABET = "0123456789ABCDEFGHJKMNPQRSTVWXYZ"
CODE_LENGTH = 8
# Requests waiting on one person, so nobody's inbox can be flooded.
MAX_PENDING = 50


def new_code() -> str:
    return "".join(secrets.choice(CODE_ALPHABET) for _ in range(CODE_LENGTH))


def normalise_code(raw: str) -> str | None:
    """What someone typed, as a code: any case, spaces and dashes ignored, and the letters
    people mix up with digits (O, I, L) read as the digits. None if it can't be a code."""
    code = "".join(raw.upper().split()).replace("-", "")
    code = code.replace("O", "0").replace("I", "1").replace("L", "1")
    if len(code) != CODE_LENGTH or any(c not in CODE_ALPHABET for c in code):
        return None
    return code


def show_code(code: str) -> str:
    return f"{code[:4]}-{code[4:]}"


# Codes and requests live in the friends table beside the friendships, under partitions no
# user id can collide with (Spotify ids have no "#"), so `of(user)` never sees them:
#   code#<CODE>   / owner   -> who the code belongs to
#   codeof#<user> / code    -> the user's current code (a reset replaces it)
#   in#<to>       / <from>  -> a request waiting for <to>
#   out#<from>    / <to>    -> the same request, from the sender's side


class AlreadyFriends(Exception):
    pass


class AlreadyRequested(Exception):
    pass


class NoRequest(Exception):
    pass


class NotFriends(Exception):
    pass


@dataclass(frozen=True)
class Friendship:
    friend_id: str
    since: str


class FriendsTable:
    def __init__(self, table: Any) -> None:
        self.table = table

    def get(self, user_id: str, friend_id: str) -> Friendship | None:
        item = self.table.get_item(Key={"user_id": user_id, "friend_id": friend_id}).get("Item")
        return Friendship(item["friend_id"], item["since"]) if item else None

    def of(self, user_id: str) -> list[Friendship]:
        items, kwargs = [], {}
        while True:
            page = self.table.query(
                KeyConditionExpression="user_id = :u",
                ExpressionAttributeValues={":u": user_id},
                **kwargs,
            )
            items.extend(page["Items"])
            if "LastEvaluatedKey" not in page:
                return [Friendship(i["friend_id"], i["since"]) for i in items]
            kwargs["ExclusiveStartKey"] = page["LastEvaluatedKey"]

    def count(self, user_id: str) -> int:
        response = self.table.query(
            KeyConditionExpression="user_id = :u",
            ExpressionAttributeValues={":u": user_id},
            Select="COUNT",
        )
        return int(response["Count"])

    def add(self, a: str, b: str, now: datetime | None = None) -> str:
        """Both directions or neither. A double tap fails the condition on the second try."""
        since = (now or datetime.now(UTC)).isoformat(timespec="seconds")
        try:
            self.table.meta.client.transact_write_items(
                TransactItems=[
                    {
                        "Put": {
                            "TableName": self.table.name,
                            "Item": {"user_id": x, "friend_id": y, "since": since},
                            "ConditionExpression": "attribute_not_exists(friend_id)",
                        }
                    }
                    for x, y in ((a, b), (b, a))
                ]
            )
        except self.table.meta.client.exceptions.TransactionCanceledException as e:
            raise AlreadyFriends from e
        return since

    def remove(self, a: str, b: str) -> None:
        """Deletes both directions. Only `a`'s side must exist, so this also clears a
        half-friendship if one is ever left behind."""
        try:
            self.table.meta.client.transact_write_items(
                TransactItems=[
                    {
                        "Delete": {
                            "TableName": self.table.name,
                            "Key": {"user_id": a, "friend_id": b},
                            "ConditionExpression": "attribute_exists(friend_id)",
                        }
                    },
                    {
                        "Delete": {
                            "TableName": self.table.name,
                            "Key": {"user_id": b, "friend_id": a},
                        }
                    },
                ]
            )
        except self.table.meta.client.exceptions.TransactionCanceledException as e:
            raise NotFriends from e

    def remove_all(self, user_id: str) -> int:
        """Every friendship of a user, both directions, and their code and requests: for
        DELETE /me."""
        friends = self.of(user_id)
        for f in friends:
            self.table.delete_item(Key={"user_id": f.friend_id, "friend_id": user_id})
            self.table.delete_item(Key={"user_id": user_id, "friend_id": f.friend_id})
        for sender, _ in self.requests_in(user_id):
            self.drop_request(sender, user_id)
        for to, _ in self.requests_out(user_id):
            self.drop_request(user_id, to)
        current = self._current_code(user_id)
        if current:
            self.table.delete_item(Key={"user_id": f"code#{current}", "friend_id": "owner"})
            self.table.delete_item(Key={"user_id": f"codeof#{user_id}", "friend_id": "code"})
        return len(friends)

    # Friend codes.

    def _current_code(self, user_id: str) -> str | None:
        item = self.table.get_item(Key={"user_id": f"codeof#{user_id}", "friend_id": "code"})
        return item.get("Item", {}).get("code")

    def code_of(self, user_id: str, reset: bool = False) -> str:
        """The user's code, made on first use. A reset gives a new one and the old one stops
        working at once."""
        current = self._current_code(user_id)
        if current and not reset:
            return current
        client = self.table.meta.client
        for _ in range(5):
            code = new_code()
            items: list[dict[str, Any]] = [
                {
                    "Put": {
                        "TableName": self.table.name,
                        "Item": {"user_id": f"code#{code}", "friend_id": "owner", "owner": user_id},
                        "ConditionExpression": "attribute_not_exists(user_id)",
                    }
                },
                {
                    "Put": {
                        "TableName": self.table.name,
                        "Item": {"user_id": f"codeof#{user_id}", "friend_id": "code", "code": code},
                    }
                },
            ]
            if current:
                items.append(
                    {
                        "Delete": {
                            "TableName": self.table.name,
                            "Key": {"user_id": f"code#{current}", "friend_id": "owner"},
                        }
                    }
                )
            try:
                client.transact_write_items(TransactItems=items)
                return code
            except client.exceptions.TransactionCanceledException:
                continue  # Taken (about one in a trillion): draw another.
        raise RuntimeError("couldn't find a free friend code")

    def code_owner(self, code: str) -> str | None:
        """Whose code this is. Only a user's current code counts, so a code left behind by a
        reset, or by two first requests at once, finds nobody."""
        item = self.table.get_item(Key={"user_id": f"code#{code}", "friend_id": "owner"})
        owner = item.get("Item", {}).get("owner")
        return owner if owner and self._current_code(owner) == code else None

    # Requests.

    def _pending(self, partition: str) -> list[tuple[str, str]]:
        items, kwargs = [], {}
        while True:
            page = self.table.query(
                KeyConditionExpression="user_id = :u",
                ExpressionAttributeValues={":u": partition},
                **kwargs,
            )
            items.extend(page["Items"])
            if "LastEvaluatedKey" not in page:
                return [(i["friend_id"], i["sent"]) for i in items]
            kwargs["ExclusiveStartKey"] = page["LastEvaluatedKey"]

    def requests_in(self, user_id: str) -> list[tuple[str, str]]:
        """(sender, sent at) for each request waiting for the user."""
        return self._pending(f"in#{user_id}")

    def requests_out(self, user_id: str) -> list[tuple[str, str]]:
        """(recipient, sent at) for each request the user has sent."""
        return self._pending(f"out#{user_id}")

    def has_request(self, sender: str, to: str) -> bool:
        item = self.table.get_item(Key={"user_id": f"in#{to}", "friend_id": sender})
        return "Item" in item

    def request(self, sender: str, to: str, now: datetime | None = None) -> str:
        """Both sides of a request, or neither."""
        sent = (now or datetime.now(UTC)).isoformat(timespec="seconds")
        client = self.table.meta.client
        try:
            client.transact_write_items(
                TransactItems=[
                    {
                        "Put": {
                            "TableName": self.table.name,
                            "Item": {"user_id": f"in#{to}", "friend_id": sender, "sent": sent},
                            "ConditionExpression": "attribute_not_exists(friend_id)",
                        }
                    },
                    {
                        "Put": {
                            "TableName": self.table.name,
                            "Item": {"user_id": f"out#{sender}", "friend_id": to, "sent": sent},
                        }
                    },
                ]
            )
        except client.exceptions.TransactionCanceledException as e:
            raise AlreadyRequested from e
        return sent

    def drop_request(self, sender: str, to: str) -> bool:
        """Decline or cancel: removes both sides. False if there was no such request."""
        client = self.table.meta.client
        try:
            client.transact_write_items(
                TransactItems=[
                    {
                        "Delete": {
                            "TableName": self.table.name,
                            "Key": {"user_id": f"in#{to}", "friend_id": sender},
                            "ConditionExpression": "attribute_exists(friend_id)",
                        }
                    },
                    {
                        "Delete": {
                            "TableName": self.table.name,
                            "Key": {"user_id": f"out#{sender}", "friend_id": to},
                        }
                    },
                ]
            )
        except client.exceptions.TransactionCanceledException:
            return False
        return True

    def accept(self, sender: str, to: str, now: datetime | None = None) -> str:
        """The request goes and the friendship appears in one transaction, so a double tap
        can't make friends twice or leave a request behind."""
        since = (now or datetime.now(UTC)).isoformat(timespec="seconds")
        client = self.table.meta.client
        try:
            client.transact_write_items(
                TransactItems=[
                    {
                        "Delete": {
                            "TableName": self.table.name,
                            "Key": {"user_id": f"in#{to}", "friend_id": sender},
                            "ConditionExpression": "attribute_exists(friend_id)",
                        }
                    },
                    {
                        "Delete": {
                            "TableName": self.table.name,
                            "Key": {"user_id": f"out#{sender}", "friend_id": to},
                        }
                    },
                    *(
                        {
                            "Put": {
                                "TableName": self.table.name,
                                "Item": {"user_id": x, "friend_id": y, "since": since},
                                "ConditionExpression": "attribute_not_exists(friend_id)",
                            }
                        }
                        for x, y in ((sender, to), (to, sender))
                    ),
                ]
            )
        except client.exceptions.TransactionCanceledException as e:
            raise NoRequest from e
        return since


# Comparing tastes. Lists are `top_artists` documents: rows with `name`, `hours`, and the
# catalogue's `image` and `url` once the stats job has looked them up.

SHOWN = 10


def name_key(name: str) -> str:
    """Case and spacing don't make two artists different (as in stats_jobs.concerts)."""
    return " ".join(name.casefold().split())


def public_row(row: dict[str, Any]) -> dict[str, Any]:
    """The parts of a top-list row a friend may see: what it is, not how much was played."""
    return {
        "name": row.get("name"),
        "artist_name": row.get("artist_name"),
        "image": row.get("image"),
        "url": row.get("url"),
    }


def _shares(rows: list[dict[str, Any]]) -> dict[str, float]:
    hours: dict[str, float] = {}
    for row in rows:
        key = name_key(row.get("name") or "")
        if key:
            hours[key] = hours.get(key, 0.0) + float(row.get("hours") or 0)
    total = sum(hours.values())
    return {k: h / total for k, h in hours.items()} if total else {}


def taste_match(mine: list[dict[str, Any]], theirs: list[dict[str, Any]]) -> int | None:
    """Weighted Jaccard of the two lists, 0-100: each artist counts by its share of the
    user's listening, so sharing your number one matters more than sharing your 90th.
    None when either side has nothing to compare yet."""
    a, b = _shares(mine), _shares(theirs)
    if not a or not b:
        return None
    keys = a.keys() | b.keys()
    overlap = sum(min(a.get(k, 0.0), b.get(k, 0.0)) for k in keys)
    union = sum(max(a.get(k, 0.0), b.get(k, 0.0)) for k in keys)
    return round(100 * overlap / union)


def both_love(
    mine: list[dict[str, Any]], theirs: list[dict[str, Any]], limit: int = SHOWN
) -> list[dict[str, Any]]:
    """Artists in both lists, best first: ordered by the worse of the two ranks, so an artist
    you both rank highly beats one that's your number one and their 90th."""
    yours = {name_key(r["name"]): (rank, r) for rank, r in enumerate(mine, 1) if r.get("name")}
    shared = []
    for their_rank, row in enumerate(theirs, 1):
        found = yours.pop(name_key(row.get("name") or ""), None)
        if found:
            your_rank, my_row = found
            pictured = row if row.get("image") else my_row
            shared.append(
                {**public_row(pictured), "your_rank": your_rank, "their_rank": their_rank}
            )
    # Ties go to your own favourite: it's your screen.
    shared.sort(key=lambda r: (max(r["your_rank"], r["their_rank"]), r["your_rank"]))
    return shared[:limit]


def new_to_you(
    theirs: list[dict[str, Any]], known: list[dict[str, Any]], limit: int = SHOWN
) -> list[dict[str, Any]]:
    """Their top artists, in their order, that aren't in any of your lists."""
    seen = {name_key(r.get("name") or "") for r in known}
    picks = [public_row(r) for r in theirs if name_key(r.get("name") or "") not in seen]
    return picks[:limit]
