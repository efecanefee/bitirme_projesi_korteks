from app.config import get_settings
from app.integrations.baglayici import Baglayici
from app.integrations.sentetik import SentetikObs, SentetikPsg, SentetikPusula
from app.models.enums import KaynakSistem

_SENTETIK = {KaynakSistem.OBS: SentetikObs, KaynakSistem.PUSULA: SentetikPusula,
             KaynakSistem.PSG: SentetikPsg}  # fmt: skip


def baglayici_al(sistem: KaynakSistem) -> Baglayici:
    """Ayarlara göre sistemin bağlayıcısı. Gerçek erişim gelince burada seçilir (BAGLAYICI_TURU)."""
    ayar = get_settings()
    if ayar.baglayici_turu == "sentetik":
        return _SENTETIK[sistem](hata_orani=ayar.sentetik_hata_orani)
    raise ValueError(f"Bilinmeyen bağlayıcı türü: {ayar.baglayici_turu}")
