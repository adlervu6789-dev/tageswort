-- Cho người học tự xoá lịch sử trả lời câu hỏi AI phần Từ vựng của chính mình (nút "Xoá dữ liệu từ vựng" trong Cài đặt).
-- Chỉ thêm quyền, không xoá gì. Lịch sử phần ngữ pháp, động từ, lỗi, nói vẫn không xoá được.
create policy "aia_own_delete_vocab" on public.ai_answers for delete to authenticated
  using (user_id = (select auth.uid()) and area = 'vocab');
