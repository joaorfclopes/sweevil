import * as Sentry from '@sentry/node';
import crypto from 'crypto';
import express from 'express';
import expressAsyncHandler from 'express-async-handler';
import rateLimit from 'express-rate-limit';
import Stripe from 'stripe';
import { bookingAdmin } from '../mailing/bookingAdmin.js';
import { bookingConfirmation as ptBookingConfirmation } from '../mailing/bookingConfirmation.js';
import { generateICS } from '../mailing/calendarInvite.js';
import { cancelBooking as ptCancelBooking } from '../mailing/cancelBooking.js';
import { bookingConfirmation as enBookingConfirmation } from '../mailing/en/bookingConfirmation.js';
import { cancelBooking as enCancelBooking } from '../mailing/en/cancelBooking.js';
import { sendMail } from '../mailing/sendMail.js';
import Availability from '../models/availabilityModel.js';
import Booking from '../models/bookingModel.js';
import { deleteAllFromS3 } from '../s3.js';
import { isAdmin, isAuth } from '../utils.js';
import { createBookingSchema, validate } from '../validation.js';

/**
 * @swagger
 * tags:
 *   name: Bookings
 *   description: Tattoo session booking management
 */

const bookingRouter = express.Router();

const createBookingLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 20,
  standardHeaders: true,
  legacyHeaders: false,
  message: { message: 'Too many booking requests, please try again later.' },
});

const paymentLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 20,
  standardHeaders: true,
  legacyHeaders: false,
  message: { message: 'Too many payment requests, please try again later.' },
});

let _stripe;
const getStripe = () => {
  if (!_stripe) _stripe = new Stripe(process.env.STRIPE_SECRET_KEY);
  return _stripe;
};

export const sendBookingEmails = async (
  booking,
  invoicePdfBuffer = null,
  invoiceNumber = 'invoice'
) => {
  const from = `${process.env.BRAND_NAME} <${process.env.VITE_SENDER_EMAIL_ADDRESS}>`;
  const adminEmail = process.env.VITE_SENDER_EMAIL_ADDRESS;
  const icsContent = generateICS({ booking, adminEmail });
  const icsAttachment = {
    filename: 'booking.ics',
    content: icsContent,
    contentType: 'text/calendar; charset=utf-8; method=REQUEST',
  };
  const attachments = [icsAttachment];
  if (invoicePdfBuffer) {
    attachments.push({
      filename: `${invoiceNumber}.pdf`,
      content: invoicePdfBuffer,
      contentType: 'application/pdf',
    });
  }
  const isPt = booking.lang === 'pt';
  const dateStr = booking.date.toLocaleDateString(isPt ? 'pt-PT' : 'en-GB', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  });
  const subject = isPt
    ? `Marcação confirmada — ${booking.slot} em ${dateStr}`
    : `Booking Confirmed — ${booking.slot} on ${dateStr}`;
  await sendMail({
    from,
    to: booking.guestInfo.email,
    subject,
    html: (isPt ? ptBookingConfirmation : enBookingConfirmation)({
      booking,
      hasInvoice: !!invoicePdfBuffer,
    }),
    attachments,
  });
  const adminAttachments = [icsAttachment];
  if (invoicePdfBuffer) {
    adminAttachments.push({
      filename: `${invoiceNumber}.pdf`,
      content: invoicePdfBuffer,
      contentType: 'application/pdf',
    });
  }
  await sendMail({
    from,
    to: adminEmail,
    subject: `New booking — ${booking.guestInfo.name}`,
    html: bookingAdmin({ booking }),
    attachments: adminAttachments,
  });
};

/**
 * @swagger
 * /bookings:
 *   get:
 *     summary: List all bookings (paginated, admin only)
 *     tags: [Bookings]
 *     parameters:
 *       - in: query
 *         name: page
 *         schema: { type: integer, default: 1 }
 *       - in: query
 *         name: limit
 *         schema: { type: integer, default: 20, maximum: 100 }
 *       - in: query
 *         name: search
 *         schema: { type: string }
 *         description: Filter by guest name or email
 *       - in: query
 *         name: status
 *         schema: { type: string, enum: [PENDING, CONFIRMED, CANCELED] }
 *     responses:
 *       200:
 *         description: Paginated booking list
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 items: { type: array }
 *                 total: { type: integer }
 *                 page: { type: integer }
 *                 pages: { type: integer }
 */
