-- ADR-279 #6 (K-1505): the rule-based coach's answers without a subscription are counted against their own daily limit
-- (coach_free_answers_per_day). A count, no content, as the other uses.
alter table subscription.daily_use drop constraint daily_use_use_check;
alter table subscription.daily_use add constraint daily_use_use_check check (use in ('COACH_MESSAGE', 'PHOTO_ANALYSIS', 'COACH_FREE_ANSWER'));
