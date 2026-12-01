import { serve } from "https://deno.land/std@0.190.0/http/server.ts";
import Stripe from "https://esm.sh/stripe@14.21.0?target=deno";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.45.0";
import { checkProgramRegionBlocks } from "../_shared/region-restriction.ts";
import { getActiveWinBackCredit, createWinBackCoupon, getWinBackRules, winBackAllowed } from "../_shared/win-back-credit.ts";
const __safeOrigin = (o: string | null) => { const d = 'https://ladybosslook.com'; if (!o) return d; try { const u = new URL(o); const h = u.hostname; if ((u.protocol === 'https:' && (h === 'ladybosslook.com' || h === 'www.ladybosslook.com' || h.endsWith('.lovable.app'))) || (u.protocol === 'http:' && h === 'localhost')) return u.origin; } catch { /* ignore */ } return d; };


const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type, x-timezone, x-timezone',
};

serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    const supabaseUrl = Deno.env.get('SUPABASE_URL')!;
    const supabaseKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
    const stripeKey = Deno.env.get('STRIPE_SECRET_KEY')!;

    // Get auth user
    const authHeader = req.headers.get('Authorization');
    if (!authHeader) {
      return new Response(JSON.stringify({ error: 'Not authenticated' }), {
        status: 401, headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    const supabase = createClient(supabaseUrl, supabaseKey);
    const anonClient = createClient(supabaseUrl, Deno.env.get('SUPABASE_ANON_KEY')!);
    
    const token = authHeader.replace('Bearer ', '');
    const { data: { user }, error: authError } = await anonClient.auth.getUser(token);
    if (authError || !user) {
      return new Response(JSON.stringify({ error: 'Invalid token' }), {
        status: 401, headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    console.log('[CART-CHECKOUT] User:', user.id);

    // Buyer timezone from the browser -> used for timezone-based round assignment.
    let bodyTimezone = '';
    try {
      const body = await req.json();
      bodyTimezone = typeof body?.timezone === 'string' ? body.timezone : '';
    } catch { /* no body */ }
    const rawTimezone = (bodyTimezone || req.headers.get('x-timezone') || '').trim();
    const buyerTimezone = /^[A-Za-z_\/+\-0-9]{3,64}$/.test(rawTimezone) ? rawTimezone : '';
    if (buyerTimezone) {
      try {
        await supabase
          .from('profiles')
          .update({ timezone: buyerTimezone, timezone_synced_at: new Date().toISOString() })
          .eq('id', user.id);
      } catch (e: any) {
        console.error('[CART-CHECKOUT] Could not persist timezone:', e?.message);
      }
    }

    // Fetch cart items
    const { data: cartItems, error: cartError } = await supabase
      .from('cart_items')
      .select('*')
      .eq('user_id', user.id);

    if (cartError) throw cartError;
    if (!cartItems || cartItems.length === 0) {
      return new Response(JSON.stringify({ error: 'Cart is empty' }), {
        status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    console.log('[CART-CHECKOUT] Cart items:', cartItems.length);

    // Region check — reject before touching Stripe
    const cartSlugs = cartItems.map((i: any) => i.program_slug);
    const regionBlocks = await checkProgramRegionBlocks(supabase, user.id, cartSlugs);
    if (Object.keys(regionBlocks).length > 0) {
      console.log('[CART-CHECKOUT] Region blocked:', regionBlocks);
      return new Response(
        JSON.stringify({
          error: 'One or more programs in your cart are not available in your region.',
          code: 'region_restricted',
          blocked: regionBlocks,
        }),
        { status: 403, headers: { ...corsHeaders, 'Content-Type': 'application/json' } },
      );
    }

    const stripe = new Stripe(stripeKey, { apiVersion: '2023-10-16' });

    // Build line items from cart
    const lineItems: Stripe.Checkout.SessionCreateParams.LineItem[] = [];
    const programSlugs: string[] = [];
    let cartChargeTotal = 0;
    const programTitles: string[] = [];
    const freePrograms: { slug: string; title: string }[] = [];

    for (const item of cartItems) {
      // Fetch current price from catalog
      const { data: program } = await supabase
        .from('program_catalog')
        .select('title, price_amount, deposit_price, payment_type, stripe_product_id, stripe_price_id, is_active, price_presets')
        .eq('slug', item.program_slug)
        .eq('is_active', true)
        .single();

      if (!program) {
        console.log('[CART-CHECKOUT] Skipping inactive program:', item.program_slug);
        continue;
      }

      // Price tier / reserved price chosen on the program page (stored as "tier:<id>").
      // Price is always looked up from the catalog, never trusted from the client.
      const opt = String((item as any).payment_option || '');
      let tierLabel = '';
      if (opt.startsWith('tier:') && program.payment_type === 'one-time') {
        const tierId = opt.slice(5);
        const tier = (Array.isArray((program as any).price_presets) ? (program as any).price_presets : [])
          .find((p: any) => p && String(p.id) === tierId);
        if (tier && Number(tier.price_amount) > 0) {
          (program as any).price_amount = Number(tier.price_amount);
          (program as any).stripe_price_id = tier.stripe_price_id || null;
          tierLabel = String(tier.label || '');
        }
      }

      const isDeposit = program.payment_type === 'deposit';
      const chargeAmount = isDeposit && program.deposit_price ? program.deposit_price : program.price_amount;
      const isFree = program.payment_type === 'free' || chargeAmount === 0;

      if (isFree) {
        freePrograms.push({ slug: item.program_slug, title: program.title });
        continue;
      }

      const productName = isDeposit ? `${program.title} (Deposit)` : (tierLabel ? `${program.title} — ${tierLabel}` : program.title);

      let resolvedPriceId: string | null = null;
      // Preferred: explicit stored stripe_price_id; fallback: product default price.
      if ((program as any).stripe_price_id && !isDeposit) {
        try {
          const storedPrice = await stripe.prices.retrieve((program as any).stripe_price_id);
          if (storedPrice.active && !storedPrice.recurring) {
            resolvedPriceId = storedPrice.id;
            console.log('[CART-CHECKOUT] Using stored stripe_price_id', storedPrice.id, storedPrice.currency, storedPrice.unit_amount);
          } else {
            console.log('[CART-CHECKOUT] Stored stripe_price_id unusable, trying default price');
          }
        } catch (e: any) {
          console.error('[CART-CHECKOUT] Stored price lookup failed:', e?.message);
        }
      }
      if (!resolvedPriceId && program.stripe_product_id && !isDeposit) {
        try {
          const stripeProduct = await stripe.products.retrieve(program.stripe_product_id, {
            expand: ['default_price'],
          });
          const dp: any = (stripeProduct as any).default_price;
          if (dp && typeof dp === 'object' && dp.active && !dp.recurring) {
            resolvedPriceId = dp.id;
            console.log('[CART-CHECKOUT] Using default price', dp.id, dp.currency, dp.unit_amount);
          }
        } catch (e: any) {
          console.error('[CART-CHECKOUT] Product lookup failed:', e?.message);
        }
      }

      if (resolvedPriceId) {
        lineItems.push({ price: resolvedPriceId, quantity: 1 });
      } else if (program.stripe_product_id) {
        lineItems.push({
          price_data: {
            currency: 'usd',
            product: program.stripe_product_id,
            unit_amount: chargeAmount,
          },
          quantity: 1,
        });
      } else {
        lineItems.push({
          price_data: {
            currency: 'usd',
            product_data: { name: productName },
            unit_amount: chargeAmount,
          },
          quantity: 1,
        });
      }


      cartChargeTotal += chargeAmount;
      programSlugs.push(item.program_slug);
      programTitles.push(program.title);
    }

    // Enroll free programs directly (no Stripe needed)
    if (freePrograms.length > 0) {
      console.log('[CART-CHECKOUT] Enrolling free programs:', freePrograms.map(p => p.slug));
      try {
        await supabase.functions.invoke('enroll-free-programs', {
          body: { slugs: freePrograms.map(p => p.slug) },
          headers: { Authorization: authHeader },
        });
      } catch (e: any) {
        console.error('[CART-CHECKOUT] Free enrollment invoke error:', e?.message);
      }
    }

    // If only free items — skip Stripe entirely
    if (lineItems.length === 0) {
      const origin = __safeOrigin(req.headers.get('origin'));
      const freeSlugsParam = freePrograms.map(p => p.slug).join(',');
      return new Response(JSON.stringify({
        url: `${origin}/payment-success?free=1${freeSlugsParam ? `&programs=${encodeURIComponent(freeSlugsParam)}` : ''}`,
        freeOnly: true,
        enrolled: freePrograms.map(p => p.slug),
      }), {
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    const origin = __safeOrigin(req.headers.get('origin'));

    // Win-Your-Money-Back credit: one-time discount on the cart (not on the program it was earned from).
    let winBackCouponId: string | null = null;
    let winBackCreditId: string | null = null;
    try {
      const rules = await getWinBackRules(supabase);
      const credit = programSlugs.every((s: string) => winBackAllowed(rules, s, cartChargeTotal))
        ? await getActiveWinBackCredit(supabase, user.id) : null;
      if (credit && programSlugs.some((s) => s !== credit.source_program_slug)) {
        winBackCouponId = await createWinBackCoupon(stripe, credit, { recurring: false, chargeAmount: cartChargeTotal });
        if (winBackCouponId) winBackCreditId = credit.id;
      }
    } catch (e: any) {
      console.error('[CART-CHECKOUT] Win-back credit lookup failed:', e?.message);
    }

    const session = await stripe.checkout.sessions.create({
      line_items: lineItems,
      ...(winBackCouponId ? { discounts: [{ coupon: winBackCouponId }] } : {}),
      mode: 'payment',
      billing_address_collection: 'required',
      phone_number_collection: { enabled: true },
      customer_creation: 'always',
      customer_email: user.email,
      success_url: `${origin}/payment-success?session_id={CHECKOUT_SESSION_ID}`,
      cancel_url: `${origin}/cart`,
      metadata: {
        cart_checkout: 'true',
        ...(winBackCreditId ? { win_back_credit_id: winBackCreditId } : {}),
        user_id: user.id,
        program_slugs: programSlugs.join(','),
        product_name: programSlugs.length === 1 ? programTitles[0] : `Cart (${programSlugs.length} programs)`,
        ...(programSlugs.length === 1 ? { program_slug: programSlugs[0] } : {}),
        ...(buyerTimezone ? { buyer_timezone: buyerTimezone } : {}),
      },
    });

    console.log('[CART-CHECKOUT] Session created:', session.id);

    return new Response(JSON.stringify({ url: session.url, sessionId: session.id }), {
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });

  } catch (error: any) {
    console.error('[CART-CHECKOUT] Error:', error);
    return new Response(JSON.stringify({ error: error.message }), {
      status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  }
});
