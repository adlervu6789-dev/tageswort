-- "Xoá lịch sử học từ" trong Cài đặt cũng phải bỏ được kết quả phản xạ và quả của chính mình.
create policy "own_reflex_clear" on public.reflex_answers for delete to authenticated using (user_id = (select auth.uid()));
create policy "own_fruits_clear" on public.fruits for delete to authenticated using (user_id = (select auth.uid()));
grant delete on public.reflex_answers, public.fruits to authenticated;
