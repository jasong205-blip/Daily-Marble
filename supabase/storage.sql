-- Public bucket for the nightly highlight video (TikTok drafts are made from its link). Run once.
insert into storage.buckets (id, name, public) values ('daily', 'daily', true) on conflict (id) do nothing;