bookingRouter.get(
  '/',
  isAuth,
  isAdmin,
  expressAsyncHandler(async (req, res) => {
    const pageNum = Math.max(1, parseInt(req.query.page) || 1);
    const limitNum = Math.min(100, Math.max(1, parseInt(req.query.limit) || 20));
    const { search = '', status = '' } = req.query;
    const query = {};
    if (status) query.status = status;
    if (search)
      query.$or = [
        { 'guestInfo.name': { $regex: search, $options: 'i' } },
        { 'guestInfo.email': { $regex: search, $options: 'i' } },
      ];
    const total = await Booking.countDocuments(query);
    const bookings = await Booking.find(query)
      .sort({ date: -1 })
      .skip((pageNum - 1) * limitNum)
      .limit(limitNum);
    res.json({ items: bookings, total, page: pageNum, pages: Math.ceil(total / limitNum) });
  })
);

/**
 * @swagger
 * /bookings:
 *   post:
 *     summary: Create a new booking (public)
 *     tags: [Bookings]
 *     security: []
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [date, slot, guestInfo]
 *             properties:
 *               date: { type: string, format: date }
 *               slot: { type: string }
 *               images:
 *                 type: array
 *                 items: { type: string }
 *                 description: Up to 10 S3 reference image URLs
 *               vatNif:
 *                 type: string
 *                 maxLength: 30
 *                 description: Optional tax ID / VAT number for invoicing
 *               guestInfo:
 *                 type: object
 *                 required: [name, email, phone]
 *                 properties:
 *                   name: { type: string }
 *                   email: { type: string }
 *                   phone: { type: string }
 *                   description: { type: string }
 *     responses:
 *       201:
 *         description: Booking created (status PENDING, not yet paid)
 *       400:
 *         description: No availability for date or slot not available
 *       409:
 *         description: Slot already booked
 *       429:
 *         description: Rate limit exceeded
 */
bookingRouter.post(
  '/',
  createBookingLimiter,
  validate(createBookingSchema),
  expressAsyncHandler(async (req, res) => {
    const { date, slot, guestInfo, images, vatNif } = req.body;
    const dayStart = new Date(date + 'T00:00:00.000Z');
    const dayEnd = new Date(date + 'T23:59:59.999Z');
    const avail = await Availability.findOne({ date: { $gte: dayStart, $lte: dayEnd } });
    if (!avail) {
      return res.status(400).json({ message: 'No availability for this date' });
    }
    const slotInfo = avail.slots.find((s) => s.time === slot && s.isAvailable);
    if (!slotInfo) {
      return res.status(400).json({ message: 'Slot not available' });
    }
    const existing = await Booking.findOne({
      date: avail.date,
      slot,
      status: 'CONFIRMED',
    });
    if (existing) {
      return res.status(409).json({ message: 'This slot is already booked' });
    }
    const safeImages = Array.isArray(images) ? images.slice(0, 10) : [];
    const confirmToken = crypto.randomBytes(32).toString('hex');
    const booking = new Booking({
      date: avail.date,
      slot,
      price: avail.price,
      guestInfo,
      images: safeImages,
      confirmToken,
      lang: req.body.lang || 'en',
      ...(vatNif ? { vatNif } : {}),
    });
    let created;
    try {
      created = await booking.save();
    } catch (err) {
      if (err.code === 11000) {
        return res.status(409).json({ message: 'This slot is already booked' });
      }
      throw err;
    }
    Sentry.metrics.count('booking.created', 1);
    console.log(
      `[booking] Created booking ${created._id} — ${slot} on ${date} for ${guestInfo.email}`
    );
    res.status(201).json(created);
  })
);

/**
 * @swagger
 * /bookings/{id}/create-payment-intent:
 *   post:
 *     summary: Create a Stripe PaymentIntent for the booking
 *     tags: [Bookings]
 *     security: []
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema: { type: string }
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [confirmToken]
 *             properties:
 *               confirmToken: { type: string }
 *     responses:
 *       200:
 *         description: Stripe client secret
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 clientSecret: { type: string }
 *       400:
 *         description: Already paid
 *       403:
 *         description: Invalid confirm token
 *       404:
 *         description: Booking not found
 *       429:
 *         description: Rate limit exceeded
 */
