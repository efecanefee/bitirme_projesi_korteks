import { useNavigate } from 'react-router';
import { Avatar, Box, Button, Link, Stack, Typography } from '@mui/material';
import { SayfaTuruDugmesi } from '@/features/tour/SayfaTuruDugmesi';
import { Building2, Clock, Mail, MapPin, MessageSquare, UserCheck } from 'lucide-react';
import { useProfil } from '@/api/queries';
import { SectionCard } from '@/components/SectionCard';
import { SourceTag } from '@/components/SourceTag';
import { CardSkeleton, EmptyState, ErrorState } from '@/components/states';
import { basHarfler } from '@/lib/format';

function Satir({ simge, etiket, children }: { simge: React.ReactNode; etiket: string; children: React.ReactNode }) {
  return (
    <Box sx={{ display: 'flex', gap: 1.5, py: 1.25, borderTop: 1, borderColor: 'divider', '&:first-of-type': { borderTop: 0 } }}>
      <Box sx={{ color: 'text.secondary', mt: 0.25 }}>{simge}</Box>
      <Box sx={{ minWidth: 0 }}>
        <Typography variant="body2" color="text.secondary">
          {etiket}
        </Typography>
        <Typography sx={{ fontWeight: 500, overflowWrap: 'anywhere' }}>{children}</Typography>
      </Box>
    </Box>
  );
}

/** Profil ve danışman (OBS): bölüm, sınıf ve danışman bilgileri; veri /profil uç noktasından. */
export function ProfileAdvisorPage() {
  const navigate = useNavigate();
  const { data, isPending, isError, error, refetch } = useProfil();

  return (
    <Box sx={{ maxWidth: 1100, mx: 'auto' }}>
      <Stack direction={{ xs: 'column', sm: 'row' }} sx={{ justifyContent: 'space-between', alignItems: { sm: 'flex-end' }, gap: 2, mb: 3 }}>
        <Box>
          <Stack direction="row" spacing={1.5} sx={{ alignItems: 'center' }}>
            <Typography variant="h1">Profil ve danışman</Typography>
            <SayfaTuruDugmesi tur="profil" />
          </Stack>
          <Typography color="text.secondary" sx={{ mt: 0.75 }}>
            Öğrenci bilgilerin ve akademik danışmanın.
          </Typography>
        </Box>
        {data && <SourceTag sistem={data.kaynak_sistem} sonSenkron={data.son_senkron} />}
      </Stack>

      {isPending ? (
        <CardSkeleton rows={5} />
      ) : isError ? (
        <ErrorState error={error} onRetry={() => void refetch()} />
      ) : (
        <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', md: '1fr 1fr' }, gap: 3, alignItems: 'start' }}>
          <SectionCard title="Öğrenci bilgileri" tur="ogrenci-bilgileri">
            <Stack direction="row" spacing={2} sx={{ alignItems: 'center', mb: 2 }}>
              <Avatar sx={{ width: 56, height: 56, bgcolor: 'primary.main', fontWeight: 700 }}>{basHarfler(data.ad_soyad)}</Avatar>
              <Box>
                <Typography sx={{ fontWeight: 700, fontSize: '1.125rem' }}>{data.ad_soyad}</Typography>
                <Typography color="text.secondary">{data.ogrenci_no}</Typography>
              </Box>
            </Stack>
            <Satir simge={<Mail size={18} />} etiket="E-posta">
              {data.e_posta}
            </Satir>
            {data.bolum && (
              <Satir simge={<Building2 size={18} />} etiket="Fakülte / bölüm">
                {data.bolum.fakulte} · {data.bolum.ad}
                {data.bolum.program ? ` (${data.bolum.program})` : ''}
              </Satir>
            )}
            {data.sinif !== null && (
              <Satir simge={<UserCheck size={18} />} etiket="Sınıf">
                {data.sinif}. sınıf
              </Satir>
            )}
            {data.bolum?.yerleske && (
              <Satir simge={<MapPin size={18} />} etiket="Yerleşke">
                {data.bolum.yerleske}
              </Satir>
            )}
          </SectionCard>

          <SectionCard title="Akademik danışman" tur="danisman">
            {!data.danisman ? (
              <EmptyState title="Danışman bilgisi yok">OBS'de danışman ataması görünmüyor.</EmptyState>
            ) : (
              <>
                <Typography sx={{ fontWeight: 700, fontSize: '1.125rem', mb: 1 }}>
                  {data.danisman.unvan} {data.danisman.ad_soyad}
                </Typography>
                <Satir simge={<Mail size={18} />} etiket="E-posta">
                  <Link href={`mailto:${data.danisman.e_posta}`}>{data.danisman.e_posta}</Link>
                </Satir>
                {data.danisman.ofis && (
                  <Satir simge={<MapPin size={18} />} etiket="Ofis">
                    {data.danisman.ofis}
                  </Satir>
                )}
                {data.danisman.gorusme_saatleri && (
                  <Satir simge={<Clock size={18} />} etiket="Görüşme saatleri">
                    {data.danisman.gorusme_saatleri}
                  </Satir>
                )}
                <Button variant="outlined" startIcon={<MessageSquare size={16} />} data-tur="danisman-sor" sx={{ mt: 2 }} onClick={() => navigate(`/asistan?soru=${encodeURIComponent('Danışmanımla görüşmek için ne yapmalıyım?')}`)}>
                  Korti'ye danışmanla ilgili sor
                </Button>
              </>
            )}
          </SectionCard>
        </Box>
      )}
    </Box>
  );
}
