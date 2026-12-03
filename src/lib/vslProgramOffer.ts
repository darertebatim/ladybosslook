import { normalizePresets } from "../components/admin/PricePresets";

export interface VslProgramPricing {
  price_amount: number;
  original_price: number | null;
  price_presets: unknown;
  payment_type: string;
}

/** Resolve the same unlisted preset used by the program page; never fall back for an unknown sub-link. */
export function resolveVslProgramOffer(program: VslProgramPricing, tierSlug?: string) {
  const tier = tierSlug && program.payment_type === "one-time"
    ? normalizePresets(program.price_presets).find(p => p.price_amount > 0 && p.slug === tierSlug.toLowerCase())
    : undefined;
  if (tierSlug && !tier) return null;
  return {
    now: (tier?.price_amount ?? program.price_amount) / 100,
    was: (tier?.original_price || program.original_price || 49700) / 100,
    label: tier?.label ?? "",
    badge: tier?.badge ?? "",
    paymentOption: tier ? `tier:${tier.id}` : null,
  };
}