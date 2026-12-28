"""Which application status changes are allowed.

    applied -> shortlisted -> interview -> offer
       \\            \\             \\
        +-------------+-------------+--> rejected

Offer and rejected are final. Anything else (offer back to applied, skipping from applied
straight to offer, or "changing" to the same status) is refused.
"""

from app.models import ApplicationStatus as S

ALLOWED_TRANSITIONS: dict[S, frozenset[S]] = {
    S.APPLIED: frozenset({S.SHORTLISTED, S.REJECTED}),
    S.SHORTLISTED: frozenset({S.INTERVIEW, S.REJECTED}),
    S.INTERVIEW: frozenset({S.OFFER, S.REJECTED}),
    S.OFFER: frozenset(),
    S.REJECTED: frozenset(),
}


def can_move(current: S, new: S) -> bool:
    return new in ALLOWED_TRANSITIONS[current]


def allowed_next(current: S) -> list[str]:
    order = list(S)
    return sorted((s.value for s in ALLOWED_TRANSITIONS[current]), key=lambda v: order.index(S(v)))
