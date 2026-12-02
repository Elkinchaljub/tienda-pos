import type { PaymentMethod, TaxRegime } from '../domain/types';

export const APP_VERSION = '0.1.0';

export const METHOD_LABEL: Record<PaymentMethod, string> = {
  efectivo: 'Efectivo',
  nequi: 'Nequi',
  daviplata: 'Daviplata',
  transferencia: 'Transferencia',
  fiado: 'Fiado',
};

export const REGIMES: { id: TaxRegime; title: string; help: string }[] = [
  {
    id: 'no_responsable_iva',
    title: 'No responsable de IVA',
    help: 'La mayoría de tiendas. Esta versión no hace factura electrónica.',
  },
  {
    id: 'responsable_iva',
    title: 'Responsable de IVA',
    help: 'Si debes cobrar IVA. La factura electrónica se conectará después.',
  },
  {
    id: 'regimen_simple',
    title: 'Régimen simple',
    help: 'Tributación unificada. La factura electrónica se conectará después.',
  },
];

export const EMOJIS = ['🍚', '🫒', '🧂', '☕', '🥛', '🥚', '🥤', '🍞', '🫘', '🧀', '🍭', '🧼', '🧻', '🐟', '🍫', '🍪', '💧', '🧃', '🧴', '🍝', '🌽', '📦'];

export const PENDING_BARCODE = 'pending-barcode';
export const PENDING_CUSTOMER = 'fiado-customer';

export function messageOf(error: unknown): string {
  if (error instanceof Error && error.message) return error.message;
  return 'Algo salió mal. Intenta otra vez.';
}

export function regimeLabel(id: TaxRegime): string {
  return REGIMES.find((regime) => regime.id === id)?.title ?? id;
}
