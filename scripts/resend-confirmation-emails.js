import dotenv from 'dotenv';
import mongoose from 'mongoose';
import Stripe from 'stripe';
import { dirname, join } from 'path';
import { fileURLToPath } from 'url';
import { placedOrder as placedOrderEn } from '../backend/mailing/en/placedOrder.js';
import { placedOrder as placedOrderPt } from '../backend/mailing/placedOrder.js';
import { placedOrderAdmin } from '../backend/mailing/placedOrderAdmin.js';
import { sendMail } from '../backend/mailing/sendMail.js';
import Booking from '../backend/models/bookingModel.js';
import Order from '../backend/models/orderModel.js';
import { sendBookingEmails } from '../backend/routes/bookingRoute.js';
import { formatDate } from '../backend/utils.js';

const __dirname = dirname(fileURLToPath(import.meta.url));
dotenv.config({ path: join(__dirname, '..', '.env') });

const items = [];
let dryRun = false;
const args = process.argv.slice(2);
for (let i = 0; i < args.length; i++) {
  if (args[i] === '--dry-run') {
    dryRun = true;
  } else if (
    ['--order', '--booking'].includes(args[i]) &&
    args[i + 1] &&
    !args[i + 1].startsWith('--')
  ) {
    items.push({ type: args[i].slice(2), id: args[++i] });
  } else {
    console.error(`Invalid or incomplete argument: ${args[i]}`);
    process.exit(1);
  }
}
if (!items.length) {
  console.error(
    'Usage: node scripts/resend-confirmation-emails.js [--order <id>]... [--booking <id>]... [--dry-run]'
  );
  process.exit(1);
}

const MONGODB_URL = process.env.MONGODB_URL;
if (!MONGODB_URL) {
  console.error('MONGODB_URL not set');
  process.exit(1);
}
if (!process.env.STRIPE_SECRET_KEY) {
  console.error('STRIPE_SECRET_KEY not set');
  process.exit(1);
}
const stripe = new Stripe(process.env.STRIPE_SECRET_KEY);

const getInvoice = async (record) => {
  let invoiceNumber = record.invoiceNumber || 'invoice';
  let pdfBuffer = null;
  if (record.stripeInvoiceId) {
    const invoice = await stripe.invoices.retrieve(record.stripeInvoiceId);
    invoiceNumber = invoice.number || invoiceNumber;
    if (invoice.invoice_pdf) {
      const pdfUrl = new URL(invoice.invoice_pdf);
      if (pdfUrl.protocol !== 'https:' || !pdfUrl.hostname.endsWith('.stripe.com')) {
        throw new Error('Unexpected invoice_pdf origin');
      }
      const pdfRes = await fetch(pdfUrl.toString());
      if (!pdfRes.ok) throw new Error(`Invoice PDF download failed: HTTP ${pdfRes.status}`);
      pdfBuffer = Buffer.from(await pdfRes.arrayBuffer());
    }
  }
  return { invoiceNumber, pdfBuffer };
};

try {
  await mongoose.connect(MONGODB_URL);
  for (const { type, id } of items) {
    const label = `${type} ${id}`;
    try {
      const Model = type === 'order' ? Order : Booking;
      const record = await Model.findById(id);
      if (!record || !record.isPaid) {
        console.log(`${label}: skipped: ${record ? 'not paid' : 'not found'}`);
        continue;
      }
      const { invoiceNumber, pdfBuffer } = await getInvoice(record);
      const isPt = record.lang === 'pt';
      const adminEmail = process.env.VITE_SENDER_EMAIL_ADDRESS;
      let customerEmail;
      let customerSubject;
      let adminSubject;
      let customerMail;
      let adminMail;
      if (type === 'order') {
        customerEmail = record.shippingDetails.email;
        customerSubject = isPt
          ? `Fez uma nova encomenda em ${process.env.BRAND_NAME}!`
          : `Thank You for Your Order at ${process.env.BRAND_NAME}!`;
        adminSubject = `Order paid — ${record.shippingDetails.fullName}`;
        const from = `${process.env.BRAND_NAME} <${process.env.VITE_SENDER_EMAIL_ADDRESS}>`;
        const attachments = pdfBuffer
          ? [
              {
                filename: `${invoiceNumber}.pdf`,
                content: pdfBuffer,
                contentType: 'application/pdf',
              },
            ]
          : [];
        const orderEmailData = {
          invoiceNumber,
          confirmToken: record.confirmToken,
          orderDate: formatDate(record.createdAt.toISOString()),
          shippingDetails: record.shippingDetails,
          orderItems: record.orderItems,
          itemsPrice: record.itemsPrice,
          shippingPrice: record.shippingPrice,
          totalPrice: record.totalPrice,
        };
        customerMail = {
          from,
          to: customerEmail,
          subject: customerSubject,
          html: (isPt ? placedOrderPt : placedOrderEn)({
            order: orderEmailData,
            hasInvoice: !!pdfBuffer,
          }),
          attachments,
        };
        adminMail = {
          from,
          to: adminEmail,
          subject: adminSubject,
          html: placedOrderAdmin({ order: orderEmailData }),
          attachments,
        };
      } else {
        customerEmail = record.guestInfo.email;
        const dateStr = record.date.toLocaleDateString(isPt ? 'pt-PT' : 'en-GB', {
          day: 'numeric',
          month: 'long',
          year: 'numeric',
        });
        customerSubject = isPt
          ? `Marcação confirmada — ${record.slot} em ${dateStr}`
          : `Booking Confirmed — ${record.slot} on ${dateStr}`;
        adminSubject = `New booking — ${record.guestInfo.name}`;
      }
      if (dryRun) {
        console.log(
          `${label}: dry-run ${JSON.stringify({
            id,
            customerEmail,
            adminEmail,
            customerSubject,
            adminSubject,
            invoiceNumber,
            pdfDownloaded: !!pdfBuffer,
          })}`
        );
        console.log(`${label}: skipped: dry-run`);
        continue;
      }
      if (process.env.DISABLE_EMAILS === 'true') throw new Error('DISABLE_EMAILS is true');
      if (type === 'order') {
        const customerSent = await sendMail(customerMail);
        const adminSent = await sendMail(adminMail);
        if (customerSent !== true || adminSent !== true)
          throw new Error('Confirmation email send failed');
      } else {
        await sendBookingEmails(record, pdfBuffer, invoiceNumber);
      }
      await Model.findByIdAndUpdate(record._id, { confirmationEmailSent: true });
      console.log(`${label}: sent`);
    } catch (err) {
      console.error(`${label}: failed: ${err.message}`);
      process.exitCode = 1;
    }
  }
} catch (err) {
  console.error(`Resend failed: ${err.message}`);
  process.exitCode = 1;
} finally {
  await mongoose.disconnect();
}
