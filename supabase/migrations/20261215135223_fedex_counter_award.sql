begin;

do $$
declare
  def text;
begin
  def := pg_get_functiondef('public.prepare_counter_award_quote(uuid,uuid,timestamp with time zone,text)'::regprocedure);
  if position('fedex_counter' in def) = 0 then
    def := replace(def, 'p_provider not in (''guo'', ''gig_counter'', ''dhl_counter'')',
      'p_provider not in (''guo'', ''gig_counter'', ''fedex_counter'', ''dhl_counter'')');
    if position('fedex_counter' in def) = 0 then
      raise exception 'Could not add FedEx as a supported counter quote provider';
    end if;
    execute def;
  end if;

  def := pg_get_functiondef('public.record_counter_award_handoff(uuid,text,uuid,text)'::regprocedure);
  if position('fedex_counter' in def) = 0 then
    def := replace(def, 'p_provider in (''gig_counter'', ''dhl_counter'')',
      'p_provider in (''gig_counter'', ''fedex_counter'', ''dhl_counter'')');
    def := replace(def, 'case when p_provider = ''gig_counter'' then ''https://giglogistics.com/'' else ''https://www.dhl.com/ng-en/home/tracking.html'' end',
      'case when p_provider = ''gig_counter'' then ''https://giglogistics.com/'' when p_provider = ''fedex_counter'' then ''https://www.fedex.com/fedextrack/'' else ''https://www.dhl.com/ng-en/home/tracking.html'' end');
    if position('fedex_counter' in def) = 0 or position('fedex.com/fedextrack' in def) = 0 then
      raise exception 'Could not add FedEx counter handoff tracking';
    end if;
    execute def;
  end if;
end;
$$;

notify pgrst, 'reload schema';
commit;
