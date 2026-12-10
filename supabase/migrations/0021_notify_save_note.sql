-- Thông báo: thêm loại 'save_note'.
alter table public.community_notifications drop constraint if exists community_notifications_kind_check;
alter table public.community_notifications add constraint community_notifications_kind_check
  check (kind in ('react_post','comment_post','reply_comment','react_comment','save_note'));
