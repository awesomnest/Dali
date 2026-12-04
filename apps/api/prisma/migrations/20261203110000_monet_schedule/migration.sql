CREATE TABLE monet_schedule (
 id boolean PRIMARY KEY DEFAULT true CHECK (id),
 enabled boolean NOT NULL DEFAULT false,
 interval_minutes integer NOT NULL DEFAULT 60 CHECK (interval_minutes BETWEEN 15 AND 1440),
 actor_id uuid REFERENCES users(id),
 next_run timestamptz NOT NULL DEFAULT now(),
 revision integer NOT NULL DEFAULT 0,
 CHECK (NOT enabled OR actor_id IS NOT NULL)
);
INSERT INTO monet_schedule(id) VALUES (true);
