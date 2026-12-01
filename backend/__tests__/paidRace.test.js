import { afterAll, beforeAll, beforeEach, describe, expect, it, jest } from '@jest/globals';
import mongoose from 'mongoose';
import request from 'supertest';

let paymentIntent;
let onRetrieve = () => {};
const stripe = {
  paymentIntents: {
    retrieve: jest.fn(async () => {
      onRetrieve();
      await new Promise((resolve) => setTimeout(resolve, 20));
      return paymentIntent;
    }),
  },
  invoices: {
    create: jest.fn().mockResolvedValue({ id: 'in_test' }),
    finalizeInvoice: jest.fn().mockResolvedValue({ id: 'in_test' }),
    pay: jest.fn().mockResolvedValue({ id: 'in_test', number: 'TEST-001' }),
    retrieve: jest.fn().mockResolvedValue({ id: 'in_test', number: 'TEST-001' }),
  },
  invoiceItems: { create: jest.fn().mockResolvedValue({}) },
  webhooks: { constructEvent: jest.fn((body) => JSON.parse(body.toString())) },
};
jest.unstable_mockModule('stripe', () => ({
  default: jest.fn(function () {
    return stripe;
  }),
}));
const sendMail = jest.fn().mockResolvedValue({});
jest.unstable_mockModule('../mailing/sendMail.js', () => ({ sendMail }));

let app;
let Order;
let Product;
let Booking;
let Availability;

beforeAll(async () => {
  const { createApp } = await import('../createApp.js');
  app = await createApp();
  ({ default: Order } = await import('../models/orderModel.js'));
  ({ default: Product } = await import('../models/productModel.js'));
  ({ default: Booking } = await import('../models/bookingModel.js'));
  ({ default: Availability } = await import('../models/availabilityModel.js'));
});

beforeEach(() => {
  jest.clearAllMocks();
  onRetrieve = () => {};
});

afterAll(async () => {
  await mongoose.disconnect();
});

const succeededIntent = (amount, metadata) => ({
  id: 'pi_test',
  status: 'succeeded',
  amount_received: Math.round(amount * 100),
  created: Math.floor(Date.now() / 1000),
  customer: 'cus_test',
  payment_method: { type: 'card', card: { last4: '4242' } },
  metadata,
});

const webhook = () =>
  request(app)
    .post('/api/webhooks/stripe')
    .set('Stripe-Signature', 'test')
    .send({ type: 'payment_intent.succeeded', data: { object: paymentIntent } });

describe('Concurrent payment confirmation', () => {
  it('creates one order invoice, decrements stock once and emails the customer once', async () => {
    const product = await Product.create({
      name: 'Paid Race Product',
      price: 10,
      images: ['img.jpg'],
      category: 'test',
      isClothing: false,
      countInStock: { stock: 10 },
      visible: true,
    });
    const shippingDetails = {
      email: 'order-race@example.com',
      phoneNumber: '+351910000000',
      fullName: 'Test User',
      address: 'Rua Teste 1',
      city: 'Lisboa',
      postalCode: '1000-001',
      country: 'PT',
    };
    const created = await request(app)
      .post('/api/orders')
      .send({
        orderItems: [{ product: product._id.toString(), qty: 1 }],
        shippingDetails,
        billingDetails: shippingDetails,
      });
    expect(created.status).toBe(201);
    const order = await Order.findOne({ confirmToken: created.body.order.confirmToken });
    paymentIntent = succeededIntent(order.totalPrice, { orderId: order._id.toString() });
    sendMail.mockClear();

    const [hook, client] = await Promise.all([
      webhook(),
      request(app)
        .put(`/api/orders/token/${order.confirmToken}/pay`)
        .send({ paymentIntentId: paymentIntent.id }),
    ]);

    expect(hook.status).toBe(200);
    expect([200, 400]).toContain(client.status);
    if (client.status === 400) expect(client.body).toEqual({ message: 'Order already paid' });
    expect(stripe.invoices.create).toHaveBeenCalledTimes(1);
    expect((await Product.findById(product._id)).countInStock.stock).toBe(9);
    expect(sendMail.mock.calls.filter(([mail]) => mail.to === shippingDetails.email)).toHaveLength(
      1
    );
    expect((await Order.findById(order._id)).isPaid).toBe(true);
  });

  it('pays a booking invoice and sends each confirmation email once', async () => {
    const date = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString().split('T')[0];
    await Availability.create({
      date: new Date(`${date}T00:00:00.000Z`),
      slots: [{ time: '14:00', isAvailable: true }],
      price: 100,
    });
    const created = await request(app)
      .post('/api/bookings')
      .send({
        date,
        slot: '14:00',
        guestInfo: {
          name: 'Test Guest',
          email: 'booking-race@example.com',
          phone: '+351910000000',
        },
      });
    expect(created.status).toBe(201);
    const booking = await Booking.findByIdAndUpdate(
      created.body._id,
      { stripeInvoiceId: 'in_test' },
      { new: true }
    );
    paymentIntent = succeededIntent(booking.price, { bookingId: booking._id.toString() });
    const retrieving = new Promise((resolve) => {
      onRetrieve = resolve;
    });
    const [client, hook] = await Promise.all([
      request(app).put(`/api/bookings/${booking._id}/pay`).send({
        paymentIntentId: paymentIntent.id,
        confirmToken: booking.confirmToken,
      }),
      retrieving.then(() => webhook()),
    ]);

    expect(hook.status).toBe(200);
    expect(client.status).toBe(200);
    expect(client.body.message).toBe('Booking confirmed');
    expect(client.body.booking.isPaid).toBe(true);
    expect(stripe.invoices.pay).toHaveBeenCalledTimes(1);
    expect(
      sendMail.mock.calls.filter(([mail]) => mail.to === booking.guestInfo.email)
    ).toHaveLength(1);
    expect(sendMail).toHaveBeenCalledTimes(2);
    expect((await Booking.findById(booking._id)).isPaid).toBe(true);
  });
});
