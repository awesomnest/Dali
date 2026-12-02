# MONET setup status

DALI does not accept a MONET credential at the pinned MONET revision `a127ba4d47def1d58e4bb43ee2ea31267581ace9`. Its available bearer tokens are user sessions with broad finance access. The DALI admin connection panel reports all capabilities unavailable, and the price assessment endpoint returns unknown. No MONET network traffic, scheduled job, or historical price storage is enabled.

When MONET publishes a revocable scoped food service API, review its generated `/api/v1/openapi.json`, exercise a supported instance, and verify food-only projection, stable cursors and tombstones, offer pagination and coverage. Only then enable admin configuration and encrypted credentials under the endpoint policy and run live reconciliation/ledger tests. DALI's local catalogue, inventory and recipes operate independently.
