-- Run with the front-end release to enable the existing likes and moderated comments.
-- The notebook itself lives in blog/five-days-ai-product-management.html.
-- This row supplies its stable ID and listing metadata. Existing engagement survives reruns.
insert into public.posts (title, slug, category, excerpt, content, created_at)
values (
  'Five days. A lot to think about.',
  'five-days-ai-product-management',
  'learning',
  'Five days at Plaksha with Prof. Anuj Kapoor, and the questions I kept asking about AI companions, learning, inclusion, forecasting and growth.',
  '<p><a href="/blog/five-days-ai-product-management.html">Read the interactive notebook</a>.</p>',
  '2026-12-01T12:00:00+05:30'
)
on conflict (slug) do nothing;
