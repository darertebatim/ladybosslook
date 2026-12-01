import { serve } from "https://deno.land/std@0.190.0/http/server.ts";
import Stripe from "https://esm.sh/stripe@14.21.0";
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.39.3';
import { sendMetaEvent } from '../_shared/meta-capi.ts';
import { getActiveWinBackCredit, createWinBackCoupon, getWinBackRules, winBackAllowed } from '../_shared/win-back-credit.ts';
const __safeOrigin = (o: string | null) => { const d = 'https://ladybosslook.com'; if (!o) return d; try { const u = new URL(o); const h = u.hostname; if ((u.protocol === 'https:' && (h === 'ladybosslook.com' || h === 'www.ladybosslook.com' || h.endsWith('.lovable.app'))) || (u.protocol === 'http:' && h === 'localhost')) return u.origin; } catch { /* ignore */ } return d; };


const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type, x-timezone, x-timezone",
};

// Input validation helpers with strict length limits
const validateEmail = (email: string): boolean => {
  const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
  return emailRegex.test(email) && email.length >= 5 && email.length <= 255;
};

const validatePhone = (phone: string): boolean => {
  // International phone validation: E.164 format or common formats
  const phoneRegex = /^[\+]?[(]?[0-9]{1,4}[)]?[-\s\.]?[(]?[0-9]{1,4}[)]?[-\s\.]?[0-9]{1,9}$/;
  return phoneRegex.test(phone) && phone.length >= 10 && phone.length <= 20;
};

