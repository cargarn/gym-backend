# Agent and contributor instructions

Read the shared
[product requirements](https://github.com/cargarn/gym-app/blob/main/docs/PRODUCT_REQUIREMENTS.md)
before changing authentication, authorization, gym membership, plan ownership,
persistence, or subscription behavior. If both repositories are checked out
side by side, the local document is `../gym-app/docs/PRODUCT_REQUIREMENTS.md`.

Treat items marked **Open** as undecided. In particular, do not assume the
gym-oriented schema fully represents the product model. Keep `GYM_ADMIN`
gym-scoped, but do not assume its capabilities beyond the requirements.
Enforce roles and gym data boundaries in the backend; never rely on frontend
checks for authorization.

Consult this repository's [README](README.md) for setup, API, and database
instructions.
