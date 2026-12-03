-- Thêm ✈️ vào bộ cảm xúc Cộng đồng (9 emoji). Thay ràng buộc kiểm tra emoji ở bài và bình luận.
alter table public.community_likes drop constraint if exists community_likes_emoji_check;
alter table public.community_likes add constraint community_likes_emoji_check
  check (emoji in ('😍','🤣','😂','👌','👍','🤝','✈️','🇩🇪','🇻🇳'));
alter table public.community_comment_reactions drop constraint if exists community_comment_reactions_emoji_check;
alter table public.community_comment_reactions add constraint community_comment_reactions_emoji_check
  check (emoji in ('😍','🤣','😂','👌','👍','🤝','✈️','🇩🇪','🇻🇳'));