const validateName = (name: string): boolean => {
  // Letters, spaces, hyphens, apostrophes only, 1-100 characters
  const nameRegex = /^[\p{L}\p{M}\s\-'\.]+$/u;
  return nameRegex.test(name) && name.trim().length >= 1 && name.trim().length <= 100;
};

const sanitizeString = (input: string, maxLength: number = 255): string => {
  // Remove potentially dangerous characters and limit length
  return input.trim().replace(/[<>'"\\]/g, '').substring(0, maxLength);
};

const logStep = (step: string, details?: any) => {
  const detailsStr = details ? ` - ${JSON.stringify(details)}` : '';
  console.log(`[CREATE-PAYMENT] ${step}${detailsStr}`);
};

serve(async (req) => {
  // Handle CORS preflight requests
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    logStep("Function started");

    const stripeKey = Deno.env.get("STRIPE_SECRET_KEY");
    if (!stripeKey) throw new Error("STRIPE_SECRET_KEY is not set");
    logStep("Stripe key verified");

    // Initialize Supabase client
    const supabaseUrl = Deno.env.get('SUPABASE_URL')!;
    const supabaseKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
    const supabase = createClient(supabaseUrl, supabaseKey);

    // Initialize Stripe
    const stripe = new Stripe(stripeKey, {
      apiVersion: "2023-10-16",
    });

    // Identify the signed-in user (if any) so we can link/merge the payment email later
    let authUserId: string | null = null;
    try {
      const authHeader = req.headers.get('Authorization');
      if (authHeader?.startsWith('Bearer ')) {
        const { data: { user } } = await supabase.auth.getUser(authHeader.replace('Bearer ', ''));
        if (user) {
          authUserId = user.id;
          logStep('Authenticated buyer detected', { userId: authUserId });
        }
      }
    } catch (e: any) {
      logStep('Could not resolve auth user', { error: e?.message });
    }

    // Parse and validate request data
    const requestBody = await req.json();
    const { program, paymentOption, name, email, phone, idempotencyKey } = requestBody;

    // Buyer timezone (sent by the browser) so the webhook can pick the right
    // timezone-based round without waiting for them to open the app.
    const rawTimezone = (requestBody?.timezone || req.headers.get('x-timezone') || '').trim();
    const buyerTimezone = /^[A-Za-z_\/+\-0-9]{3,64}$/.test(rawTimezone) ? rawTimezone : '';
    if (buyerTimezone) {
      logStep('Buyer timezone detected', { buyerTimezone });
      if (authUserId) {
        try {
          await supabase
            .from('profiles')
            .update({ timezone: buyerTimezone, timezone_synced_at: new Date().toISOString() })
            .eq('id', authUserId);
        } catch (e: any) {
          logStep('Could not persist buyer timezone', { error: e?.message });
        }
      }
    }

    
    // Validate required program field
    if (!program || typeof program !== 'string') {
      return new Response(
        JSON.stringify({ error: 'Program selection required' }),
        { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }
    
    logStep("Request data validated", { program, paymentOption, hasIdempotencyKey: !!idempotencyKey });

    // Fetch program details from database
    const { data: programData, error: programError } = await supabase
      .from('program_catalog')
      .select('slug, title, price_amount, description, payment_type, deposit_price, balance_full_price, balance_monthly_price, balance_monthly_count, subscription_interval, subscription_interval_count, subscription_full_payment_price, stripe_product_id, stripe_price_id, full_payment_stripe_price_id, deposit_stripe_price_id, balance_full_stripe_price_id, balance_monthly_stripe_price_id, trial_days')
      .eq('slug', program)
      .eq('is_active', true)
      .single();

    if (programError || !programData) {
      logStep("Program not found", { program, error: programError });
      return new Response(
        JSON.stringify({ error: 'Program not found or inactive' }),
        { status: 404, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    logStep("Program found", { title: programData.title, price: programData.price_amount, paymentType: programData.payment_type });
    
    // Validate optional fields if provided (for future use)
    if (name && !validateName(name)) {
      return new Response(
        JSON.stringify({ error: 'Invalid name format. Use only letters, spaces, and hyphens.' }),
        { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }
    
    const sanitizedEmail = email ? email.trim().toLowerCase() : null;
    
    if (sanitizedEmail && !validateEmail(sanitizedEmail)) {
      return new Response(
        JSON.stringify({ error: 'Invalid email address format.' }),
        { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }
    
    if (phone && !validatePhone(phone)) {
      return new Response(
        JSON.stringify({ error: 'Invalid phone number format.' }),
        { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    // Check for recent duplicate payment attempts (within 10 minutes)
    if (sanitizedEmail) {
      const tenMinutesAgo = new Date(Date.now() - 10 * 60 * 1000).toISOString();
      
      let dupQuery = supabase
        .from('orders')
        .select('id, status, created_at, stripe_session_id')
        .eq('email', sanitizedEmail)
        .eq('program_slug', program)
        .gte('created_at', tenMinutesAgo)
        .in('status', ['pending', 'paid']);
      // A recent deposit must never block the remaining-balance payment
      const isBalanceOption = paymentOption === 'balance_full' || paymentOption === 'balance_monthly';
      const depositAmount = (programData as any).deposit_price;
      if (isBalanceOption && depositAmount) {
        dupQuery = dupQuery.neq('amount', depositAmount);
      }
      const { data: recentOrder, error: recentOrderError } = await dupQuery
        .order('created_at', { ascending: false })
        .limit(1)
        .maybeSingle();
      
      if (!recentOrderError && recentOrder) {
        logStep("Duplicate payment detected", { 
          email: sanitizedEmail, 
          program, 
          existingOrderId: recentOrder.id,
          status: recentOrder.status,
          createdAt: recentOrder.created_at
        });
        
        return new Response(
          JSON.stringify({ 
            error: 'duplicate_detected',
            message: 'You have a recent payment attempt for this program. Please wait a few minutes before trying again.',
          }),
          { status: 409, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
        );
      }
    }

    // Determine payment mode and pricing
    // Check if subscription program with full payment option selected
    const isFullPaymentForSubscription = programData.payment_type === 'subscription' && 
      paymentOption === 'full' && 
      programData.subscription_full_payment_price;
    
    const isDeposit = programData.payment_type === 'deposit';
    // Deposit programs: remaining-balance payments (e.g. Empowered Woman Coaching)
    const isBalanceFull = isDeposit && paymentOption === 'balance_full';
    const isBalanceMonthly = isDeposit && paymentOption === 'balance_monthly';
    const isSubscription = (programData.payment_type === 'subscription' && !isFullPaymentForSubscription) || isBalanceMonthly;

    // Recurring settings for subscription mode (balance installments are always monthly)
    const recurringInterval = (isBalanceMonthly ? 'month' : programData.subscription_interval || 'month') as 'day' | 'week' | 'month' | 'year';
    const autoCancelCount = isBalanceMonthly
      ? ((programData as any).balance_monthly_count || 0)
      : (programData.subscription_interval_count || 0);

    // Calculate charge amount
    let chargeAmount: number;
    let productName: string;
    let productDescription: string;

    if (isFullPaymentForSubscription) {
      // One-time full payment for a subscription program
      chargeAmount = programData.subscription_full_payment_price!;
      productName = `${programData.title} (Full Payment)`;
      productDescription = `One-time full payment for ${programData.title}`;
    } else if (isBalanceFull) {
      chargeAmount = (programData as any).balance_full_price || programData.price_amount;
      productName = `${programData.title} (Balance - Full)`;
      productDescription = `One-time balance payment for ${programData.title}`;
    } else if (isBalanceMonthly) {
      chargeAmount = (programData as any).balance_monthly_price;
      if (!chargeAmount) throw new Error('Monthly balance price is not configured for this program');
      productName = `${programData.title} (Balance - Monthly)`;
      productDescription = `Monthly balance installment for ${programData.title}`;
    } else if (isDeposit && programData.deposit_price) {
      chargeAmount = programData.deposit_price;
      productName = `${programData.title} (Deposit)`;
      productDescription = `Deposit payment for ${programData.title}. Remaining balance to be paid separately.`;
    } else {
      chargeAmount = programData.price_amount;
      productName = programData.title;
      productDescription = programData.description || programData.title;
    }

    logStep("Payment configuration", { 
      isSubscription, 
      isDeposit,
      isFullPaymentForSubscription,
      chargeAmount, 
      interval: programData.subscription_interval,
      intervalCount: programData.subscription_interval_count 
    });

    // Build success/cancel URLs
    const origin = __safeOrigin(req.headers.get("origin"));
    const successUrl = program === 'bilingual-power-class' 
      ? `${origin}/thankone?session_id={CHECKOUT_SESSION_ID}`
      : `${origin}/payment-success?session_id={CHECKOUT_SESSION_ID}`;
    const cancelUrl = program === 'bilingual-power-class'
      ? `${origin}/one`
      : `${origin}/programs`;

    let session: Stripe.Checkout.Session;

    // Win-Your-Money-Back credit (signed-in buyers only). Monthly plans split it over 3 charges.
    let winBackCouponId: string | null = null;
    let winBackCreditId: string | null = null;
    if (authUserId) {
      try {
        const rules = await getWinBackRules(supabase);
        const totalPrice = isSubscription ? chargeAmount * Math.max(1, autoCancelCount || 1) : chargeAmount;
        const credit = winBackAllowed(rules, program, totalPrice)
          ? await getActiveWinBackCredit(supabase, authUserId, program) : null;
        if (credit) {
          winBackCouponId = await createWinBackCoupon(stripe, credit, { recurring: isSubscription, chargeAmount, installments: autoCancelCount || undefined });
          if (winBackCouponId) winBackCreditId = credit.id;
          logStep('Win-back credit applied', { creditId: credit.id, amount: credit.amount, recurring: isSubscription });
        }
      } catch (e: any) {
        logStep('Win-back credit lookup failed', { error: e?.message });
      }
    }
    const winBackParams: any = winBackCouponId ? { discounts: [{ coupon: winBackCouponId }] } : {};
    const winBackMeta: Record<string, string> = winBackCreditId ? { win_back_credit_id: winBackCreditId } : {};

    // Build Stripe idempotency key
    const stripeIdempotencyKey = idempotencyKey 
      ? `checkout-${program}-${idempotencyKey}` 
      : undefined;

    if (isSubscription) {
      // Create subscription checkout session
      logStep("Creating subscription checkout session");
      
      let priceId: string;

      // Check if we have an existing Stripe price ID and verify it's a recurring price
      const storedRecurringPriceId = isBalanceMonthly
        ? (programData as any).balance_monthly_stripe_price_id
        : programData.stripe_price_id;
      if (storedRecurringPriceId) {
        try {
          const existingPrice = await stripe.prices.retrieve(storedRecurringPriceId);
          if (existingPrice.recurring) {
            priceId = storedRecurringPriceId;
            logStep("Reusing existing recurring Stripe price", { priceId });
          } else {
            // Stored price is not recurring, create a new recurring price
            logStep("Stored price is not recurring, creating new recurring price");
            const price = await stripe.prices.create({
              unit_amount: chargeAmount,
              currency: 'usd',
              recurring: {
                interval: recurringInterval,
              },
              product: existingPrice.product as string,
            });
            priceId = price.id;
            logStep("Created new recurring Stripe price", { priceId, productId: existingPrice.product });
          }
        } catch (priceError: any) {
          logStep("Error retrieving stored price, creating new one", { error: priceError });
          // Fallback: create new price with product_data
          const price = await stripe.prices.create({
            unit_amount: chargeAmount,
            currency: 'usd',
            recurring: {
              interval: recurringInterval,
            },
            product_data: {
              name: productName,
              metadata: {
                program_slug: program,
              },
            },
          });
          priceId = price.id;
          logStep("Created new Stripe price for subscription", { priceId });
        }
      } else {
        // Create a new price for the subscription (legacy behavior)
        const price = await stripe.prices.create({
          unit_amount: chargeAmount,
          currency: 'usd',
          recurring: {
            interval: recurringInterval,
          },
          product_data: {
            name: productName,
            metadata: {
              program_slug: program,
            },
          },
        });
        priceId = price.id;
        logStep("Created new Stripe price for subscription", { priceId });
      }

      // Build subscription data
      // Note: cancel_at is not supported in Checkout Session subscription_data
      // Auto-cancellation must be handled via webhook after subscription creation
      const subscriptionData: Stripe.Checkout.SessionCreateParams.SubscriptionData = {
        metadata: {
          program: program,
          payment_type: programData.payment_type,
          product_name: productName,
          auto_cancel_after_months: autoCancelCount ? autoCancelCount.toString() : '',
        },
      };

      // Free trial: if admin configured trial_days > 0, defer the first charge.
      // Stripe collects the card at checkout, creates the sub in `trialing`, and
      // automatically generates the first real invoice on day `trial_period_days`.
      const trialDays = (programData as any).trial_days;
      if (trialDays && Number(trialDays) > 0) {
        subscriptionData.trial_period_days = Number(trialDays);
        logStep("Trial configured", { trialDays: Number(trialDays) });
      }

      if (autoCancelCount) {
        logStep("Subscription configured for auto-cancel", {
          intervalCount: autoCancelCount,
          note: "Will be set via webhook after subscription creation"
        });
      }

      const sessionCreateParams: Stripe.Checkout.SessionCreateParams = {
        line_items: [
          {
            price: priceId,
            quantity: 1,
          },
        ],
        mode: "subscription",
        billing_address_collection: 'required',
        phone_number_collection: {
          enabled: true
        },
        ...(sanitizedEmail ? { customer_email: sanitizedEmail } : {}),
        success_url: successUrl,
        cancel_url: cancelUrl,
        subscription_data: subscriptionData,
        ...winBackParams,
        metadata: {
          ...winBackMeta,
          program: program,
          payment_type: programData.payment_type,
          payment_option: paymentOption || (isSubscription ? 'subscription' : 'one-time'),
          product_name: productName,
          ...(authUserId ? { auth_user_id: authUserId } : {}),
          ...(buyerTimezone ? { buyer_timezone: buyerTimezone } : {}),
        },
      };

      session = stripeIdempotencyKey
        ? await stripe.checkout.sessions.create(sessionCreateParams, { idempotencyKey: stripeIdempotencyKey })
        : await stripe.checkout.sessions.create(sessionCreateParams);

    } else {
      // Create one-time payment checkout session
      logStep("Creating one-time payment checkout session");
      
      // Build line items - reuse existing product if available
      let lineItems: Stripe.Checkout.SessionCreateParams.LineItem[];
      
      // Preferred: use the program's stored stripe_price_id (safest — explicit).
      // Fallback: the product's default price (supports multi-currency / presentment currency).
      // Only when we're charging the full price (not a deposit) and the price is one-time.
      let resolvedPriceId: string | null = null;
      // For the "pay in full" option on subscription programs, prefer its dedicated one-time price.
      const oneTimePriceId = isBalanceFull
        ? (programData as any).balance_full_stripe_price_id
        : isDeposit
          ? (programData as any).deposit_stripe_price_id
          : (isFullPaymentForSubscription
            ? ((programData as any).full_payment_stripe_price_id || programData.stripe_price_id)
            : programData.stripe_price_id);
      if (oneTimePriceId) {
        try {
          const storedPrice = await stripe.prices.retrieve(oneTimePriceId);
          if (storedPrice.active && !storedPrice.recurring) {
            resolvedPriceId = storedPrice.id;
            logStep("Using stored one-time price id", { priceId: storedPrice.id, currency: storedPrice.currency, unitAmount: storedPrice.unit_amount });
          } else {
            logStep("Stored price unusable (inactive or recurring), trying default price", { active: storedPrice.active, recurring: !!storedPrice.recurring });
          }
        } catch (e: any) {
          logStep("Could not retrieve stored price id, trying default price", { error: e?.message });
        }
      }
      if (!resolvedPriceId && programData.stripe_product_id && !isDeposit) {
        try {
          const product = await stripe.products.retrieve(programData.stripe_product_id, {
            expand: ['default_price'],
          });
          const dp: any = (product as any).default_price;
          if (dp && typeof dp === 'object' && dp.active && !dp.recurring) {
            resolvedPriceId = dp.id;
            logStep("Using product default price", { priceId: dp.id, currency: dp.currency, unitAmount: dp.unit_amount });
          } else {
            logStep("Default price unusable, falling back to dynamic price", { hasDefault: !!dp, recurring: !!dp?.recurring });
          }
        } catch (e: any) {
          logStep("Could not retrieve Stripe product", { error: e?.message });
        }
      }

      if (resolvedPriceId) {
        lineItems = [{ price: resolvedPriceId, quantity: 1 }];
      } else if (programData.stripe_product_id) {
        // Create an ad-hoc price attached to the existing product
        logStep("Reusing existing Stripe product", { productId: programData.stripe_product_id });
        lineItems = [
          {
            price_data: {
              currency: "usd",
              product: programData.stripe_product_id,
              unit_amount: chargeAmount,
            },
            quantity: 1,
          },
        ];
      } else {
        // Create inline product_data (legacy behavior)
        lineItems = [
          {
            price_data: {
              currency: "usd",
              product_data: { 
                name: productName,
                description: productDescription,
              },
              unit_amount: chargeAmount,
            },
            quantity: 1,
          },
        ];
      }

      
      const sessionCreateParams: Stripe.Checkout.SessionCreateParams = {
        line_items: lineItems,
        mode: "payment",
        billing_address_collection: 'required',
        phone_number_collection: {
          enabled: true
        },
        customer_creation: 'always',
        ...(sanitizedEmail ? { customer_email: sanitizedEmail } : {}),
        success_url: successUrl,
        cancel_url: cancelUrl,
        payment_intent_data: {
          setup_future_usage: 'off_session',
          metadata: {
            program: program,
            payment_type: programData.payment_type,
          is_deposit: isDeposit ? 'true' : 'false',
            payment_option: paymentOption || 'one-time',
            product_name: productName,
          },
        },
        ...winBackParams,
        metadata: {
          ...winBackMeta,
          program: program,
          program_slug: program,
          payment_type: programData.payment_type,
          payment_option: paymentOption || 'one-time',
          product_name: productName,
          ...(authUserId ? { auth_user_id: authUserId } : {}),
          ...(buyerTimezone ? { buyer_timezone: buyerTimezone } : {}),
        },
      };

      session = stripeIdempotencyKey
        ? await stripe.checkout.sessions.create(sessionCreateParams, { idempotencyKey: stripeIdempotencyKey })
        : await stripe.checkout.sessions.create(sessionCreateParams);
    }

    logStep("Stripe checkout session created", { sessionId: session.id, mode: session.mode });

    // Meta: server-side InitiateCheckout (covers every checkout button) + store
    // browser context on the session so the webhook's Purchase event matches.
    try {
      const ua = (req.headers.get('user-agent') || '').slice(0, 450);
      const ip = (req.headers.get('x-forwarded-for') || '').split(',')[0].trim();
      const pageUrl = (req.headers.get('referer') || __safeOrigin(req.headers.get('origin'))).slice(0, 450);
      await stripe.checkout.sessions.update(session.id, {
        metadata: { ...(session.metadata || {}), meta_ua: ua, meta_ip: ip, meta_url: pageUrl },
      }).catch(() => null);
      await sendMetaEvent({
        eventName: 'InitiateCheckout',
        eventId: `ic_${session.id}`,
        sourceUrl: pageUrl,
        userAgent: ua,
        ip,
        email: (email as string) || null,
        externalId: authUserId || null,
        value: (session.amount_total ?? 0) / 100,
        currency: session.currency || 'usd',
        contentName: productName,
        contentId: program,
      });
    } catch (_) { /* never block checkout */ }

    // Return session URL directly
    return new Response(JSON.stringify({ 
      url: session.url,
      sessionId: session.id
    }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
      status: 200,
    });

  } catch (error: any) {
    const errorMessage = error instanceof Error ? error.message : String(error);
    logStep("ERROR in create-payment", { message: errorMessage });
    return new Response(JSON.stringify({ error: errorMessage }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
      status: 500,
    });
  }
});
