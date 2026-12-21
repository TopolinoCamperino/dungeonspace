-- Optional private index. Keep the SRD assignments and sheet references intact.
create table ds_private.campaign_indexes (
  campaign_id uuid primary key references public.campaigns on delete cascade,
  base_version text not null,
  index_version text not null check (index_version <> base_version)
);
alter table ds_private.campaign_indexes enable row level security;
revoke all on ds_private.campaign_indexes from public, anon, authenticated;

create or replace view ds_private.beta_entries as
select s.campaign_id,c.*
from ds_private.campaign_sources s
join ds_private.catalog c using(source,version,edition)
where c.edition=2024 and c.source in ('XPHB','XDMG','XMM') and not c.withdrawn
union all
select s.campaign_id,c.*
from ds_private.campaign_indexes i
join ds_private.campaign_sources s on s.campaign_id=i.campaign_id and s.version=i.base_version
join ds_private.catalog c on c.source=s.source and c.edition=s.edition and c.version=i.index_version
where c.edition=2024 and c.source in ('XPHB','XDMG','XMM') and not c.withdrawn
and exists (select from ds_private.catalog b where b.source=s.source
  and b.version=s.version and b.edition=s.edition and not b.withdrawn)
and not exists (select from ds_private.catalog b where b.source=s.source
  and b.version=s.version and b.edition=s.edition and b.entry=c.entry);
