-- E-0046 (نظافة ساحة) is a cleaner, not a production worker. Runs after the 'cleaner'
-- kind exists: a new enum value cannot be used in the transaction that adds it.
update people set kind = 'cleaner', role_code = 'CLN-6-WRK'
where code = 'E-0046' and kind = 'employee';
