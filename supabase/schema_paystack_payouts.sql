-- Automatic prize payouts through Paystack. Run once in the Supabase SQL Editor, after schema_special_edition.sql.
--
-- Claim states:
--   pending     waiting for you (a tie, a prize above the automatic limit, or Paystack could not be used). Pay by hand.
--   processing  sent to Paystack, waiting for it to confirm. Do NOT also pay it by hand.
--   paid        sent.
--   failed      Paystack says the transfer failed or was reversed. Look at payout_note, then pay by hand if you want.
--   rejected    not valid.

alter table prize_claims add column if not exists bank_code text not null default '';
alter table prize_claims add column if not exists transfer_code text not null default '';
-- What the automatic payment did, in plain words, for you to read.
alter table prize_claims add column if not exists payout_note text not null default '';

alter table prize_claims drop constraint if exists prize_claims_status_check;
alter table prize_claims add constraint prize_claims_status_check
  check (status in ('pending', 'processing', 'paid', 'failed', 'rejected'));

-- ---- Seeing claims, with what the automatic payment did ----
--   select c.created_at, e.title, c.nickname, c.amount, c.bank_name, c.account_number, c.account_name,
--          c.status, c.payout_note, c.note, c.id
--     from prize_claims c join special_editions e on e.id = c.edition_id order by c.created_at desc;
