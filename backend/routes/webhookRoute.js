import * as Sentry from '@sentry/node';
import express from 'express';
import Stripe from 'stripe';
import { placedOrder as placedOrderEn } from '../mailing/en/placedOrder.js';
import { placedOrder as placedOrderPt } from '../mailing/placedOrder.js';
import { placedOrderAdmin } from '../mailing/placedOrderAdmin.js';
import { sendMail } from '../mailing/sendMail.js';
import { getTax } from '../mailing/taxRates.js';
import Booking from '../models/bookingModel.js';
import Order from '../models/orderModel.js';
import Product from '../models/productModel.js';
import { formatDate } from '../utils.js';
import { sendBookingEmails } from './bookingRoute.js';

/**
 * @swagger
 * tags:
 *   name: Webhooks
 *   description: Stripe webhook event handler
 */

const webhookRouter = express.Router();

const getStripe = () => new Stripe(process.env.STRIPE_SECRET_KEY);

const handleOrderPaid = async (paymentIntent) => {
  const { orderId } = paymentIntent.metadata;
  const order = await Order.findById(orderId);
  if (!order || order.isPaid) return;

  const stripe = getStripe();
  const expandedPi = await stripe.paymentIntents.retrieve(paymentIntent.id, {
    expand: ['payment_method'],
  });
  const pm = expandedPi.payment_method;
  const pmType = pm?.type || paymentIntent.payment_method_types?.[0] || '';
  const pmLast =
    pmType === 'mb_way' ? pm?.billing_details?.phone?.slice(-3) || '' : pm?.card?.last4 || '';

  const claimed = await Order.findOneAndUpdate(
    { _id: order._id, isPaid: false },
    {
      $set: {
        isPaid: true,
        paidAt: Date.now(),
        status: 'PAID',
        paymentResult: {
          id: paymentIntent.id,
          status: paymentIntent.status,
          update_time: new Date(paymentIntent.created * 1000).toISOString(),
          email_address: paymentIntent.receipt_email || '',
          paymentMethod: pmType,
          paymentMethodLast: pmLast,
        },
      },
    },
    { returnDocument: 'after' }
  );
  if (!claimed) return;

  for (const item of claimed.orderItems) {
    const field = item.isClothing
      ? `countInStock.${item.size.toLowerCase()}`
      : 'countInStock.stock';
    await Product.findByIdAndUpdate(item.product, { $inc: { [field]: -item.qty } });
  }

  console.log(`[webhook] Order ${orderId} marked as paid`);

  if (!claimed.confirmationEmailSent) {
    try {
      const stripe = getStripe();
      let invoicePdfBuffer = null;
      let invoiceNumber = 'invoice';
      try {
        const customerId = expandedPi.customer;
        const shippingCents = Math.round(claimed.shippingPrice * 100);
        const tax = getTax(claimed.shippingDetails.country, claimed.itemsPrice);
        const taxCents = tax ? Math.round(tax.amount * 100) : 0;
        const netItemsCents = Math.round(claimed.totalPrice * 100) - taxCents - shippingCents;
        const invoice = await stripe.invoices.create({
          customer: customerId,
          currency: 'eur',
          collection_method: 'send_invoice',
          days_until_due: 30,
          auto_advance: false,
          metadata: { orderId: claimed._id.toString() },
        });
        await stripe.invoiceItems.create({
          customer: customerId,
          invoice: invoice.id,
          amount: netItemsCents,
          currency: 'eur',
          description: `Products (${claimed.itemsQty} item${claimed.itemsQty !== 1 ? 's' : ''})`,
        });
        if (taxCents > 0) {
          await stripe.invoiceItems.create({
            customer: customerId,
            invoice: invoice.id,
            amount: taxCents,
            currency: 'eur',
            description: `${tax.label} (${tax.display})`,
          });
        }
        await stripe.invoiceItems.create({
          customer: customerId,
          invoice: invoice.id,
          amount: shippingCents,
          currency: 'eur',
          description: 'Shipping',
        });
        await stripe.invoices.finalizeInvoice(invoice.id);
        const paidInvoice = await stripe.invoices.pay(invoice.id, { paid_out_of_band: true });
        if (paidInvoice.number) {
          invoiceNumber = paidInvoice.number;
          await Order.findByIdAndUpdate(claimed._id, {
            invoiceNumber: paidInvoice.number,
            stripeInvoiceId: invoice.id,
          });
        }
        if (paidInvoice.invoice_pdf) {
          const pdfUrl = new URL(paidInvoice.invoice_pdf);
          if (pdfUrl.protocol !== 'https:' || !pdfUrl.hostname.endsWith('.stripe.com')) {
            throw new Error('Unexpected invoice_pdf origin');
          }
          const pdfRes = await fetch(pdfUrl.toString());
          invoicePdfBuffer = Buffer.from(await pdfRes.arrayBuffer());
        }
      } catch (e) {
        Sentry.captureException(e);
        console.error('[webhook] Failed to process invoice:', e.message);
      }
      const from = `${process.env.BRAND_NAME} <${process.env.VITE_SENDER_EMAIL_ADDRESS}>`;
      const isPtWebhook = claimed.lang === 'pt';
      const invoiceAttachment = invoicePdfBuffer
        ? [
            {
              filename: `${invoiceNumber}.pdf`,
              content: invoicePdfBuffer,
              contentType: 'application/pdf',
            },
          ]
        : [];
      const orderEmailData = {
        invoiceNumber: invoiceNumber,
        confirmToken: claimed.confirmToken,
        orderDate: formatDate(claimed.createdAt.toISOString()),
        shippingDetails: claimed.shippingDetails,
        orderItems: claimed.orderItems,
        itemsPrice: claimed.itemsPrice,
        shippingPrice: claimed.shippingPrice,
        totalPrice: claimed.totalPrice,
      };
      await sendMail({
        from,
        to: claimed.shippingDetails.email,
        subject: isPtWebhook
          ? `Fez uma nova encomenda em ${process.env.BRAND_NAME}!`
          : `Thank You for Your Order at ${process.env.BRAND_NAME}!`,
        html: (isPtWebhook ? placedOrderPt : placedOrderEn)({
          order: orderEmailData,
          hasInvoice: !!invoicePdfBuffer,
        }),
        attachments: invoiceAttachment,
      });
      await sendMail({
        from,
        to: process.env.VITE_SENDER_EMAIL_ADDRESS,
        subject: `Order paid — ${claimed.shippingDetails.fullName}`,
        html: placedOrderAdmin({ order: orderEmailData }),
        attachments: invoiceAttachment,
      });
      await Order.findByIdAndUpdate(claimed._id, { confirmationEmailSent: true });
      console.log(`[webhook] Confirmation email sent for order ${orderId}`);
    } catch (e) {
      Sentry.captureException(e);
      console.error('[webhook] Failed to send confirmation email:', e.message);
    }
  }
};

