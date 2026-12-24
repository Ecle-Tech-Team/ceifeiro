'use client'
import { useEffect } from 'react';
import { useParams, useRouter } from 'next/navigation';

// Link do convite (ceifeiro…/c/K7P2QM): abre a entrada do app com o código já digitado.
export default function ConviteLink() {
  const { codigo } = useParams<{ codigo: string }>();
  const router = useRouter();
  useEffect(() => {
    const c = String(codigo ?? '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6);
    router.replace(c.length === 6 ? `/pages/entrarApp?codigo=${c}` : '/pages/entrarApp');
  }, [codigo, router]);
  return null;
}
