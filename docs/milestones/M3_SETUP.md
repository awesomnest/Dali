# MONET connection setup

MONET's food service is disabled by default. On MONET, apply its migrations, enable `DALI_FOOD_SERVICE_ENABLED`, explicitly approve food categories, and issue a dedicated `food.read` service credential using its administrator API. The single scope grants all food capabilities. MONET returns the credential once.

In DALI, an administrator enables MONET consent, enters the MONET origin and credential in the connection panel, and tests the connection. HTTPS is required except for an explicitly approved local HTTP endpoint. Never use a user token. Configuration is encrypted in DALI. The sync controls process up to 100 catalogue or purchase pages per run. Catalogue mappings require explicit confirmation; purchases are sent to review. Price and offer queries read on demand. No local price history is maintained.

This implementation remains in progress: automated scheduling and cursor rebootstrap are not yet available. Do not point an existing cursor at a different MONET instance. Live MONET/OpenAPI and cross-process disconnect tests remain outstanding.