const handleBookingPaid = async (paymentIntent) => {
  const { bookingId } = paymentIntent.metadata;
  const booking = await Booking.findById(bookingId);
  if (!booking || booking.isPaid) return;

  const claimed = await Booking.findOneAndUpdate(
    { _id: booking._id, isPaid: false },
    {
      $set: {
        isPaid: true,
        paidAt: Date.now(),
        status: 'CONFIRMED',
        paymentResult: {
          id: paymentIntent.id,
          status: paymentIntent.status,
          update_time: new Date(paymentIntent.created * 1000).toISOString(),
        },
      },
    },
    { returnDocument: 'after' }
  );
  if (!claimed) return;

  console.log(`[webhook] Booking ${bookingId} marked as confirmed`);

  if (!claimed.confirmationEmailSent) {
    try {
      const stripe = getStripe();
      let invoicePdfBuffer = null;
      let invoiceNumber = 'invoice';
      if (claimed.stripeInvoiceId) {
        try {
          await stripe.invoices.pay(claimed.stripeInvoiceId, { paid_out_of_band: true });
          const paidInvoice = await stripe.invoices.retrieve(claimed.stripeInvoiceId);
          if (paidInvoice.number) invoiceNumber = paidInvoice.number;
          if (paidInvoice.invoice_pdf) {
            const pdfUrl = new URL(paidInvoice.invoice_pdf);
            if (pdfUrl.protocol !== 'https:' || !pdfUrl.hostname.endsWith('.stripe.com')) {
              throw new Error('Unexpected invoice_pdf origin');
            }
            const pdfRes = await fetch(pdfUrl.toString());
            invoicePdfBuffer = Buffer.from(await pdfRes.arrayBuffer());
          }
        } catch (e) {
          Sentry.captureException(e);
          console.error('[webhook] Failed to process booking invoice:', e.message);
        }
      }
      await sendBookingEmails(claimed, invoicePdfBuffer, invoiceNumber);
      await Booking.findByIdAndUpdate(claimed._id, { confirmationEmailSent: true });
      console.log(`[webhook] Confirmation email sent for booking ${bookingId}`);
    } catch (e) {
      Sentry.captureException(e);
      console.error('[webhook] Failed to send booking confirmation email:', e.message);
    }
  }
};

