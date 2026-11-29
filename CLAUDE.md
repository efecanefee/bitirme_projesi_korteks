# Korteks — Claude Code proje kuralları

- Commit mesajlarına `Co-Authored-By: Claude …` ve `Claude-Session: …` satırları **eklenmez**.
- PR açıklamalarına "Generated with Claude Code" satırı ya da oturum bağlantısı **eklenmez**;
  bir araç eklerse PR açıldıktan sonra açıklamadan silinir.
- Commit'in yazarı ve işleyeni, çalışan ekip üyesinin kendisidir (ör. Efecan:
  `Efecan Efe <147810124+efecanefee@users.noreply.github.com>`). Claude adına commit atılmaz.
- Yanıtlar ve commit/PR metinleri Türkçe yazılır.

Bu kurallar `.claude/settings.json` ile de zorlanır (`attribution` boş, `sessionUrl: false`).
