# Korteks — Claude Code proje kuralları

- **Claude Code GitHub'da PR, issue veya yorum açmaz ve hiçbir GitHub işlemini kendi adına yapmaz;
  yalnızca dal push'lar, PR'ı ekip üyesi açar.** Claude uygulaması üzerinden açılan PR'lar GitHub'da
  kalıcı olarak "with Claude" etiketi taşır ve silinemez.
- Claude hiçbir commit'te yazar, işleyen ya da ortak yazar olarak yer almaz; contributor listesinde görünmez.
- Commit mesajlarına `Co-Authored-By: Claude …` ve `Claude-Session: …` satırları **eklenmez**.
- PR açıklamalarına "Generated with Claude Code" satırı ya da oturum bağlantısı **eklenmez**.
- Commit'in yazarı ve işleyeni, çalışan ekip üyesinin kendisidir. Commit atmadan önce
  `git config user.name` ve `git config user.email` kontrol edilir; ekip üyesi değilse commit atılmaz.
- Yanıtlar ve commit/PR metinleri Türkçe yazılır.

Bu kurallar `.claude/settings.json` ile de zorlanır (`attribution` boş, `sessionUrl: false`).
