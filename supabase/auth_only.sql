-- Supabase プロジェクト「有休管理」(xgnbjbbeypdyqmjgpztq) 用
-- 対象: records（有休管理）, furusato_items / furusato_settings（ふるさと納税）
-- ログインした人だけが読み書きできるようにする。
-- ※ 先に Authentication でアカウントを作り、新規登録をオフにしてから実行すること。

-- 既存のポリシー（「誰でも可」など）をすべて削除
do $$
declare p record;
begin
  for p in
    select policyname, tablename from pg_policies
    where schemaname = 'public'
      and tablename in ('records', 'furusato_items', 'furusato_settings')
  loop
    execute format('drop policy %I on public.%I', p.policyname, p.tablename);
  end loop;
end $$;

-- RLS を有効化
alter table public.records enable row level security;
alter table public.furusato_items enable row level security;
alter table public.furusato_settings enable row level security;

-- ログインしている人だけ許可
create policy "logged_in_only" on public.records
  for all to authenticated
  using ((select auth.uid()) is not null)
  with check ((select auth.uid()) is not null);

create policy "logged_in_only" on public.furusato_items
  for all to authenticated
  using ((select auth.uid()) is not null)
  with check ((select auth.uid()) is not null);

create policy "logged_in_only" on public.furusato_settings
  for all to authenticated
  using ((select auth.uid()) is not null)
  with check ((select auth.uid()) is not null);
