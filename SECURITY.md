# Security policy

DALI is currently specification-only; no supported application release exists yet. Once released, support policy must be documented with each release. Report vulnerabilities privately through GitHub Security Advisories if enabled, or contact the maintainer privately; never publish secrets or exploitable details in an issue.

Design requirements: local data ownership, optional integrations, least privilege DB roles, secure sessions, encrypted credentials/backups, append-only audit records, restrictive outbound access, strict role checks, no telemetry by default. See [privacy architecture](docs/architecture/PRIVACY.md). Test security at every milestone.