const handlePaymentFailed = async (paymentIntent) => {
  const brand = process.env.BRAND_NAME || 'Sweevil';
  const from = `${brand} <${process.env.VITE_SENDER_EMAIL_ADDRESS}>`;
  const adminEmail = process.env.VITE_SENDER_EMAIL_ADDRESS;
  const reason = paymentIntent.last_payment_error?.message || 'Unknown reason';

  let subject, body;
  if (paymentIntent.metadata?.orderId) {
    const order = await Order.findById(paymentIntent.metadata.orderId);
    const name = order?.shippingDetails?.fullName || paymentIntent.metadata.orderId;
    subject = `Payment failed — Order by ${name}`;
    body = `<p>Payment failed for order by <strong>${name}</strong>.</p><p>Order ID: ${paymentIntent.metadata.orderId}</p><p>Reason: ${reason}</p>`;
  } else if (paymentIntent.metadata?.bookingId) {
    const booking = await Booking.findById(paymentIntent.metadata.bookingId);
    const name = booking?.guestInfo?.name || paymentIntent.metadata.bookingId;
    subject = `Payment failed — Booking by ${name}`;
    body = `<p>Payment failed for booking by <strong>${name}</strong>.</p><p>Booking ID: ${paymentIntent.metadata.bookingId}</p><p>Reason: ${reason}</p>`;
  } else {
    return;
  }

  await sendMail({
    from,
    to: adminEmail,
    subject,
    html: `<!DOCTYPE html><html><body style="font-family:Arial,sans-serif;color:#1a1a1a;padding:24px;">${body}<p style="color:#999;font-size:12px;margin-top:32px;">&copy; ${new Date().getFullYear()} ${brand}</p></body></html>`,
  });
  console.log(`[webhook] Payment failed notification sent: ${subject}`);
};

/**
 * @swagger
 * /webhooks/stripe:
 *   post:
 *     summary: Receive Stripe webhook events
 *     tags: [Webhooks]
 *     security: []
 *     description: >
 *       Handles `payment_intent.succeeded` (marks orders/bookings as paid, sends confirmation emails)
 *       and `payment_intent.payment_failed` (notifies admin).
 *       Requires a valid `Stripe-Signature` header — verified against `STRIPE_WEBHOOK_SECRET`.
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             description: Raw Stripe event payload
 *     responses:
 *       200:
 *         description: Event received and processed
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 received: { type: boolean }
 *       400:
 *         description: Webhook signature verification failed
 */
webhookRouter.post('/stripe', async (req, res) => {
  const sig = req.headers['stripe-signature'];
  let event;
  try {
    event = getStripe().webhooks.constructEvent(req.body, sig, process.env.STRIPE_WEBHOOK_SECRET);
  } catch (err) {
    console.error('[webhook] Signature verification failed:', err.message);
    return res.status(400).json({ error: 'Webhook signature verification failed' });
  }

  if (event.type === 'payment_intent.succeeded') {
    const pi = event.data.object;
    try {
      if (pi.metadata?.orderId) {
        await handleOrderPaid(pi);
      } else if (pi.metadata?.bookingId) {
        await handleBookingPaid(pi);
      }
    } catch (err) {
      Sentry.captureException(err);
      console.error('[webhook] Handler error:', err.message);
    }
  }

  if (event.type === 'payment_intent.payment_failed') {
    const pi = event.data.object;
    try {
      await handlePaymentFailed(pi);
    } catch (err) {
      Sentry.captureException(err);
      console.error('[webhook] Payment failed handler error:', err.message);
    }
  }

  res.json({ received: true });
});

export default webhookRouter;
