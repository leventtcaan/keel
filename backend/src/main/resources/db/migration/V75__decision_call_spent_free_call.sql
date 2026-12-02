-- Whether the call counts now in the account's spent free calls (ADR-091 Ek 8). Written with every call from this version on;
-- null for a call kept before it, or by the previous image after a rollback: NotYetRefund reads those NO_DECISION_YET calls at
-- start, gives back the free call one of them spent, and sets it false, so a call is given back once. Added without dropping: the
-- previous image runs on it unchanged.
alter table decision.weekly_call
    add column spent_free_call boolean;

create index weekly_call_spend_unread_idx on decision.weekly_call (account_id) where spent_free_call is null;