bookingRouter.post(
  '/:id/create-payment-intent',
  paymentLimiter,
  expressAsyncHandler(async (req, res) => {
    const booking = await Booking.findById(req.params.id);
    if (!booking) return res.status(404).json({ message: 'Booking not found' });
    if (booking.isPaid) return res.status(400).json({ message: 'Already paid' });

    const { confirmToken } = req.body;
    if (!confirmToken || confirmToken !== booking.confirmToken) {
      return res.status(403).json({ message: 'Invalid confirm token' });
    }

    const stripe = getStripe();

    const totalCents = Math.round(booking.price * 100);
    const taxCents = Math.round(((booking.price * 0.23) / 1.23) * 100);
    const netCents = totalCents - taxCents;

    // Reuse existing open invoice + PaymentIntent on page refresh
    if (booking.stripeInvoiceId && booking.paymentResult?.id) {
      const pi = await stripe.paymentIntents.retrieve(booking.paymentResult.id);
      if (pi.status === 'requires_payment_method' || pi.status === 'requires_confirmation') {
        return res.json({ clientSecret: pi.client_secret });
      }
    }

    const customer = await stripe.customers.create({
      email: booking.guestInfo.email,
      name: booking.guestInfo.name,
      phone: booking.guestInfo.phone,
      metadata: {
        bookingId: booking._id.toString(),
        ...(booking.vatNif ? { vatNif: booking.vatNif } : {}),
      },
    });

    // Create invoice for record-keeping and PDF — decoupled from payment collection
    const invoice = await stripe.invoices.create(
      {
        customer: customer.id,
        currency: 'eur',
        collection_method: 'send_invoice',
        days_until_due: 30,
        auto_advance: false,
        metadata: { bookingId: booking._id.toString() },
      },
      { idempotencyKey: `inv-${booking._id}` }
    );

    await stripe.invoiceItems.create({
      customer: customer.id,
      invoice: invoice.id,
      amount: netCents,
      currency: 'eur',
      description: `Tattoo deposit — ${booking.slot} on ${new Date(booking.date).toLocaleDateString('pt-PT')}`,
    });

    await stripe.invoiceItems.create({
      customer: customer.id,
      invoice: invoice.id,
      amount: taxCents,
      currency: 'eur',
      description: 'IVA 23%',
    });

    await stripe.invoices.finalizeInvoice(invoice.id);

    // Standard PaymentIntent for Stripe Elements checkout
    const paymentIntent = await stripe.paymentIntents.create(
      {
        amount: totalCents,
        currency: 'eur',
        automatic_payment_methods: { enabled: true, allow_redirects: 'never' },
        statement_descriptor_suffix: 'Booking',
        metadata: { bookingId: booking._id.toString(), stripeInvoiceId: invoice.id },
      },
      { idempotencyKey: `pi-${booking._id}` }
    );

    booking.stripeInvoiceId = invoice.id;
    booking.paymentResult = { id: paymentIntent.id };
    await booking.save();
    console.log(`[booking] Payment intent created for booking ${booking._id} — €${booking.price}`);

    res.json({ clientSecret: paymentIntent.client_secret });
  })
);

/**
 * @swagger
 * /bookings/{id}/payment-status:
 *   get:
 *     summary: Get the payment status of a booking (public)
 *     tags: [Bookings]
 *     security: []
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema: { type: string }
 *     responses:
 *       200:
 *         description: Booking payment status
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 isPaid: { type: boolean }
 *                 status: { type: string }
 *       404:
 *         description: Booking not found
 */
bookingRouter.get(
  '/:id/payment-status',
  expressAsyncHandler(async (req, res) => {
    const booking = await Booking.findById(req.params.id).select('isPaid status');
    if (!booking) return res.status(404).json({ message: 'Booking not found' });
    res.json({ isPaid: booking.isPaid, status: booking.status });
  })
);

/**
 * @swagger
 * /bookings/{id}/pay:
 *   put:
 *     summary: Confirm payment and mark booking as CONFIRMED (public)
 *     tags: [Bookings]
 *     security: []
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema: { type: string }
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [paymentIntentId, confirmToken]
 *             properties:
 *               paymentIntentId: { type: string }
 *               confirmToken: { type: string }
 *     responses:
 *       200:
 *         description: Booking confirmed and confirmation emails sent
 *       400:
 *         description: Missing paymentIntentId
 *       402:
 *         description: Payment not succeeded or amount mismatch
 *       403:
 *         description: Invalid confirm token
 *       404:
 *         description: Booking not found
 *       409:
 *         description: Slot was just taken by someone else
 *       429:
 *         description: Rate limit exceeded
 */
