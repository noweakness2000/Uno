# Deploying

Deploys use canary-then-swap: the new build runs alongside the live one and is
checked first, then it replaces the live one. The previous build is kept for
rollback.

Deploy only after CI has passed on the commit.

The full runbook lives on the deploy host. This repository is public, so keep
host details and secrets out of it.
