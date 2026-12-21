-- Daily Marble, Dec 21 drop: 16 new marbles (the "pinks" set). Additive and safe to run twice.
-- Bought ones carry their coin cost; earned ones have cost and myst null, like every other achievement marble.
-- The client only shows these with ?cos=1 until the drop is approved, so running this early changes nothing players can see.
insert into public.items(id,kind,cost,myst,season) values
-- bought
('rosegold','m',500,null,null),
('holopearl','m',500,null,null),
('glitter','m',300,null,null),
('unicorn','m',300,null,null),
('peony','m',300,null,null),
('forged','m',300,null,null),
('strawmilk','m',200,null,null),
-- earned (hard achievements, checked on the device like the others)
('sakura','m',null,null,null),
('lavender','m',null,null,null),
('rosequartz','m',null,null,null),
('heartconf','m',null,null,null),
('butterfly','m',null,null,null),
('satinbow','m',null,null,null),
('orchidm','m',null,null,null),
('stealth','m',null,null,null),
('oilslick','m',null,null,null)
on conflict (id) do nothing;