bookingRouter.put(
  '/:id/pay',
  paymentLimiter,
  expressAsyncHandler(async (req, res) => {
    const booking = await Booking.findById(req.params.id);
    if (!booking) return res.status(404).json({ message: 'Booking not found' });
    if (booking.isPaid) return res.json({ message: 'Booking confirmed', booking });

    const { paymentIntentId, confirmToken } = req.body;
    if (!paymentIntentId) {
      return res.status(400).json({ message: 'paymentIntentId is required' });
    }
    if (!confirmToken || confirmToken !== booking.confirmToken) {
      return res.status(403).json({ message: 'Invalid confirm token' });
    }

    const conflict = await Booking.findOne({
      date: booking.date,
      slot: booking.slot,
      status: 'CONFIRMED',
      _id: { $ne: booking._id },
    });
    if (conflict) {
      return res.status(409).json({ message: 'Slot was just taken by someone else' });
    }

    const paymentIntent = await getStripe().paymentIntents.retrieve(paymentIntentId);
    if (paymentIntent.status !== 'succeeded') {
      return res.status(402).json({ message: `Payment not succeeded: ${paymentIntent.status}` });
    }
    if (Math.abs(paymentIntent.amount_received - Math.round(booking.price * 100)) > 1) {
      return res.status(402).json({ message: 'Amount mismatch' });
    }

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
            invoiceId: booking.stripeInvoiceId || null,
          },
        },
      },
      { returnDocument: 'after' }
    );
    if (!claimed) {
      return res.json({
        message: 'Booking confirmed',
        booking: await Booking.findById(booking._id),
      });
    }

    if (!claimed.confirmationEmailSent) {
      let invoicePdfBuffer = null;
      let invoiceNumber = 'invoice';
      if (claimed.stripeInvoiceId) {
        try {
          await getStripe().invoices.pay(claimed.stripeInvoiceId, { paid_out_of_band: true });
          const paidInvoice = await getStripe().invoices.retrieve(claimed.stripeInvoiceId);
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
          console.error('[booking] Failed to process invoice:', e.message);
        }
      }
      (async () => {
        await sendBookingEmails(claimed, invoicePdfBuffer, invoiceNumber);
        await Booking.findByIdAndUpdate(claimed._id, { confirmationEmailSent: true });
      })().catch((err) => console.error('[booking] Confirmation email failed:', err.message));
    }
    Sentry.metrics.count('booking.completed', 1);
    Sentry.metrics.gauge('booking.amount', claimed.price);
    console.log(
      `[booking] Booking ${claimed._id} confirmed — ${claimed.slot} on ${claimed.date.toISOString().split('T')[0]} for ${claimed.guestInfo.email}`
    );

    res.json({ message: 'Booking confirmed', booking: claimed });
  })
);

/**
 * @swagger
 * /bookings/{id}/cancel:
 *   put:
 *     summary: Cancel a booking and notify the guest (admin only)
 *     tags: [Bookings]
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema: { type: string }
 *     responses:
 *       200:
 *         description: Booking canceled and cancellation email sent to guest
 *       404:
 *         description: Booking not found
 */
bookingRouter.put(
  '/:id/cancel',
  isAuth,
  isAdmin,
  expressAsyncHandler(async (req, res) => {
    const booking = await Booking.findById(req.params.id);
    if (!booking) return res.status(404).json({ message: 'Booking not found' });
    booking.status = 'CANCELED';
    const updated = await booking.save();
    console.log(
      `[booking] Booking ${updated._id} cancelled — ${updated.slot} on ${updated.date.toISOString().split('T')[0]} for ${updated.guestInfo.email}`
    );
    const from = `${process.env.BRAND_NAME} <${process.env.VITE_SENDER_EMAIL_ADDRESS}>`;
    const isPtCancel = updated.lang === 'pt';
    const cancelSubject = isPtCancel
      ? `A sua marcação foi cancelada — ${process.env.BRAND_NAME}`
      : `Your Booking Has Been Cancelled — ${process.env.BRAND_NAME}`;
    await sendMail({
      from,
      to: updated.guestInfo.email,
      subject: cancelSubject,
      html: (isPtCancel ? ptCancelBooking : enCancelBooking)({ booking: updated }),
    });
    res.json({ message: 'Booking canceled', booking: updated });
  })
);

/**
 * @swagger
 * /bookings/{id}:
 *   delete:
 *     summary: Permanently delete a booking and its S3 reference images (admin only)
 *     tags: [Bookings]
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema: { type: string }
 *     responses:
 *       200:
 *         description: Booking deleted
 *       404:
 *         description: Booking not found
 */
bookingRouter.delete(
  '/:id',
  isAuth,
  isAdmin,
  expressAsyncHandler(async (req, res) => {
    const booking = await Booking.findById(req.params.id);
    if (!booking) return res.status(404).json({ message: 'Booking not found' });
    await booking.deleteOne();
    await deleteAllFromS3(booking.images);
    console.log(`[booking] Booking ${booking._id} deleted`);
    res.json({ message: 'Booking deleted' });
  })
);

export default bookingRouter;
