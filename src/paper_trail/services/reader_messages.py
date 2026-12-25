"""readers send a source, or say what is wrong. a small puzzle for their browser keeps bots away:
ALTCHA, on this server alone, without cookies or an outside service"""

from __future__ import annotations

import time
from datetime import UTC, datetime

import altcha

from ..domain.models import ReaderMessage
from ..repositories.policy import PolicyRepository
from ..repositories.reader_messages import ChallengeUsed, ReaderMessageRepository
from .workspace_service import commitments_of_promises, display_title

# about a second of work for a phone, and some minutes to do it in
ALGORITHM, COST = "PBKDF2/SHA-256", 5_000
VALID_SECONDS = 600


class ChallengeFailed(Exception):
    """not solved, not ours, or too old"""


class ReaderMessageService:
    def __init__(self, messages: ReaderMessageRepository, policy: PolicyRepository, secret: str):
        self._messages = messages
        self._policy = policy
        self._secret = secret

    @property
    def open(self) -> bool:
        """whether readers can send anything: only with a secret to sign the challenges with"""
        return bool(self._secret)

    def challenge(self) -> dict:
        return altcha.create_challenge(ALGORITHM, COST, hmac_secret=self._secret,
                                       expires_at=int(time.time()) + VALID_SECONDS).to_dict()

    def send(self, promise_id: int, message: ReaderMessage, solved: str) -> bool:
        """keep it for the reviewers. False = no such promise"""
        if not altcha.verify_solution(solved, self._secret).verified:
            raise ChallengeFailed
        challenge = altcha.Payload.from_base64(solved).challenge
        # sent again and again, one solved challenge costs a single lookup
        if self._messages.is_used(str(challenge.signature)):
            raise ChallengeUsed
        commitments = self._promises().get(promise_id)
        if not commitments:
            return False
        self._messages.add(message, commitments, str(challenge.signature),
                           datetime.fromtimestamp(int(challenge.parameters.expires_at or 0), UTC))
        return True

    def waiting(self) -> list[tuple[ReaderMessage, int | None, str]]:
        """the newest first, each with its promise's id and title"""
        promise_of = {c: promise for promise, ids in self._promises().items() for c in ids}
        titles = {c.id: display_title(c.title) for c in self._policy.commitments()}
        return [(m, promise_of.get(m.commitment_id), titles.get(m.commitment_id, ""))
                for m in self._messages.all()]

    def delete(self, message_id: int) -> bool:
        return self._messages.delete(message_id)

    def _promises(self) -> dict[int, list[int]]:
        return commitments_of_promises(self._policy.candidates(), self._policy.commitments())
